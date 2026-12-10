"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Activity, ArrowLeftRight, ArrowRight, Columns2, Compass, Ellipsis, Globe, Hand, Keyboard, LayoutGrid, Lock, LockOpen, MessageSquareShare, MessageSquareText, PanelBottom, RotateCcw, RotateCw, Rotate3d, Square, } from "lucide-react";
import { ONLY_OPEN, Segmented, TOUR, control, fit, group, hardware, rotate, type State, type Turn } from "./reexports";
import { DUO_APP, channel, type Highlight, type Sync } from "./shared";
import { CLIPS, type ClipPosture, type Press } from "./clips";

// This page's displays, told apart from another tab's.
const ID = Math.random().toString(36).slice(2);

/** The recorder's marks: with `?mark=<url>` on a loopback host (tools/media/record.mjs listens there), a clip posts
 *  its start, its end and each measure of what Duet drew, stamped with the wall clock, so a screen recording made
 *  outside the browser (the iOS simulator) can be trimmed to the clip and its cues timed. Logged to the console too. */
let markTo: string | null = null;
function mark(kind: string, data: Record<string, unknown>) {
  const body = JSON.stringify({ kind, at: Date.now(), ...data });
  if (kind !== "measure") console.log(`duet:${kind}`, body);
  if (markTo) fetch(markTo, { method: "POST", mode: "no-cors", body, keepalive: true }).catch(() => {});
}

const SWAP = 450; // the interface turns upright this far into the device's turn

// Stand poses, the device on a table seen a little from above. Both are landscape with the hinge across: the
// interface turns with the hardware. Nightstand is a tent on the closed side, the cover display facing you;
// elevated is a laptop, one half flat and the other raised. duo tips the whole device by `pitch`.
type Stand = "flat" | "nightstand" | "elevated";
const ABOVE = 0.3; // radians the table is tipped toward you
const STANDS: Record<Exclude<Stand, "flat">, { posture: "open" | "closed"; deg: number }> = {
  nightstand: { posture: "closed", deg: 70 },
  elevated: { posture: "open", deg: 110 },
};
// Nightstand straddles the hinge, so it tips by half the fold; elevated lays the fixed half flat.
const pitch = (stand: Stand, deg: number) =>
  stand === "nightstand" ? (deg * Math.PI) / 360 + ABOVE : stand === "elevated" ? -Math.PI / 2 + ABOVE : 0;

// The device side-on or face-on, drawn for the posture picker: closed is the narrow D, flat on the hinge side, with
// the camera top right; open is wide with the hinge down the middle; tent and laptop stand on a table line.
type Posture = "closed" | "open" | "tent" | "laptop";
const glyph = (d: ReactNode) => () => (
  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);
// Embedded: under this width the controls are a list of rows; the gap between the device and them; the window's
// room above the stage for the line that introduces it (the home's "Try it", an example's toolbar) and a margin below.
const LIST_W = 700, STAGE_GAP = 14, STAGE_ABOVE = 96, STAGE_MARGIN = 16;

