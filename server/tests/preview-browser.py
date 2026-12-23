"""The /preview site in a real browser: every screen at 10 widths, moving around, filters, slow and failed requests, both looks,
and that nothing leaks into the current site. BASE=… TOKENS=folder with tok_dennis and tok_tess (optional) python3 …"""
import os,json,sys
from playwright.sync_api import sync_playwright
B=os.environ.get('BASE','http://127.0.0.1:8871'); T=os.environ.get('TOKENS'); LIVE='127.0.0.1' not in B; ok=0; bad=[]
def ck(n,c,x=''):
    global ok
    if c: ok+=1
    else: bad.append(n)
    print('PASS' if c else 'FAIL',n,'' if c and not x else x)
PG=['','/packs','/packs?tab=golf','/otd','/otd?id=nba_l1','/otd?tab=mine','/otd?tab=build','/boosts','/polls','/market','/market?tab=prices','/market?tab=offers','/market?tab=owners','/market?tab=passes','/leaders','/learn','/learn/golf-best-seasons','/learn/pack-odds-explained','/tools','/methodology','/guide','/about','/privacy','/terms']
with sync_playwright() as pw:
    k={'proxy':{'server':os.environ['HTTPS_PROXY']}} if LIVE and os.environ.get('HTTPS_PROXY') else {}
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--ignore-certificate-errors'],**k); errs=[]
    def ctx(w=1280,h=900,who=None):
        c=b.new_context(viewport={'width':w,'height':h},ignore_https_errors=True); c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(B) or r.request.url.startswith('data:') else r.abort())
        if who: t=open(f'{T}/tok_{who}').read().strip(); c.add_init_script(f"localStorage.setItem('ratebrd_token_v1','{t}');localStorage.setItem('ratebrd_device_v1',JSON.stringify({{key:'{who}',name:'{who}'}}))")
        p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)[:200])); return c,p
    ready=lambda p: p.wait_for_function("!document.querySelector('#view>.sk1')&&document.querySelector('#view').children.length>0",timeout=30000)
    for w in (320,375,390,430,768,1024,1280,1440,1920,2560):
        c,p=ctx(w); worst=(0,'')
        for u in PG if w in (320,390,1024,1440) else PG[:12]:
            p.goto(B+'/preview'+u); ready(p); p.wait_for_timeout(120); o=p.evaluate("document.documentElement.scrollWidth-innerWidth"); worst=max(worst,(o,u))
        ck(f'{w}px: no sideways scroll',worst[0]<=0,worst if worst[0]>0 else ''); c.close()
    # first HTML, headers, separation
    c,p=ctx(); r=c.request.get(B+'/preview'); h=r.text(); ck('first HTML has real content','rax a year' in h and h.count('<tr')>30,h.count('<tr')); ck('noindex',"noindex" in h and 'noindex' in r.headers.get('x-robots-tag','')); ck('no ad code','adsbygoogle' not in h and 'googlesyndication' not in h)
    ck('not in the sitemap','/preview' not in c.request.get(B+'/sitemap.xml').text()); home=c.request.get(B+'/').text(); ck('current Home unchanged and has no link here','href="/preview' not in home and '/preview/app.js' not in home); r=c.request.get(B+'/preview/nothing-here'); ck('unknown page is a 404',r.status==404,r.status); ck('data for unknown view is a 404',c.request.get(B+'/preview/data/zzz').status==404)
    r=c.request.get(B+'/preview/data/packs?sport=../../x&season=1'); ck('odd input refused quietly',r.status==200 and r.json()['packs'] is None,r.status); r=c.request.get(B+'/preview/learn/..%2f..%2fserver'); ck('no path tricks',r.status in (400,404),r.status)
    ck('no usernames in offers','user' not in json.dumps((c.request.get(B+'/preview/data/market').json().get('offers') or {}).get('rows',[])[:50]))
    # moving around
    p.goto(B+'/preview'); ready(p); p.click('.nav a[href="/preview/packs"]'); p.wait_for_function("document.querySelector('h1')?.textContent==='Pack data'"); ck('nav without a reload',p.url.endswith('/preview/packs') and p.title().startswith('Pack data'))
    p.select_option('[data-act=min]','200'); p.fill('[data-act=q]','jo'); p.wait_for_timeout(300); n=p.locator('[data-list] tbody tr').count(); p.click('.nav a[href="/preview/boosts"]'); p.wait_for_function("document.querySelector('h1')?.textContent==='Boosts today'"); p.go_back(); p.wait_for_function("document.querySelector('h1')?.textContent==='Pack data'"); p.wait_for_timeout(200)
    ck('Back keeps the filters',p.input_value('[data-act=q]')=='jo' and p.input_value('[data-act=min]')=='200' and p.locator('[data-list] tbody tr').count()==n,n); p.fill('[data-act=q]',''); p.select_option('[data-act=min]','1'); p.wait_for_timeout(300)
    p.evaluate("scrollTo(0,900)"); p.wait_for_timeout(100); p.click('.nav a[href="/preview/leaders"]'); p.wait_for_function("document.querySelector('h1')?.textContent==='Season leaders'"); ck('new page starts at the top',p.evaluate('scrollY')<5); p.go_back(); p.wait_for_function("document.querySelector('h1')?.textContent==='Pack data'"); p.wait_for_timeout(250); ck('Back returns to the same spot',abs(p.evaluate('scrollY')-900)<60,p.evaluate('scrollY')); p.go_forward(); p.wait_for_function("document.querySelector('h1')?.textContent==='Season leaders'"); ck('Forward works',True)
    p.click('[data-act=sort][data-v=a]'); ck('sort says which way',p.locator('th[aria-sort=descending]').inner_text().startswith('Per game')); v=[float(x) for x in p.locator('[data-list] tbody tr td:nth-child(5)').all_inner_texts()[:20]]; ck('sorted',v==sorted(v,reverse=True),v[:4])
    p.click('[data-act=sport][data-v=golf]'); p.wait_for_function("document.querySelector('[data-act=sport][data-v=golf]')?.getAttribute('aria-pressed')==='true'"); ck('sport is in the address','sport=golf' in p.url); p.reload(); ready(p); ck('refresh keeps it',p.get_attribute('[data-act=sport][data-v=golf]','aria-pressed')=='true')
    # rapid switching: last one wins
    p.goto(B+'/preview'); ready(p); p.evaluate("for(const h of ['packs','polls','market','leaders','boosts'])document.querySelector(`.nav a[href=\"/preview/${h}\"]`).click()"); p.wait_for_timeout(1800); ck('rapid tab switching ends on the last',p.inner_text('h1')=='Boosts today' and p.url.endswith('/boosts'),p.url)
    p.goto(B+'/preview'); ready(p); 
    for f in ('boosts','packs','movers','otd'): p.click(f'[data-act=feat][data-v={f}]'); ck('featured: '+f,p.get_attribute(f'[data-act=feat][data-v={f}]','aria-selected')=='true' and len(p.inner_text('.fbody'))>60)
    p.click('[data-act=rar][data-v=l1]'); ck('rarity switch on Overview','12,500' in p.inner_text('[data-sec=otdg]')); p.click('[data-act=psp][data-v=nba]'); p.wait_for_timeout(1500); ck('pack sport switch','2026-27' in p.inner_text('[data-sec=packs]') and p.get_attribute('[data-act=psp][data-v=nba]','aria-pressed')=='true')
    # OTD numbers match the saved loadouts, all 18
    L=c.request.get(B+'/api/swaps?op=otdprebuilt').json()['list'] if LIVE else None
    miss=[]
    for sp in ['all','nfl','ncaaf','nba','ncaam','nhl','mlb','wnba','golf']:
        for r0 in ('i1','l1'):
            p.goto(f'{B}/preview/otd?id={sp}_{r0}'); ready(p); d=c.request.get(f'{B}/preview/data/otd?id={sp}_{r0}').json()['hero']; got=int(p.inner_text('.big b').replace(',','')); cal=sum(x[1] for x in d['cal'])
            if got!=d['total'] or abs(cal-got)>400 or p.locator('.stick tbody tr').count()!=d['size'] or (L and next(x for x in L if x['id']==f'{sp}_{r0}')['total']!=got): miss.append((sp,r0,got,d['total'],cal))
    ck('all 18 loadouts show their saved totals',not miss,miss)
    p.locator('.days button').first.click(); ck('day sheet opens',p.locator('dialog[open] .dsr').count()>0); p.keyboard.press('Escape'); ck('Escape closes it',p.locator('dialog[open]').count()==0)
    # builder as a guest
    p.goto(B+'/preview/otd?id=mlb_i1'); ready(p); p.click('text=Copy to builder'); p.wait_for_selector('#btot .facts,#btot .warnb',timeout=20000); ck('copied 8 players',p.locator('#badds .addr').count()==8)
    if LIVE or os.environ.get('MATCH'): p.wait_for_timeout(1500); ck('builder total = best found',p.inner_text('#btot .big b')==f"{c.request.get(B+'/preview/data/otd?id=mlb_i1').json()['hero']['total']:,}",p.inner_text('#btot .big b'))
    p.click('[data-act=bsave]'); p.wait_for_timeout(600); g=p.evaluate("JSON.parse(localStorage.otd_guest_loads_v1||'[]')"); ck('guest loadout saved in the format the current site reads',len(g)==1 and len(g[0]['adds'])==8 and g[0]['base']=='none'); p.click('[data-act=brm][data-v="0"]'); p.wait_for_timeout(700); ck('shows what changed before saving','Removed' in p.inner_text('#bdiff')); p.goto(B+'/preview/otd?tab=mine'); p.wait_for_selector('[data-lr]'); ck('listed under My loadouts',p.locator('[data-lr]').count()==1)
    c.close()
    # failures
    c,p=ctx(); p.goto(B+'/preview'); ready(p); c.route('**/preview/data/**',lambda r:r.fulfill(status=503,body='{}')); p.click('.nav a[href="/preview/polls"]'); p.wait_for_selector('[data-act=reload]',timeout=20000); ck('failed load says so and offers a retry','didn' in p.inner_text('#view')); c.unroute('**/preview/data/**'); p.click('[data-act=reload]'); p.wait_for_function("document.querySelector('h1')?.textContent==='Polls'",timeout=15000); ck('Try again works',True); c.close()
    c,p=ctx(); c.route('**/op=otdgames**',lambda r:r.fulfill(status=503,body='{}')); c.route(lambda u:'op=otdgames' in u,lambda r:r.fulfill(status=503,content_type='application/json',body='{"error":"Busy"}')); p.goto(B+'/preview/otd?tab=build&from=nba_i1'); p.wait_for_selector('#btot .warnb',timeout=40000); ck('builder: games missing means no total',p.locator('#btot .big').count()==0,p.inner_text('#btot .warnb')[:70]); c.close()
    c=b.new_context(java_script_enabled=False,ignore_https_errors=True); p=c.new_page(); p.goto(B+'/preview/leaders'); ck('readable with scripts off',p.locator('tbody tr').count()>20); c.close()
    if T:
        for who in ('dennis','tess'):
            c,p=ctx(1440,who=who); p.goto(B+'/preview'); p.wait_for_selector('[data-w=otd] .big',timeout=20000); ck(who+': own home','My OTD year' in p.inner_text('#view')); p.wait_for_timeout(1500); ck(who+': review bar '+('shown' if who=='dennis' else 'hidden'),p.locator('#rv').count()==(1 if who=='dennis' else 0))
            p.click('[data-act=dash]'); p.uncheck('[data-act=wtog][data-v=polls]'); p.click('[data-act=wdn][data-v=otd]'); p.click('[data-act=wok]'); p.wait_for_timeout(1500); ck(who+': sections can be hidden and moved',p.locator('[data-w=polls]').count()==0 and p.locator('[data-w]').first.get_attribute('data-w')=='claims'); p.reload(); p.wait_for_selector('[data-w]'); ck(who+': arrangement kept',p.locator('[data-w=polls]').count()==0)
            H={'x-rb-token':open(f'{T}/tok_{who}').read().strip()}; before=c.request.get(B+'/api/swaps?op=otdloadouts',headers=H).json()['loadouts']; p.goto(B+'/preview/otd?tab=build&from=golf_i1'); p.wait_for_selector('#badds .addr'); p.fill('#bname','Preview test'); p.click('[data-act=bsave]'); p.wait_for_timeout(1200); after=c.request.get(B+'/api/swaps?op=otdloadouts',headers=H).json()['loadouts']; strip=lambda L:[{k:v for k,v in l.items() if k!='at'} for l in L]
            ck(who+': saving adds one and keeps every other loadout as it was',len(after)==len(before)+1 and strip(after)[:len(before)]==strip(before),(len(before),len(after))); c.request.post(B+'/api/swaps?op=otdloadouts',headers=H,data={'loadouts':before})
            if who=='dennis':
                p.goto(B+'/preview/packs'); p.wait_for_selector('#rv'); p.click('[data-rv=phone]'); f=p.frame_locator('#frame iframe'); f.locator('.mnav').wait_for(); p.wait_for_timeout(600); ck('phone preview is 390 wide',p.evaluate("document.querySelector('#frame iframe').contentWindow.innerWidth")==390); ck('no review bar inside the frame',f.locator('#rv').count()==0); p.click('[data-rv=cur]'); p.wait_for_timeout(2500); ck('current site shown for the same page',p.evaluate("document.querySelector('#frame iframe').contentWindow.location.pathname")=='/packs'); p.click('[data-rv=off]'); ck('back to preview',p.locator('#frame').count()==0)
                p.click('[data-rv=guest]'); p.wait_for_timeout(1500); p.goto(B+'/preview'); ready(p); ck('signed-out look shows the public page','Real Sports, worked out' in p.inner_text('#view') and p.inner_text('#acct')=='Sign in'); ck('still signed in',p.evaluate("!!localStorage.ratebrd_token_v1")); p.click('[data-rv=me]'); p.wait_for_selector('[data-w=otd]',timeout=15000); ck('signed-in look comes back',True)
            c.close()
    ck('no page errors',not errs,errs[:5]); b.close()
print(ok,'passed',len(bad),'failed',bad)
