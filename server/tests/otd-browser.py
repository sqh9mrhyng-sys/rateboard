"""OTD in a real browser, signed out and signed in, 390 and 1280 wide (2026-12-22). Needs a local test server:
  node server/tests/otd-seed.mjs $D; DATA_DIR=$D NO_CRON=1 PORT=8802 ROLE=all RS_AUTH_TOKEN=local-fake node server/app.mjs
  build the loadouts once (lib/otdbest.js otdPrebuiltTick on that folder), then DATA_DIR=$D python3 server/tests/otd-browser.py"""
import json,os,re,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright
B=os.environ.get('BASE','http://127.0.0.1:8802'); OUT=os.environ.get('SHOTS','/tmp'); DATA=os.environ['DATA_DIR']; HERE=os.path.dirname(os.path.abspath(__file__))
def post(u,d,h={}): return json.load(urllib.request.urlopen(urllib.request.Request(B+u,json.dumps(d).encode(),{'content-type':'application/json',**h})))
tok={k:post('/api/kv',{'op':'auth','key':k,'name':k,'hash':'s:'+k})['token'] for k in ('dennis','tess')}
urllib.request.urlopen(urllib.request.Request(B+'/api/swaps?op=search&q=ab',headers={'x-rb-token':tok['tess']})).read(); time.sleep(2)
subprocess.run(['node',HERE+'/otd-accounts.mjs',DATA],check=True)
def ctx(b,w,who=None):
    c=b.new_context(viewport={'width':w,'height':850})
    c.route('**/*',lambda r: r.continue_() if r.request.url.startswith(B) or r.request.url.startswith('data:') else r.abort())
    if who: c.add_init_script(f"if(!sessionStorage.x0){{sessionStorage.x0=1;localStorage.setItem('ratebrd_token_v1','{tok[who]}');localStorage.setItem('ratebrd_device_v1',JSON.stringify({{key:'{who}',name:'{who}'}}))}}")
    return c
def page(c,errs,bad):
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)[:200])); p.on('response',lambda r: bad.append((r.status,r.url[len(B):][:90])) if r.status>=400 and r.url.startswith(B) else None); return p
import re
ok=0;fails=[]
def ck(n,c,x=''):
    global ok
    if c: ok+=1
    else: fails.append(n)
    print('PASS' if c else 'FAIL',n,x if not c or x else '')