const POSTURES: [Posture, string, () => ReactNode][] = [
  ["closed", "Closed", glyph(<><path d="M7 3h7a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><circle cx="15.5" cy="6.5" r="0.9" fill="currentColor" /></>)],
  ["open", "Open", glyph(<><rect x="2.5" y="5" width="19" height="14" rx="3.5" /><path d="M12 5v14" strokeDasharray="1.5 2" /><circle cx="18.5" cy="8" r="0.9" fill="currentColor" /></>)],
  ["tent", "Tent", glyph(<><path d="M5 19L12 6l7 13" /><path d="M2.5 19.5h19" strokeWidth={1} /></>)],
  ["laptop", "Laptop", glyph(<><path d="M3 18h13l3-12" /><path d="M2 19.5h20" strokeWidth={1} /></>)],
];

// The web Duo's controls on doan-labs/duo's 3D device. duo renders Apple's model and bends its hinge; both of its
// displays frame /duo3d/screen, which draws what the 2D web Duo draws on its screen. The fold is duo's: an angle,
// 0 closed to 180 open, eased there by duo itself.
/** embed: the landing page's stage, no card, sized to its container. The
 *  device takes no touches until the reader asks to try it, so a swipe over it still scrolls the page, and the lock
 *  under it puts it back that way. */
/** chrome: false leaves only the device (an example block, a clip). posture: the block's picker drives it. idle: the
 *  device sways and breathes while nothing else moves it (the landing page). live: it takes touches from the start. */
/** scene: the home tour's step, a page in a posture and the control it presses once there. Leaving a step presses its
 *  `undo` first (More or a sheet closed again), so the next step starts from the page's resting state. */
/** highlight: the tour's pointer at a part of Duet in the page. fold: the hinge at a share of the way open (0 closed, 1
 *  flat), for a step the scroll drives; the posture flips half way, as the fold slider's does. */
export type Scene = { src: string; posture: ClipPosture; app?: "safari" | "home" | "sheet"; press?: Press; undo?: Press; highlight?: Highlight };
export function Duo3D({ embed = false, src: home = "/skeleton", chrome = true, posture: wanted, idle = false, live = false, clip, scene, fold }: {
  embed?: boolean; src?: string; chrome?: boolean; posture?: ClipPosture; idle?: boolean; live?: boolean; clip?: string; scene?: Scene; fold?: number;
} = {}) {
  const film = clip ? CLIPS[clip] : undefined;
  // The landing page opens on a Moment: the closed Home Screen, seven tabs and "…".
  const [s, setS] = useState<State>(film ? { ...TOUR[0], app: film.app ?? "safari" } : TOUR[0]);
  const [selected, setSelected] = useState<Sync["selected"]>();
  const [deg, setDeg] = useState(0);
  const [stand, setStand] = useState<Stand>("flat");
  const [upright, setUpright] = useState<Turn>(0);
  const [duet, setDuet] = useState(true);
  const [more, setMore] = useState(false);
  const [manual, setManual] = useState(live), [box, setBox] = useState({ w: 0, h: 0 });
  const stage = useRef<HTMLDivElement>(null), below = useRef<HTMLDivElement>(null);
  const width = useSyncExternalStore((f) => { addEventListener("resize", f); return () => removeEventListener("resize", f); }, () => innerWidth, () => 1440);
  // The page in Safari: the skeleton site, or any URL through /duo3d/web, which adds Duet to it.
  const [page, setPage] = useState("");
  // A clip's own page, in place of the home one.
  const [site, setSite] = useState<string | null>(null);
  const src = page ? `/duo3d/web?url=${encodeURIComponent(page)}` : site ?? film?.src ?? home;
  const duo = useRef<HTMLIFrameElement>(null), spin = useRef(0);
  const url = useSyncExternalStore(() => () => {}, () => {
    const screens = `${location.origin}/duo3d/screen?id=${ID}`;
    return `${DUO_APP}?hud=0&deg=0&screens=${encodeURIComponent(screens)}`;
  }, () => "");

  // The device opens in front at the shell's own distance (#282): the shell keeps its orbit camera in localStorage and
  // restores it on load, but frames the device for the default distance, so a camera once zoomed in would crop the
  // device on every later visit. Before the shell's page runs: the frame's document loads after this commit.
  useLayoutEffect(() => { if (url) frontView(); }, [url]);

  // The device turns the short way round, so its roll keeps counting past a full turn.
  const hw = hardware(s);
  spin.current += ((((hw - spin.current) % 360) + 540) % 360) - 180;
  const pose = { deg, roll: (-spin.current * Math.PI) / 180, pitch: pitch(stand, deg) };
  // Idle: the device sways about ±12° and, laid open, its hinge breathes between 160° and 180°.
  const sway = useRef({ yaw: 0, deg: 0 });
  const shownRef = useRef(true);
  // Every pose carries whether the stage is on screen: a `paused` sent before duo's page has loaded is lost, and a
  // stage that starts below the fold would otherwise draw until it first scrolls into view and out again.
  const send = () => duo.current?.contentWindow?.postMessage({ ...pose, ...(sway.current.deg && { deg: sway.current.deg }), yaw: sway.current.yaw, paused: !shownRef.current }, "*");
  useEffect(send, [deg, pose.roll, pose.pitch]); // eslint-disable-line react-hooks/exhaustive-deps
  // The camera eases back in front of the device, after a drag has orbited it.
  const front = () => duo.current?.contentWindow?.postMessage({ reset: true }, "*");
  // The landing page's stage locks again the way it started: the device in front, and a swipe over it scrolls.
  const lock = () => { front(); setManual(false); };
  const lockRef = useRef(lock);
  lockRef.current = lock;
  // Escape locks it again, from the page or from any of the device's own pages (same origin, nested), unless what has
  // focus took the key first (a sheet, the inspector, an open dialog).
  useEffect(() => {
    if (!embed || !manual) return;
    const on: Window[] = [];
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const doc = (e.target as Node | null)?.ownerDocument ?? document;
      if (doc.querySelector("dialog[open]")) return;
      lockRef.current();
    };
    const attach = (w: Window) => {
      try {
        if (!on.includes(w)) { w.addEventListener("keydown", key); on.push(w); }
        for (let i = 0; i < w.frames.length; i++) attach(w.frames[i]);
      } catch { /* another origin */ }
    };
    attach(window);
    // The device's pages load, and reload, after it unlocks.
    const id = setInterval(() => attach(window), 1000);
    return () => { clearInterval(id); for (const w of on) try { w.removeEventListener("keydown", key); } catch { /* gone */ } };
  }, [embed, manual]);

  // The stage draws only while it is on screen and the tab is visible: duo stops its render loop (`paused`).
  // window.__duoFrames counts the frames duo draws (its GL draw calls, one tick per animation frame), for the tests.
  const [shown, setShown] = useState(true);
  shownRef.current = shown;
  useEffect(() => {
    const el = duo.current;
    if (!el) return;
    let seen = true;
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; update(); });
    const update = () => setShown(seen && document.visibilityState === "visible");
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, [!!url]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { duo.current?.contentWindow?.postMessage({ paused: !shown }, "*"); }, [shown]);
  // Scrolled off screen, an unlocked stage locks again, so coming back to it the page still scrolls over it.
  useEffect(() => { if (embed && !live && !shown) setManual(false); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const w = window as unknown as { __duoFrames?: number; __duoYaw?: number };
    w.__duoFrames ??= 0;
    w.__duoYaw ??= 0;
    let drew = false, raf = 0;
    const tick = () => { if (drew) { w.__duoFrames!++; drew = false; } raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const hook = () => {
      noZoom(duo.current?.contentWindow);
      const g = duo.current?.contentWindow as unknown as Record<string, { prototype: Record<string, unknown> } | undefined> | null;
      for (const k of ["WebGL2RenderingContext", "WebGLRenderingContext"]) {
        const p = g?.[k]?.prototype;
        if (!p || p.__duoHooked) continue;
        p.__duoHooked = true;
        for (const m of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
          const f = p[m] as ((...a: unknown[]) => unknown) | undefined;
          if (f) p[m] = function (this: unknown, ...a: unknown[]) { drew = true; return f.apply(this, a); };
        }
      }
    };
    const el = duo.current;
    hook();
    el?.addEventListener("load", hook);
    return () => { cancelAnimationFrame(raf); el?.removeEventListener("load", hook); };
  }, [!!url]); // eslint-disable-line react-hooks/exhaustive-deps

  // Idle motion, not under reduced motion, nor while the reader drags the device.
  useEffect(() => {
    const w = window as unknown as { __duoYaw?: number };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!idle || still || !shown || manual) { sway.current = { yaw: 0, deg: 0 }; w.__duoYaw = 0; send(); return; }
    const t0 = performance.now();
    const id = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      const yaw = 12 * Math.sin((t * 2 * Math.PI) / 9);
      const breathe = fold === undefined && s.posture === "open" && stand === "flat" && !s.turn ? 170 + 10 * Math.sin((t * 2 * Math.PI) / 7) : 0;
      sway.current = { yaw: (yaw * Math.PI) / 180, deg: breathe };
      w.__duoYaw = yaw;
      send();
    }, 33);
    return () => clearInterval(id);
  }, [idle, shown, manual, s.posture, s.turn, stand, fold === undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  // A press from the page (a block, a clip): `duet:press` with {id} or {selector}, sent on to both displays.
  const pressIt = (p: Press) => ch.current?.postMessage({ press: p });
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<Press>).detail; if (d) pressIt(d); };
    addEventListener("duet:press", on);
    return () => removeEventListener("duet:press", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const hi = (e: MessageEvent) => { if (e.source === duo.current?.contentWindow && (e.data?.live || e.data?.ready)) send(); };
    addEventListener("message", hi);
    return () => removeEventListener("message", hi);
  });

  // Both displays follow the state; a display that loads late asks for it.
  const sync: Sync = { s: { ...s, laptop: stand === "elevated" }, upright, src, duet, selected, highlight: scene?.highlight };
  const ch = useRef<BroadcastChannel | null>(null), last = useRef(sync);
  last.current = sync;
  useEffect(() => {
    const c = ch.current = new BroadcastChannel(channel(ID));
    c.onmessage = (e) => {
      if (e.data?.hello) c.postMessage(last.current);
      // The displays' measures of what Duet drew: {display, fit, free, rects}, as a window event.
      else if (e.data?.measure) dispatchEvent(new CustomEvent("duet:measure", { detail: e.data.measure }));
    };
    return () => c.close();
  }, []);
  useEffect(() => { ch.current?.postMessage(sync); }, [JSON.stringify(sync)]); // eslint-disable-line react-hooks/exhaustive-deps

  // The interface turns upright once the device is most of the way round, like iOS.
  useEffect(() => {
    const t = setTimeout(() => setUpright(s.upside ? upright : s.turn), s.turn === upright ? 0 : SWAP);
    return () => clearTimeout(t);
  }, [s.turn, s.upside]); // eslint-disable-line react-hooks/exhaustive-deps

  // An app keeps the stand; a fold, a turn or an app that only runs upright leaves it.
  const go = (next: Partial<State>, to: Stand = stand) => {
    const n = { ...s, ...next };
    if (next.app && ONLY_OPEN(n.app)) { Object.assign(n, { posture: "open", turn: 0, upside: false }); to = "flat"; }
    setStand(to);
    const f = fit(n);
    setS(f);
    setDeg(to !== "flat" ? STANDS[to].deg : f.posture === "open" ? 180 : 0);
  };
  // The posture picker. A stand is landscape with the hardware turned clockwise, and puts the camera back in front
  // to be seen as posed; closed or open lays the device flat, upright again when it leaves a stand.
  const now: Posture = stand === "nightstand" ? "tent" : stand === "elevated" ? "laptop" : s.posture;
  const posture = (to: Posture) => {
    if (to === "tent" || to === "laptop") {
      const st = to === "tent" ? "nightstand" : "elevated";
      front();
      return go({ posture: STANDS[st].posture, turn: 90, upside: false }, st);
    }
    go({ posture: to, ...(stand !== "flat" && { turn: 0 as Turn, upside: false }) }, "flat");
  };

  // A block's posture picker, or a clip's: Sideways is the closed device turned, its band one button long.
  const take = (p: ClipPosture) => {
    if (p === "laptop") return posture("laptop");
    if (p === "sideways") return go({ posture: "closed", turn: 90, upside: false }, "flat");
    go({ posture: p, turn: 0, upside: false }, "flat");
  };
  const takeRef = useRef(take);
  takeRef.current = take;
  useEffect(() => { if (wanted) takeRef.current(wanted); }, [wanted]);

  // The tour's step: Duet on, the step's page, its posture and app, then its press once the page has drawn it.
  const stageTo = (sc: Scene) => {
    setPage("");
    setDuet(true);
    setSite(sc.src);
    if (sc.posture === "laptop" || sc.posture === "sideways") take(sc.posture);
    else go({ posture: sc.posture, app: sc.app ?? "safari", turn: 0, upside: false }, "flat");
  };
  const stageRef = useRef(stageTo);
  stageRef.current = stageTo;
  const lastScene = useRef<Scene | null>(null);
  const sceneKey = scene ? JSON.stringify(scene) : "";
  useEffect(() => {
    if (!scene) return;
    const prev = lastScene.current, timers: ReturnType<typeof setTimeout>[] = [];
    lastScene.current = scene;
    const apply = () => {
      stageRef.current(scene);
      if (scene.press) timers.push(setTimeout(() => pressIt({ ...scene.press!, retry: true }), 600));
    };
    if (prev?.undo) { pressIt(prev.undo); timers.push(setTimeout(apply, 450)); } else apply();
    return () => timers.forEach(clearTimeout);
  }, [sceneKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // A step the scroll drives: the hinge follows the fold, after the scene's own posture (applied late after an undo).
  useEffect(() => {
    if (fold === undefined) return;
    const set = () => setDeg(Math.max(0, Math.min(1, fold)) * 180);
    set();
    const t = setTimeout(set, 500);
    return () => clearTimeout(t);
  }, [fold, sceneKey]);

  // A clip plays once, from the moment duo shows the device: duet:clip-start and duet:clip-end mark it in the log.
  useEffect(() => {
    if (!film) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      takeRef.current(film.posture);
      timers.push(setTimeout(() => {
        const t0 = performance.now();
        mark("clip-start", { clip, t: 0 });
        for (const st of film.steps) timers.push(setTimeout(() => {
          if (st.posture) takeRef.current(st.posture);
          if (st.duet !== undefined) setDuet(st.duet);
          if (st.src) setSite(st.src);
          if (st.press) pressIt(st.press);
        }, st.at));
        timers.push(setTimeout(() => mark("clip-end", { clip, t: Math.round(performance.now() - t0) }), film.length));
      }, 1200));
    };
    const hi = (e: MessageEvent) => { if (e.source === duo.current?.contentWindow && e.data?.ready) start(); };
    const measured = (e: Event) => mark("measure", { clip, ...(e as CustomEvent<Record<string, unknown>>).detail });
    addEventListener("message", hi);
    addEventListener("duet:measure", measured);
    timers.push(setTimeout(start, 8000));
    return () => { removeEventListener("message", hi); removeEventListener("duet:measure", measured); timers.forEach(clearTimeout); };
  }, [clip]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!embed) return;
    const el = stage.current!;
    // The device's box fits the window together with what sits under it, so scrolled into view nothing runs past the
    // bottom: the whole of the controls where they are one compact block, the first row (turns and fold) where they
    // are a long list on a narrow screen, which never fits anyway.
    const fit = () => {
      const b = below.current, first = b?.firstElementChild as HTMLElement | null;
      const under = b ? (el.clientWidth < LIST_W && first ? first.offsetHeight : b.offsetHeight) + STAGE_GAP : 0;
      const room = document.documentElement.clientHeight - under - STAGE_ABOVE - STAGE_MARGIN;
      setBox({ w: el.clientWidth, h: Math.round(Math.max(200, Math.min(el.clientWidth * 0.85, 600, room))) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    if (below.current) ro.observe(below.current);
    addEventListener("resize", fit);
    return () => { ro.disconnect(); removeEventListener("resize", fit); };
  }, [embed]);



  // The fold slider: the hinge follows the thumb, and the posture flips at half way.
  const scrub = (t: number) => {
    const d = t * 180, posture = d >= 90 ? "open" : "closed";
    setDeg(d);
    if (posture !== s.posture) setS(fit({ ...s, posture }));
  };


  const safari = s.app === "safari" || s.app === "split", preview = s.app === "sheet";
  const split = s.app === "split";


  // The controls, as data: each section is one question about the simulation, rendered three ways by width.
  const sections: Section[] = [
    { key: "device", title: "Device", one: true, opts: POSTURES.map(([to, label, Icon]) => ({ id: to, label, icon: <Icon />, on: now === to, pick: () => posture(to) })) },
    { key: "surface", title: "Surface", one: true, opts: [
      { id: "safari", label: "Safari", icon: <Compass size={18} />, on: safari, pick: () => safari || go({ app: "safari" }) },
      { id: "pwa", label: "PWA", icon: <LayoutGrid size={18} />, on: s.app === "home", pick: () => go({ app: "home" }) },
      { id: "preview", label: "Preview", icon: <MessageSquareText size={18} />, on: preview, pick: () => preview || go({ app: "sheet" }), hint: "A link from Messages, opened in-app" },
    ] },
    { key: "layout", title: "Layout", one: true, slots: 3, opts: preview ? [
      // Messages always opens a link in a page sheet over itself; full screen is another host app's choice, not one here.
      { id: "sheet", label: "Sheet", icon: <PanelBottom size={18} />, on: true, pick: () => {}, hint: "Messages opens links in a page sheet" },
    ] : s.app === "home" ? [
      { id: "single", label: "Single", icon: <Square size={18} />, on: true, pick: () => {} },
    ] : [
      { id: "single", label: "Single", icon: <Square size={18} />, on: s.app === "safari", pick: () => go({ app: "safari" }) },
      { id: "split", label: split ? "Swap" : "Split", icon: <Columns2 size={18} />, on: split, pick: () => go(split ? { pane: s.pane === "left" ? "right" : "left" } : { app: "split" }), hint: split ? "Swap Split View sides" : "Split View" },
    ] },
    { key: "system", title: "System UI", opts: [
      { id: "shared", label: "iMessage", icon: <MessageSquareShare size={18} />, on: !!s.shared, off: !safari, pick: () => go({ shared: !s.shared }), hint: "Shared with You bar (Safari)" },
      { id: "live", label: "Live Activity", icon: <Activity size={18} />, on: s.live, pick: () => go({ live: !s.live }) },
      { id: "keyboard", label: "Keyboard", icon: <Keyboard size={18} />, on: !!s.keyboard, pick: () => go({ keyboard: !s.keyboard }) },
      { id: "forward", label: "Navigation", icon: <ArrowLeftRight size={18} />, on: !!s.forward, off: !safari, pick: () => go({ forward: !s.forward }), hint: "Forward history (Safari)" },
    ] },
  ];
  const slider = <input type="range" aria-label="Fold" title="Fold" min={0} max={1} step={0.001} value={deg / 180} onChange={(e) => scrub(+e.currentTarget.value)} style={{ flex: 1, minWidth: 40, height: 44, margin: 0, accentColor: "var(--accent)" }} />;
  const turns = ([[-90, "Rotate left", RotateCcw], [90, "Rotate right", RotateCw]] as const).map(([by, label, Icon]) => (
    <Square42 key={by} label={label} onClick={() => go(rotate(s, by), "flat")}><Icon size={18} /></Square42>
  ));

  const list = (embed ? box.w : width) < LIST_W;
  // The page's own buttons float in the device's corner, so the card opens on the device.
  const corner = (
    <div style={{ position: "absolute", top: list ? 12 : 16, right: list ? 12 : 16, zIndex: 5, display: "flex", gap: 6 }}>
      <div style={{ position: "relative" }}>
        <Square42 label="More" on={more} onClick={() => setMore((m) => !m)}><Ellipsis size={18} /></Square42>
        {more && (
          <div style={{ position: "absolute", right: 0, top: 50, zIndex: 5, width: list ? "calc(100vw - 64px)" : 400, maxWidth: 400, padding: 14, borderRadius: 18, background: "var(--card)", boxShadow: "0 0 0 0.5px var(--line), 0 18px 50px rgb(0 0 0 / 0.35)", display: "grid", gap: 12, justifyItems: "stretch" }}>
            {/* Before and after: the same site as a plain mobile site, then with Duet. */}
            <form onSubmit={(e) => { e.preventDefault(); setPage(String(new FormData(e.currentTarget).get("url") ?? "").trim()); }} style={{ ...group, alignItems: "center", gap: 6, padding: "0 6px 0 14px" }}>
              <Globe size={16} style={{ color: "var(--dim)", flexShrink: 0 }} />
              <input name="url" type="text" inputMode="url" autoCapitalize="off" spellCheck={false} placeholder="Any URL, or empty for the skeleton" defaultValue={page}
                style={{ flex: 1, minWidth: 0, height: 36, border: 0, background: "transparent", color: "var(--ink)", font: "400 15px -apple-system, system-ui", outline: "none" }} />
              <button type="submit" aria-label="Load in Safari" style={{ ...control, width: 36, height: 36, display: "grid", placeItems: "center", background: "transparent" }}><ArrowRight size={16} /></button>
            </form>
          </div>
        )}
      </div>
    </div>
  );

  // Icons only, a one-of group titled by its choice, so the four questions sit in one row under the stage.
  const panel = !list && (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: 6, rowGap: 12, padding: "4px 14px 18px" }}>
      {sections.map((x, i) => (
        <div key={x.key} role="toolbar" aria-label={x.title} style={{ display: "grid", gap: 8, alignContent: "start", padding: "0 10px", borderLeft: i ? "0.5px solid var(--line)" : undefined }}>
          <div style={caption}>{x.one ? x.opts.find((o) => o.on)?.label : x.title}</div>
          <div style={{ display: "flex", gap: 4, minWidth: (x.slots ?? x.opts.length) * 48 - 4 }}>
            {x.opts.map((o) => <Square42 key={o.id} label={o.hint ?? o.label} on={o.on} off={o.off} onClick={o.pick}>{o.icon}</Square42>)}
          </div>
        </div>
      ))}
    </div>
  );

  // Rotate, fold and the camera act on the device itself, so they sit right under it. Reset view is always in reach,
  // since a stray drag or swipe orbits the model; on the landing page it also locks the stage, so the page scrolls again.
  const handle = (
    <div style={{ alignSelf: "center", width: list ? "100%" : "min(380px, calc(100% - 32px))", margin: list ? "4px 0 6px" : "6px 0 14px", display: "flex", alignItems: "center", gap: 4, padding: 4, borderRadius: 16, background: "color-mix(in srgb, var(--card), transparent 20%)", backdropFilter: "blur(20px)", boxShadow: "0 0 0 0.5px var(--line)", boxSizing: "border-box" }}>
      {turns}<span style={{ width: 8 }} />{slider}<span style={{ width: 8 }} />{embed ? <Square42 label={manual ? "Lock, reset view" : "Unlock to drag the device"} on={manual} onClick={() => manual ? lock() : setManual(true)}>{manual ? <LockOpen size={18} /> : <Lock size={18} />}</Square42> : <Square42 label="Reset view" onClick={front}><Rotate3d size={18} /></Square42>}
    </div>
  );

  // Narrow: every question open at once, one row each, its title over what is chosen and the icons beside it. Too narrow for both, the icons wrap under the title.
  const rows = list && (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6, padding: "0 0 14px" }}>
      {sections.map((x) => (
        <div key={x.key} role="toolbar" aria-label={x.title} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, rowGap: 4, padding: "6px 6px 6px 14px", borderRadius: 16, background: "var(--card)", boxShadow: "0 0 0 0.5px var(--line)" }}>
          <div style={{ flex: "1 0 52px", minWidth: 0 }}>
            <div style={caption}>{x.title}</div>
            <div style={{ font: "600 14px/1.3 -apple-system, system-ui", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.one ? x.opts.find((o) => o.on)?.label : x.opts.filter((o) => o.on).map((o) => o.label).join(", ") || "None"}</div>
          </div>
          <div style={{ display: "flex", gap: 4, marginLeft: "auto", justifyContent: "flex-end", minWidth: (x.slots ?? x.opts.length) * 48 - 4 }}>
            {x.opts.map((o) => <Square42 key={o.id} label={o.hint ?? o.label} on={o.on} off={o.off} onClick={o.pick}>{o.icon}</Square42>)}
          </div>
        </div>
      ))}
    </div>
  );

  // On the landing page: the device, its controls under it.
  if (embed) return (
    <div ref={stage} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: STAGE_GAP, width: "100%" }}>
      {/* The 3D page declares no color-scheme, so its iframe stays light: on the dark theme a dark iframe over a light
          document gets an opaque white backdrop instead of showing the page through. */}
      {/* Locked, a shield lies over the device: WebKit still hands a wheel over an iframe to the iframe even with
          pointer-events: none, which traps the page's scroll. Without the landing page's controls (an example block),
          a tap on the device, or Use the device, unlocks it; Done or Escape locks it again. */}
      <div style={{ position: "relative", width: "100%" }}>
        {url && <iframe ref={duo} src={url} title="iPhone Duo, 3D" tabIndex={manual ? undefined : -1} onLoad={send}
          style={{ width: "100%", height: box.h || 260, border: 0, display: "block", background: "transparent", colorScheme: "light", pointerEvents: manual ? undefined : "none" }} />}
        {!manual && <div data-stage-shield onClick={chrome ? undefined : () => setManual(true)} style={{ position: "absolute", inset: 0, cursor: chrome ? undefined : "pointer" }} />}
      </div>
      {/* Under the device, not over it: the chip would cover the bottom bezel. */}
      {!chrome && <div ref={below} className="stage-under">{manual
        ? <button type="button" className="stage-chip" onClick={lock} title="Done, the page scrolls over the device again (Esc)"><Lock size={16} aria-hidden />Done</button>
        : <button type="button" className="stage-chip" onClick={() => setManual(true)}><Hand size={16} aria-hidden />Use the device</button>}</div>}
      {chrome && <div ref={below} style={{ width: "100%", display: "flex", flexDirection: "column" }}>{handle}{panel}{rows}<div style={{ alignSelf: "center", display: "flex", alignItems: "center", gap: 8 }}>
        <Segmented value={duet ? "on" : "off"} onChange={(v) => setDuet(v === "on")} options={[["off", "Without Duet"], ["on", "With Duet"]]} /></div></div>}
    </div>
  );

  // A clip: the device alone on the page's own background, never transparent, sized to the window.
  if (film || !chrome) return (
    <div style={{ position: "fixed", inset: 0, background: "var(--bg)" }}>
      {url && <iframe ref={duo} src={url} title="iPhone Duo, 3D" onLoad={send} style={{ width: "100%", height: "100%", border: 0, display: "block", background: "var(--bg)", colorScheme: "light" }} />}
    </div>
  );

  // A compact card centred on the page, the way it sits on the site's landing page.
  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: list ? 16 : 32, boxSizing: "border-box", background: "var(--bg)" }}>
      <div style={{ position: "relative", width: "100%", maxWidth: 860, display: "flex", flexDirection: "column", borderRadius: list ? 22 : 28, background: "radial-gradient(120% 90% at 50% 35%, color-mix(in srgb, var(--bg), #888 14%), var(--bg))", boxShadow: "0 0 0 0.5px var(--line), 0 30px 80px rgb(0 0 0 / 0.25)" }}>
        <div style={{ position: "relative" }}>
          {corner}
          {url && <iframe ref={duo} src={url} title="iPhone Duo, 3D" onLoad={send} style={{ width: "100%", height: list ? "min(52vh, 440px)" : "min(58vh, 560px)", border: 0, display: "block", background: "transparent", colorScheme: "light" }} />}
        </div>
        {handle}
        {panel}
        {rows}
        <div style={{ display: "flex", justifyContent: "center", padding: list ? "0 12px 16px" : "0 14px 20px" }}>
          <Segmented value={duet ? "on" : "off"} onChange={(v) => setDuet(v === "on")} options={[["off", "Without Duet"], ["on", "With Duet"]]} />
        </div>
      </div>
    </div>
  );
}


