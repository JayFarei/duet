import { test, expect } from "@playwright/test";
const active = (p: any) => p.evaluate(() => { const a = document.activeElement as HTMLElement; return a.tagName + ":" + (a.getAttribute("aria-label") || (a.tagName === "BODY" ? "" : a.textContent?.trim().slice(0,30))); });
test("A: pointer click on burger: what does the hook capture as opener; Escape target", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto("/quality");
  await expect(page.locator("html")).toHaveAttribute("data-duet-mode", "inline");
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.click(); await expect(page.getByRole("button", { name: "Home", exact: true })).toBeFocused();
  await page.keyboard.press("Escape"); await page.waitForTimeout(500);
  console.log("A after Escape:", await active(page));
});
test("B: keyboard-activated pane menu, Enter on item: focus returns to trigger?", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto("/quality");
  await expect(page.locator("html")).toHaveAttribute("data-duet-mode", "inline");
  const more = page.locator(".duet-pane-bar").getByRole("button", { name: "More" });
  await more.focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Save" })).toBeFocused();
  await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  await expect(page.getByRole("menu")).toHaveCount(0);
  console.log("B after select:", await active(page));
});
test("C: keyboard-activated overflow menu, Enter on item", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto("/quality");
  await expect(page.locator("html")).toHaveAttribute("data-duet-mode", "inline");
  const more = page.locator(".duet:not(.duet-sidebar)").getByRole("button", { name: "More", exact: true });
  await more.focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("Enter"); await page.waitForTimeout(1200);
  console.log("C after select:", await active(page));
});
