"""The same loadout gives the same numbers everywhere (2026-12-22). For all 18 prebuilt loadouts: Prebuilt's saved answer,
what Breakdown shows, and an independent scorer written here (it shares no code with otdcalc.js) must agree. Then the same
with requests refused, slow, and never answered: no partial total may ever show as final.
  BASE=http://127.0.0.1:8802 python3 server/tests/otd-match.py          (or BASE=https://raxacademy.app for the live site)"""
import os,json,random,collections as C,datetime as dt
from playwright.sync_api import sync_playwright
B=os.environ.get('BASE','http://127.0.0.1:8802'); LIVE='127.0.0.1' not in B; ok=0; bad=[]
def ck(n,c,x=''):
    global ok
    if c: ok+=1
    else: bad.append(n)
    print('PASS' if c else 'FAIL',n,x)
def score(players,games,mult,cap,start,claims=3):
    st=dt.date.fromisoformat(start); by=C.defaultdict(list); rem=[cap]*len(players); won=[0]*len(players); tot=lost=days=0
    for i,p in enumerate(players):
        for d,r in games[f"{p['sport']}:{p['season']}:{p['id']}"]: by[d].append((i,p['sport'],r*mult))
    for n in range(365):
        L=[(i,s,min(v,rem[i])) for i,s,v in by.get((st+dt.timedelta(n)).strftime('%m-%d'),[])]; L=sorted([x for x in L if x[2]>0],key=lambda q:-q[2])
        if not L: continue
        cnt=C.Counter(); take=[]; rest=[]
        for q in L: (take if cnt[q[1]]<2 else rest).append(q); cnt[q[1]]+=1
        if claims==3 and rest: take.append(rest[0])
        for i,s,v in take: tot+=v; won[i]+=v; rem[i]-=v
        lost+=sum(q[2] for q in L)-sum(q[2] for q in take); days+=1
    return tot,lost,days,won