num=lambda t:int(re.sub(r'[^0-9]','',t.split('rax')[0].split('a year')[0]) or 0)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w in (390,1280):
        c=ctx(b,w); errs,bad=[],[]; p=page(c,errs,bad); calls=[]; p.on('request',lambda r:calls.append((r.method,r.url[len(B):])) if '/api/' in r.url else None)
        shown=lambda: p.evaluate("(()=>{const g=document.querySelector('#page-cbb');return !!g&&!g.classList.contains('hide')&&g.querySelector('.panel-hd h2')?.textContent==='OTD'&&document.querySelector('#page-board').classList.contains('hide')})()")
        T=f'{w} guest '
        # routing
        p.goto(B+'/'); p.wait_for_timeout(1500); l=p.locator('a[href="/board#otd"]').first; ck(T+'home has OTD link',l.count()>0)
        p.evaluate("document.querySelector('a[href=\"/board#otd\"]').click()"); p.wait_for_timeout(3500); ck(T+'home button -> OTD',shown() and p.url.endswith('/board#otd'),p.url)
        p.reload(); p.wait_for_timeout(3000); ck(T+'refresh keeps OTD',shown() and p.url.endswith('/board#otd'))
        p.goto('about:blank'); p.goto(B+'/board?m=games#otd'); p.wait_for_timeout(3500); ck(T+'?m=games kept',shown() and 'm=games' in p.url and p.get_attribute('#page-cbb [data-cm=games]','aria-pressed')=='true')
        rows=p.locator('#cb-body tr, #page-cbb table tbody tr').count(); ck(T+'every game rows',rows>5,rows)
        p.click('#page-cbb [data-cm=players]'); p.wait_for_timeout(1500); ck(T+'tab switch works',p.get_attribute('#page-cbb [data-cm=players]','aria-pressed')=='true' and p.locator('#rbvo').count()==0)
        p.click('#cb-rar'); p.wait_for_timeout(300); ck(T+'Rarities button works',p.locator('#rbvo').count()==0 and p.locator('#cb-rarbar:not(.hide)').count()==1)
        p.select_option('#cb-vm','custom'); p.click('#cb-cols'); p.wait_for_timeout(300); ck(T+'Columns works',p.locator('#rbvo').count()==0 and p.locator('#cb-colbar:not(.hide)').count()==1)
        p.goto('about:blank'); p.goto(B+'/board'); p.wait_for_timeout(2500); ck(T+'plain /board is the board',not shown()); p.evaluate("location.hash='#otd'"); p.wait_for_timeout(1500); ck(T+'hashchange -> OTD',shown())
        # Old game data links open the open game table for a visitor, never the Game data tools (2026-12-22).
        games=lambda: shown() and p.url.endswith('/board?m=games#otd') and p.get_attribute('#page-cbb [data-cm=games]','aria-pressed')=='true' and p.locator('#page-cbb [data-cm=golf]:not(.hide),#page-cbb [data-cm=shift]:not(.hide),#page-cbb [data-cm=hist]:not(.hide)').count()==0
        p.evaluate("location.hash='#gamedata'"); p.wait_for_timeout(1500); ck(T+'#gamedata -> game table',games(),p.url)
        p.goto('about:blank'); p.goto(B+'/board#gamedata'); p.wait_for_timeout(3500); ck(T+'#gamedata direct -> game table',games(),p.url)
        p.goto('about:blank'); p.goto(B+'/misc'); ck(T+'misc: no members card',not p.locator('#gd-more').is_visible()); p.click('a[href="/board?m=games#otd"]'); p.wait_for_timeout(3500); ck(T+'misc Game data -> game table',games(),p.url)
        # prebuilt
        calls.clear(); p.goto(B+'/otd'); p.wait_for_selector('#pb-copy'); p.wait_for_timeout(1200)
        for sp in ['nfl','ncaaf','nba','ncaam','nhl','mlb','wnba','golf','all']:
            for r in ('l1','i1'):
                p.evaluate(f"document.querySelector('[data-pbr={r}]').click()"); p.evaluate(f"document.querySelector('[data-pbs={sp}]').click()"); p.wait_for_function(f"PB.id==='{sp}_{r}'&&!!PB.docs['{sp}_{r}']"); p.wait_for_timeout(60)
                got=p.evaluate("[document.querySelectorAll('#pb .pr').length,document.querySelectorAll('#pb .month').length,document.querySelector('#pb .hero .v').textContent,PB.docs[PB.id].total]")
                if not (got[0]==(24 if sp=='all' else 8) and got[1]>=12 and num(got[2])==got[3]): ck(T+f'prebuilt {sp}_{r}',False,got)
        ck(T+'all 18 prebuilt shown',True)
        ck(T+'address follows', p.url.endswith('/otd?tab=p&p=all_i1'),p.url)
        p.evaluate("document.querySelector('[data-pbs=mlb]').click()"); p.wait_for_timeout(500); p.reload(); p.wait_for_selector('#pb-copy'); ck(T+'prebuilt address survives refresh',p.evaluate("PB.id")=='mlb_i1' and 'MLB' in p.inner_text('#pb .hero'))
        p.locator('#pb .day[data-pbd]').first.click(); ck(T+'day sheet',p.locator('#dbody .cl').count()>0); p.click('#dclose')
        p.screenshot(path=OUT+'/f_{w}_pb.png',full_page=True)
        # compare
        p.click('#pb-cmp'); p.wait_for_selector('#pb-ct'); ck(T+'compare prebuilt',p.locator('#pb-ct tr').count()==20); p.select_option('#pb-with','pre:nba_i1'); p.wait_for_timeout(800); ck(T+'compare switch','NBA' in p.inner_text('#pb-ct')); p.screenshot(path=OUT+'/c_{w}.png')
        tot=p.evaluate("PB.docs['mlb_i1'].total")
        # copy, edit, save
        p.click('#pb-copy'); p.wait_for_timeout(1500); ck(T+'copy opens the builder, same total',num(p.inner_text('#ed-cmp .v'))==tot,(p.inner_text('#ed-cmp .v'),tot)); ck(T+'8 players',p.locator('#ed-adds .ar').count()==8)
        p.click('#ed-adds [data-rm="7"]'); p.wait_for_timeout(500); p.select_option('#ed-adds [data-lv="0"]','4'); p.wait_for_timeout(500); ck(T+'edit',p.locator('#ed-adds .ar').count()==7 and num(p.inner_text('#ed-cmp .v'))<tot)
        p.fill('#ed-name','My test'); p.wait_for_function("document.querySelectorAll('#ed-res [data-add]').length>0",timeout=90000); p.locator('#ed-res [data-add]').first.click(); p.wait_for_timeout(1500); ck(T+'add a suggested player',p.locator('#ed-adds .ar').count()==8)
        p.fill('#ed-q','abbott'); p.wait_for_function("/Results/.test(document.querySelector('#ed-res').textContent)",timeout=60000); ck(T+'player search',p.locator('#ed-res .ar').count()>0)
        p.click('#ed-save'); p.wait_for_timeout(400); p.reload(); p.wait_for_timeout(2000); ck(T+'saved after reload','My test' in p.inner_text('#lo-list') and p.url.endswith('tab=l'),p.url)
        p.click('#lo-new'); ck(T+'new loadout: no passes choice',p.locator('.nlo').is_hidden() and p.locator('#nlguest').is_visible()); p.fill('#nlname','Two'); p.click('#nlgo'); p.wait_for_function("document.querySelectorAll('#ed-res [data-add]').length>0",timeout=90000); p.locator('#ed-res [data-add]').first.click(); p.wait_for_timeout(1200); p.click('#ed-save'); p.wait_for_timeout(300); p.click('#ed-back') if w<1100 else None; p.wait_for_timeout(800);   # from 1100 wide the saved list is always beside the loadout
        ck(T+'second loadout',p.locator('#lo-list .lcw').count()==2)
        p.locator('[data-lodel]').nth(1).click(); p.click('#cf-yes'); p.wait_for_timeout(300); ck(T+'delete',p.locator('#lo-list .lcw').count()==1)
        p.click('[data-tab=b]'); p.wait_for_function("/[1-9]/.test(document.querySelector('#h-total').textContent)&&document.querySelectorAll('#losel option').length===19",timeout=20000); ck(T+'breakdown of own loadout',num(p.inner_text('#h-total'))>0 and p.locator('#losel option').count()==19,p.locator('#losel option').count())
        # compare with own
        p.click('[data-tab=p]'); p.wait_for_selector('#pb-cmp'); p.click('#pb-cmp'); p.wait_for_selector('#pb-ct'); ck(T+'compare with own','My test' in p.text_content('#pb-ct'))
        # optimise
        p.click('#pb-opt'); p.wait_for_timeout(600); ck(T+'optimize further hands over',p.input_value('#op-lo').startswith('pre:'))
        p.fill('#op-bud','30000'); p.select_option('#op-way','pad'); t=time.time(); p.click('#op-go'); p.wait_for_selector('#op-save',timeout=200000); ck(T+'optimize from prebuilt',num(p.inner_text('#op-out .v'))>=tot,f'{time.time()-t:.1f}s')
        p.locator('[data-opadd]').first.click(); p.wait_for_timeout(500); ck(T+'+Loadout makes a copy',p.evaluate("LOADS.some(l=>/^Optimized Combined/.test(l.name)&&l.adds.length>=8)"))
        p.select_option('#op-lo','acct'); p.click('#op-go'); p.wait_for_function("/^Starting from 0/.test(document.querySelector('#op-out .ops .note')?.textContent||'')",timeout=200000); ck(T+'optimize from nothing',num(p.inner_text('#op-out .v'))>0); p.click('#op-save'); p.wait_for_timeout(300)
        n=p.evaluate("LOADS.length"); ck(T+'three kept',n==3,n)
        priv=[x for x in calls if re.search(r'op=(me|games|otdloadouts|scan)\b',x[1])]; ck(T+'no account calls',not priv,priv[:3]); ck(T+'no 4xx',not [x for x in bad if x[0]!=503],bad[:5]); ck(T+'no page errors',not errs,errs[:3])
        # sign in with an existing account list
        who='tess' if w==390 else 'dennis'; H={'x-rb-token':tok[who],'content-type':'application/json'}
        c.request.post(B+'/api/swaps?op=otdloadouts',headers=H,data=json.dumps({'loadouts':[{'id':'keepme','name':'My test','base':'acct','adds':[{'sport':'nba','season':2025,'id':1,'name':'X','lv':4}]}]}))
        p.evaluate(f"localStorage.setItem('ratebrd_token_v1','{tok[who]}');localStorage.setItem('ratebrd_device_v1',JSON.stringify({{key:'{who}',name:'{who}'}}))"); p.goto(B+'/otd'); p.wait_for_selector('#cf-yes',timeout=15000); T=f'{w} member '; ck(T+'offered to keep',p.locator('#cf-yes').is_visible()); p.click('#cf-yes'); p.wait_for_timeout(1500)
        L=c.request.get(B+'/api/swaps?op=otdloadouts',headers=H).json()['loadouts']; ck(T+'added, nothing replaced',len(L)==4 and L[0]['id']=='keepme' and L[1]['name']=='My test (2)',[x['name'] for x in L]); ck(T+'local list cleared',p.evaluate("localStorage.getItem('otd_guest_loads_v1')")is None)
        ck(T+'own passes shown',p.inner_text('#hdnote')=='12 passes' and p.input_value('#losel')=='acct',p.inner_text('#hdnote'))
        p.click('[data-tab=l]'); p.wait_for_timeout(1200); ck(T+'loadouts list','Your account' in p.inner_text('#lo-list') and p.locator('.lcw').count()==4); p.screenshot(path=OUT+'/ml_{w}.png')
        p.click('[data-tab=p]'); p.wait_for_selector('#pb-cmp'); p.click('#pb-cmp'); p.wait_for_selector('#pb-with'); p.select_option('#pb-with','acct'); p.wait_for_function("/Your account/.test(document.querySelector('#pb-ct')?.textContent||'')"); ck(T+'compare with account',True)
        p.goto('about:blank'); p.goto(B+'/board#otd'); p.wait_for_timeout(3000); ck(T+'board OTD',shown()); p.goto('about:blank'); p.goto(B+'/board#gamedata'); p.wait_for_timeout(5000); ck(T+'game data as before',p.evaluate("document.querySelector('#page-cbb .panel-hd h2')?.textContent")=='Game data')
        # dead session: page keeps working as a visitor
        p.evaluate("localStorage.setItem('ratebrd_token_v1','dead')"); p.goto(B+'/otd?tab=p'); p.wait_for_timeout(5500); ck(T+'ended session stays on /otd',p.url.endswith('/otd?tab=p') and p.evaluate('GUEST') and p.locator('#pb-copy').count()==1,p.url)
        ck(T+'no page errors',not errs,errs[:3]); c.close()
    # no script: the words and tables are there
    c=b.new_context(java_script_enabled=False,viewport={'width':390,'height':850}); p=c.new_page(); p.goto(B+'/otd'); t=p.inner_text('body'); ck('no-JS content','What OTD is' in t and 'Best combined loadout found' in t and p.locator('.pt tr').count()>=33,p.locator('.pt tr').count()); p.screenshot(path=OUT+'/nojs.png',full_page=True)
    b.close()
print(ok,'passed',len(fails),'failed',fails)