/** Drops the camera from the shell's saved view ("os.view": its hinge, turn and HUD stay), so it starts in front. */
function frontView() {
  try {
    const v = JSON.parse(localStorage.getItem("os.view") ?? "null");
    if (!v || typeof v !== "object" || !("az" in v || "pol" in v || "dist" in v)) return;
    delete v.az; delete v.pol; delete v.dist;
    localStorage.setItem("os.view", JSON.stringify(v));
  } catch { /* storage blocked, or not JSON: the shell reads nothing either */ }
}

/** The device never zooms (#279): the 3D page's orbit controls dolly on the wheel and on a trackpad pinch (a wheel
 *  with Control held), so the scene's own window catches both first and stops them reaching its canvas. A plain wheel
 *  keeps its default, so the page still scrolls; a pinch, and Safari's gesture events, lose theirs, so the browser does
 *  not zoom the page either. Turning and the other controls are untouched. Once per window: the frame's load runs it
 *  again for a new document. */
function noZoom(w: Window | null | undefined) {
  const g = w as (Window & { __duoNoZoom?: boolean }) | null | undefined;
  try {
    if (!g || g.__duoNoZoom) return;
    g.__duoNoZoom = true;
    g.addEventListener("wheel", (e) => { e.stopImmediatePropagation(); if (e.ctrlKey) e.preventDefault(); }, { capture: true, passive: false });
    for (const t of ["gesturestart", "gesturechange"]) g.addEventListener(t, (e) => e.preventDefault(), { capture: true, passive: false });
  } catch { /* another origin's document: not ours to touch */ }
}