num=lambda t:int(''.join(ch for ch in t.split('rax')[0] if ch.isdigit()) or -1)
with sync_playwright() as pw:
    k={'proxy':{'server':os.environ['HTTPS_PROXY']}} if LIVE and os.environ.get('HTTPS_PROXY') else {}
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--ignore-certificate-errors'],**k)
    def new(mode='ok'):
        c=b.new_context(viewport={'width':1280,'height':900},ignore_https_errors=True); st={'n':0,'mode':mode}
        def h(r):
            st['n']+=1; m=st['mode']
            if m=='flaky' and st['n']%3!=0: return r.fulfill(status=503,content_type='application/json',body='{"error":"Busy"}')
            if m=='dead': return r.fulfill(status=503,content_type='application/json',body='{"error":"Busy"}')
            if m=='cut': return r.abort()
            if m=='one':
                x=r.fetch(); j=x.json(); key=sorted(j['status'])[0]; j['status'].pop(key); j['games'].pop(key,None); return r.fulfill(status=200,content_type='application/json',body=json.dumps(j))
            return r.continue_()
        c.route('**/api/swaps?op=otdgames*',h); return c,st
    show=lambda p: p.evaluate("({v:!document.querySelector('#b-main').hidden,t:document.querySelector('#h-total').textContent,partial:!document.querySelector('#b-part').hidden,st:document.querySelector('#b-state').innerText})")
    c,_=new(); p=c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)[:200])); reqs=[]; p.on('response',lambda r:reqs.append((r.status,r.url)) if '/api/' in r.url else None)
    p.goto(B+'/otd?tab=b'); p.wait_for_function("!document.querySelector('#b-main').hidden",timeout=30000)
    ck('no game request refused on a first visit',not [r for r in reqs if r[0]>=400 and 'otdgames' in r[1]],[r for r in reqs if r[0]>=400][:3]); ck('games come in one request',len([r for r in reqs if 'op=otdgames' in r[1]])==1,len([r for r in reqs if 'otdpool' in r[1] or 'otdgames' in r[1]]))
    docs=p.evaluate("(async()=>{const o={};for(const l of PRELO){const d=await pbDoc(l.id.slice(4));o[l.id.slice(4)]=d}return o})()"); ck('18 loadouts',len(docs)==18,len(docs))
    G={}
    for id,d in docs.items():
        p.select_option('#losel','pre:'+id); p.wait_for_function(f"ACTIVE==='pre:{id}'&&!document.querySelector('#b-main').hidden&&P.length==={len(d['players'])}&&P.every(x=>gStat(x)==='ok')",timeout=20000); p.wait_for_timeout(40)
        s=p.evaluate("(()=>{const keep=S.active;S.active=true;P=bView(compose(activeLo()));build();const y=OTDCalc.year(P,{claims:3}),z=OTDCalc.year(P,{claims:2});S.active=keep;return{total:y.total,lost:y.lost,days:y.claimDays,from:y.from,won:y.per.map(x=>x.won),two:z.total,games:Object.fromEntries(P.map(x=>[x.key,x.games])),shown:document.querySelector('#h-total').textContent,days2:document.querySelector('#t-days').textContent,lost2:document.querySelector('#t-lost').textContent}})()")
        cap=d['cap'] or 1e18; t,l,n,w=score(d['players'],s['games'],d['mult'],cap,s['from']); t2=score(d['players'],s['games'],d['mult'],cap,s['from'],2)[0]
        same=s['from']==d['from'] or not d['cap']; near=lambda a,b:abs(a-b)<1.01
        ck(id,near(t,s['total']) and near(l,s['lost']) and n==s['days'] and near(t2,s['two']) and all(near(a,b) for a,b in zip(w,s['won'])) and num(s['shown'])==round(s['total']) and (not same or near(s['total'],d['total'])),f"prebuilt {d['total']:,} breakdown {s['shown']} reference {t:,.0f} days {n} lost {l:,.0f} two-claim {t2:,.0f}")
    want=docs['all_i1']['total']
    for i in range(3): p.evaluate("localStorage.removeItem('otd_gactive_v1')"); p.goto(B+'/otd?tab=b'); p.reload(); p.wait_for_function("!document.querySelector('#b-main').hidden",timeout=30000); ck(f'refresh {i+1} same total',num(show(p)['t'])==want,show(p)['t'])
    # quick switching: the last pick wins
    p.evaluate("(()=>{for(const id of ['nba_i1','mlb_l1','golf_i1','wnba_l1']){const s=document.querySelector('#losel');s.value='pre:'+id;s.dispatchEvent(new Event('change'))}})()"); p.wait_for_timeout(2500); ck('rapid switching ends on the last pick',abs(num(show(p)['t'])-docs['wnba_l1']['total'])<2 or bool(docs['wnba_l1']['cap']),show(p)['t']); ck('no page errors',not errs,errs)
    c.close()
    c,st=new('flaky'); p=c.new_page(); p.goto(B+'/otd?tab=b'); p.wait_for_function("!document.querySelector('#b-main').hidden",timeout=30000); ck('refused twice, then full total',num(show(p)['t'])==want,(show(p)['t'],st['n'])); c.close()
    c,st=new('dead'); p=c.new_page(); p.goto(B+'/otd?tab=b'); p.wait_for_selector('#ld-again',timeout=40000); s=show(p); ck('never loads: says 0 of 24, no total',not s['v'] and '0 of 24' in s['st'],s['st'][:140])
    st['mode']='ok'; p.click('#ld-again'); p.wait_for_function("!document.querySelector('#b-main').hidden",timeout=20000); ck('Try again gives the full total',num(show(p)['t'])==want,show(p)['t']); c.close()
    c,st=new('one'); p=c.new_page(); p.goto(B+'/otd?tab=b'); p.wait_for_selector('#ld-part',timeout=40000); s=show(p); ck('23 of 24: says so, no total',not s['v'] and '23 of 24' in s['st'],s['st'][:140])
    p.click('#ld-part'); p.wait_for_timeout(500); s=show(p); ck('shown on request, marked partial',s['v'] and s['partial'] and num(s['t'])<want,s['t']); st['mode']='ok'; p.click('#pt-again'); p.wait_for_timeout(2500); s=show(p); ck('rest loaded: full, no longer partial',num(s['t'])==want and not s['partial'],s['t']); c.close()
    b.close()
print(ok,'passed',len(bad),'failed',bad)
