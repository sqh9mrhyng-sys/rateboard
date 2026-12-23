"""My Analytics in a real browser, on made-up data. BASE, OUT (screenshots), WIDTHS, PAGES. Needs the seed (mine-seed.mjs) and a local server."""
import os, sys, json, urllib.request
from playwright.sync_api import sync_playwright
B=os.environ.get('BASE','http://127.0.0.1:8941'); OUT=os.environ.get('OUT','/tmp/shots'); W=[int(x) for x in os.environ.get('WIDTHS','390,1440').split(',')]
PG=os.environ.get('PAGES','overview,portfolio,players,players/*,sports,sports/0,packs,market,swaps,swaps/3,160s,earnings,records,transactions,insights,data').split(','); os.makedirs(OUT,exist_ok=True)
def tok(k):
    r=urllib.request.Request(B+'/api/kv',json.dumps({'op':'auth','key':k,'name':k,'hash':'s:'+k}).encode(),{'content-type':'application/json'}); return json.load(urllib.request.urlopen(r))['token']
T=tok('dennis'); bad=0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w in W:
        c=b.new_context(viewport={'width':w,'height':844 if w<700 else 1000},has_touch=w<900,is_mobile=w<900,device_scale_factor=1)
        c.add_init_script(f"try{{localStorage.setItem('ratebrd_token_v1','{T}');localStorage.setItem('ratebrd_device_v1','t')}}catch(e){{}}")
        g=c.new_page(); er=[]; g.on('pageerror',lambda e:er.append('ERR '+str(e)[:300])); g.on('console',lambda m: er.append('CON '+m.text[:300]) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
        g.goto(B+'/my-analytics',wait_until='domcontentloaded'); g.wait_for_selector('.hero',timeout=20000); pk=g.evaluate("fetch('/api/mine?op=data&f=core',{headers:{'x-rb-token':localStorage.getItem('ratebrd_token_v1')}}).then(r=>r.json()).then(j=>j.passes.sort((a,b)=>(b.earned||0)-(a.earned||0))[0].k)")
        for q in PG:
            h=q.replace('*',pk); t=g.evaluate("""async h=>{const t=performance.now();location.hash='#'+h;await new Promise(r=>setTimeout(r,60));for(let i=0;i<200&&document.querySelector('#view>.wait');i++)await new Promise(r=>setTimeout(r,50));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return performance.now()-t}""",h); g.wait_for_timeout(350)
            o=g.evaluate("""()=>{const W=document.documentElement.clientWidth,bad=[];for(const e of document.querySelectorAll('#view *')){const r=e.getBoundingClientRect();if(r.width&&r.right>W+1&&!e.closest('.tw,.cal,.seg,.vl,.cps,svg,.hn,.tn'))bad.push(e.tagName+'.'+(e.className.baseVal??e.className)+' '+Math.round(r.right))}return{sw:document.documentElement.scrollWidth-W,bad:bad.slice(0,4),err:/didn't load/.test(document.querySelector('#view').textContent)&&document.querySelector('#view .nil').textContent}}""")
            if o['sw']>0 or o['bad'] or o['err'] or er: bad+=1; print(w,q,o,er[:3]); er.clear()
            g.screenshot(path=f"{OUT}/{w}-{q.replace('/','_').replace('*','p')}.png",full_page=True); print(w,q,round(t),'ms',end='; ')
        print(); c.close()
    b.close()
print('PROBLEMS',bad); sys.exit(1 if bad else 0)