interface Opt { id: string; label: string; icon: ReactNode; on: boolean; off?: boolean; pick: () => void; hint?: string }
interface Section { key: string; title: string; one?: boolean; slots?: number; opts: Opt[] }

const caption: CSSProperties = { font: "500 12px -apple-system, system-ui", color: "var(--dim)", whiteSpace: "nowrap" };
const lit = (on?: boolean): CSSProperties => on
  ? { background: "color-mix(in srgb, var(--accent), transparent 80%)", boxShadow: "inset 0 0 0 1.5px var(--accent)", color: "var(--ink)" }
  : { background: "color-mix(in srgb, var(--ink), transparent 94%)", color: "var(--ink)" };

function Square42({ label, on, off, onClick, children }: { label: string; on?: boolean; off?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} disabled={off} aria-label={label} title={label} aria-pressed={on}
      style={{ ...control, width: 44, height: 44, borderRadius: "var(--r-sm, 12px)", padding: 0, flex: "none", display: "grid", placeItems: "center", opacity: off ? 0.35 : 1, cursor: off ? "default" : "pointer", transition: "background 0.2s, box-shadow 0.2s", ...lit(on) }}>{children}</button>
  );
}


/** /duo3d: the card, or with `?clip=<name>&theme=light|dark&chrome=0[&mark=<loopback url>]` one clip played once
 *  for the recorder. */
export function Duo3DPage() {
  const q = useSyncExternalStore(() => () => {}, () => location.search, () => null);
  const p = new URLSearchParams(q ?? ""), clip = p.get("clip"), theme = p.get("theme"), to = p.get("mark");
  try { if (to && /^(127\.0\.0\.1|localhost)$/.test(new URL(to).hostname)) markTo = to; } catch { /* not a URL */ }
  // A clip's theme is the site's pick too, so the Duo's frames and the pages on its screens (each its own document,
  // light by the iframes' color-scheme) draw in it. Set before they load: they read it once, then on storage events.
  if (clip && (theme === "light" || theme === "dark")) try { localStorage.setItem("duet-theme", theme); } catch { /* storage blocked */ }
  useEffect(() => {
    if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-lg-theme", theme);
  }, [theme]);
  // The query is only known in the browser: the page's background until then.
  if (q === null) return <div style={{ position: "fixed", inset: 0, background: "var(--bg)" }} />;
  if (clip && CLIPS[clip]) return <Duo3D key={clip} clip={clip} chrome={p.get("chrome") !== "0"} />;
  return <Duo3D />;
}
