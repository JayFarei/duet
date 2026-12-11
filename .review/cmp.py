import re,sys,collections
def load(f):
    d={}
    for l in open(f):
        c=[x.strip() for x in l.split(' | ')]
        m=re.match(r'\| (\S+) \| (PASS|FAIL|BLOCKED)',l)
        if m: d[m[1]]=(m[2],c[2] if len(c)>2 else '',c[4] if len(c)>4 else '')
    return d
a,b=load('pr248-e2e.md'),load('main-e2e.md')
print(len(a),len(b),collections.Counter(v[0] for v in a.values()),collections.Counter(v[0] for v in b.values()))
print('only one side',set(a)^set(b))
def scen(k):
    return k
print('DIFF or non-pass:')
for k in a:
    if k not in b: continue
    if a[k][0]!='PASS' or b[k][0]!='PASS':
        print(k,'PR',a[k][0],'MAIN',b[k][0]); print('   PR:',a[k][2][:170]); print('   MN:',b[k][2][:170])
g=collections.OrderedDict()
for k in a:
    p=k.split('-')[0] if not k.startswith(('live-','open-')) else '-'.join(k.split('-')[:2])
    g.setdefault(p,[0,0,0,0,0,0])
    i={'PASS':0,'FAIL':1,'BLOCKED':2}
    g[p][i[a[k][0]]]+=1
    if k in b: g[p][3+i[b[k][0]]]+=1
for p,v in g.items(): print(p,v)
