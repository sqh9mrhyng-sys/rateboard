"""My Analytics: who gets in, and what every control does. Made-up data, local server only."""
import os, json, time, urllib.request, urllib.error, gzip
from playwright.sync_api import sync_playwright
B=os.environ.get('BASE','http://127.0.0.1:8941'); ok=bad=0
def t(n,c,x=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',n,x)
def tok(k):
    r=urllib.request.Request(B+'/api/kv',json.dumps({'op':'auth','key':k,'name':k,'hash':'s:'+k}).encode(),{'content-type':'application/json'}); return json.load(urllib.request.urlopen(r))['token']
def req(p,tk='',m='GET',b=None,h={}):
    r=urllib.request.Request(B+p,b,{**({'x-rb-token':tk} if tk else {}),'content-type':'application/json',**h},method=m)
    try: x=urllib.request.urlopen(r); return x.status,dict(x.headers),x.read()
    except urllib.error.HTTPError as e: return e.code,dict(e.headers),e.read()
O,M=tok('dennis'),tok('tess'); V='feedface0b5e'+O[12:]
OPS=['data&f=core','data&f=cards','data&f=daily','status','audit','peek','file&n=backup.json.gz','data&who=dennis','status&key=dennis&user=dennis']; POST=['sync','pause','retry','rebuild','backup','rules','say','fix','restore','checkfile']
for who,k in (('guest',''),('member',M),('look-only',V),('made-up token','a'*64)):
    for o in OPS: s,h,b=req('/api/mine?op='+o,k); t(f'{who} {o}',s==403 and len(b)<120,s)
    for o in POST: s,h,b=req('/api/mine?op='+o,k,'POST',b'{}'); t(f'{who} POST {o}',s==403,s)
s,h,b=req('/api/mine?op=data&f=core',O); H={k.lower():v for k,v in h.items()}; t('owner gets data',s==200 and gzip.decompress(b)[:1]==b'{'); t('never cached','no-store' in H['cache-control'] and 'private' in H['cache-control']); t('not indexed','noindex' in H['x-robots-tag'])
t('other site cannot post',req('/api/mine?op=sync',O,'POST',b'{}',{'origin':'https://evil.example'})[0]==403)
for bad_b in ({'tx':"L1' OR 1=1",'type':'pack'},{'tx':'L5','type':'nonsense'},{'tx':'L5','grp':'<b>'}): t('bad fix refused',req('/api/mine?op=fix',O,'POST',json.dumps(bad_b).encode())[0]==400)
t('bad file refused',req('/api/mine?op=restore',O,'POST',b'hello')[0]==400); t('path tricks refused',req('/api/mine?op=file&n=../mine.db',O)[0]==404)
for p in ('/mine/core.json.gz','/lib/mine/core.js','/data/mine.db','/mine.db'): t('no file at '+p,b'virtualcurrency' not in req(p)[2] and req(p)[0]==404,req(p)[0])
s,h,b=req('/my-analytics'); t('no ads',b'adsbygoogle' not in b and b'googlesyndication' not in b); t('page noindex','noindex' in {k.lower():v for k,v in h.items()}.get('x-robots-tag','')); t('page holds no data',len(b)<4500 and b'balance' not in b)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def open_(k,w=1440,**x):
        c=br.new_context(viewport={'width':w,'height':900},accept_downloads=True,**x); 
        if k: c.add_init_script(f"if(!localStorage.getItem('ratebrd_token_v1'))localStorage.setItem('ratebrd_token_v1','{k}')")
        g=c.new_page(); g.er=[]; g.on('pageerror',lambda e:g.er.append(str(e)[:200])); g.on('console',lambda m:g.er.append(m.text[:200]) if m.type=='error' and 'Failed to load' not in m.text else None); g.goto(B+'/my-analytics'); return g
    for n,k in (('guest',''),('member',M)): g=open_(k); g.wait_for_selector('.gate'); x=g.inner_text('body'); t(n+' sees only the closed page','private' in x and 'Overview' not in x,x[:100])
    g=open_(O); g.wait_for_selector('.hero'); net=g.inner_text('.hn1 b')
    g.click('[data-p=d30]'); g.wait_for_timeout(200); t('30 days changes figures',g.inner_text('.hn1 b')!=net); t('comparison shown',g.locator('.dl').count()>3); g.click('[data-p=all]'); t('back to all',g.inner_text('.hn1 b')==net)
    g.click('.hn1'); t('figure explains itself','Actual' in g.inner_text('dialog.sh')); g.keyboard.press('Escape'); g.wait_for_timeout(150); t('escape closes',g.locator('dialog').count()==0)
    C=json.loads(gzip.decompress(req('/api/mine?op=data&f=core',O)[2])); life=sum(x['earned'] or 0 for x in C['passes']); g.goto(B+'/my-analytics#earnings'); g.wait_for_selector('.fx'); t('lifetime earnings are the numbers on the passes',g.inner_text('.fx dd >> nth=0').split('\n')[0]==f'{round(life):,}',(g.inner_text('.fx dd >> nth=0'),life)); x=max(C['passes'],key=lambda q:q['earned'] or 0); g.goto(B+'/my-analytics#players/'+x['k']); g.wait_for_selector('.pf'); t('one pass shows its own number',f"{round(x['earned']):,}" in g.inner_text('.stack')); g.goto(B+'/my-analytics#overview'); g.wait_for_selector('.hero')
    # chart hover, zoom, legend, table, full screen
    c=g.locator('.hc svg').bounding_box(); g.mouse.move(c['x']+300,c['y']+100); t('tooltip',g.is_visible('#tip') and 'Spent' in g.inner_text('#tip')); g.mouse.down(); g.mouse.move(c['x']+600,c['y']+100,steps=6); g.mouse.up(); t('drag zooms',g.is_visible('.zo')); g.click('.zo'); g.click('.lg button >> nth=0'); t('series hides',g.locator('.hc path[stroke]').count()==1)
    g.click('.fig [aria-label="Show as a table"] >> nth=0'); t('table view',g.locator('.tbl tbody tr').count()>3)
    g.goto(B+'/my-analytics#portfolio'); g.wait_for_selector('.wif'); g.click('[aria-label="Full screen"] >> nth=0'); t('full screen',g.is_visible('dialog.full svg.xx, dialog.full .pl svg')); g.keyboard.press('Escape'); g.wait_for_timeout(200); t('chart comes back',g.locator('.fb .pl svg').count()>=2)
    # filters
    g.keyboard.press('f'); g.click('.flt [data-k=sp] button >> nth=1'); g.click('dialog .pri'); g.wait_for_timeout(200); t('sport chip',g.locator('.cps [data-c]').count()==1); g.reload(); g.wait_for_selector('.cps [data-c]'); t('filter remembered',True); g.click('.cps [data-c]'); t('chip removes',g.locator('.cps [data-c]').count()==0)
    g.click('[data-more]'); g.fill('#da','2026-06-01'); g.fill('#db','2026-06-30'); g.click('#dg'); t('custom range','Jun 1, 2026 – Jun 30, 2026' in g.inner_text('.rng')); g.click('[data-more]'); g.click('[data-z=UTC]'); g.wait_for_timeout(150); g.click('[data-p=all]')
    # players: search, sort, compare
    g.goto(B+'/my-analytics#players'); g.wait_for_selector('[data-r]'); g.fill('.inp','castro'); g.wait_for_timeout(150); t('player search',all('Castro' in x for x in g.locator('[data-r] .pn b').all_inner_texts())); g.fill('.inp',''); g.click('[data-s=e]'); v=[int(x.replace(',','')) for x in g.locator('[data-r] td:nth-child(5)').all_inner_texts()[:20]]; t('sorts',v==sorted(v,reverse=True),v); g.check('[data-k] >> nth=0'); g.check('[data-k] >> nth=1'); g.click('text=Compare 2'); t('compare',g.locator('.cmp thead th').count()==3); g.keyboard.press('Escape')
    g.keyboard.press('/'); g.keyboard.type('ned'); g.wait_for_timeout(100); g.keyboard.press('Enter'); g.wait_for_selector('.pf'); t('find opens a player','Ned' in g.inner_text('.pf h1'))
    # transactions: search, detail, note, bookmark, kind change, export
    g.goto(B+'/my-analytics#transactions'); g.wait_for_selector('.tr'); n0=g.locator('.tr').count(); t('only visible rows drawn',n0<60,n0); g.evaluate("document.querySelector('.vl').scrollTop=300000"); g.wait_for_timeout(150); t('scrolls deep',g.locator('.tr').count()>5)
    g.fill('.inp','Listing fee'); g.wait_for_timeout(400); g.click('.tr >> nth=0'); g.wait_for_selector('.own'); rid=g.inner_text('.dl2 code'); g.fill('.own textarea','check <b>this</b>'); g.locator('.own textarea').blur(); g.wait_for_selector('#toast.on'); g.check('.own input'); g.wait_for_timeout(400); v0=json.loads(req('/api/mine?op=status',O)[2])['built']['at']; g.select_option('.own select','other_out'); g.wait_for_timeout(1000)
    for _ in range(30):
        time.sleep(1); 
        if json.loads(req('/api/mine?op=status',O)[2])['built']['at']>v0: break
    C=json.loads(gzip.decompress(req('/api/mine?op=data&f=core',O)[2])); i=C['tx']['id'].index(rid); t('kind changed',list(C['types'])[C['tx']['ty'][i]]=='other_out' and C['tx']['ov'][i]==1); t('note kept',C['notes'][rid]==['check <b>this</b>',1],C['notes']); t('still adds up',abs(C['recon']['diff'])<.01); g.wait_for_timeout(5000)
    a=json.loads(req('/api/mine?op=audit',O)[2])['list']; t('changes logged',{'type changed','note','bookmark'}<={x['what'] for x in a}); req('/api/mine?op=fix',O,'POST',json.dumps({'tx':rid,'type':None,'note':None,'mark':0}).encode())
    g.goto(B+'/my-analytics#data'); g.goto(B+'/my-analytics#transactions'); g.wait_for_selector('.tr'); g.fill('.inp','castro'); g.wait_for_timeout(400); g.click('text=Export'); 
    with g.expect_download() as d: g.click('dialog >> text=CSV')
    L=open(d.value.path(),encoding='utf-8-sig').read().split('\n'); n=int(g.inner_text('.tsum b').replace(',','')); t('CSV has just the filtered rows',len(L)-1==n,(len(L),n))
    # swaps: detail, take apart, put back
    g.goto(B+'/my-analytics#swaps'); g.wait_for_selector('[data-r]'); s0=int(g.inner_text('.fx dd >> nth=0').replace(',','')); g.click('[data-r] >> nth=0'); t('both sides shown','You gave' in g.inner_text('dialog') and 'You got' in g.inner_text('dialog') and 'Cost carried' in g.inner_text('dialog')); g.click('text=Not a swap')
    for _ in range(25):
        g.wait_for_timeout(1000)
        if g.locator('.fx dd').count() and int(g.inner_text('.fx dd >> nth=0').split('\n')[0].replace(',',''))==s0-1: break
    t('taken apart',int(g.inner_text('.fx dd >> nth=0').replace(',',''))==s0-1); C=json.loads(gzip.decompress(req('/api/mine?op=data&f=core',O)[2])); t('adds up after',abs(C['recon']['diff'])<.01); k=[x['k'] for x in json.loads(req('/api/mine?op=audit',O)[2])['list'] if x['what']=='match'][0]; req('/api/mine?op=say',O,'POST',json.dumps({'k':k,'v':None}).encode())
    r=json.loads(req('/api/mine?op=rules',O,'POST',b'{"window":5}')[2]); t('window changes',r.get('tx',0)>0 or r.get('busy'),r); time.sleep(3); req('/api/mine?op=rules',O,'POST',b'{"window":10}')
    # backup and restore
    r=json.loads(req('/api/mine?op=backup',O,'POST',b'{}')[2]); t('backup',r.get('ok')==1,r); f=req('/api/mine?op=file&n=backup.json.gz',O)[2]; r=json.loads(req('/api/mine?op=restore',O,'POST',f)[2]); t('restore adds nothing twice',r.get('ok')==1 and sum(v for q,v in r['added'].items() if q!='audit')==0,r)
    g.goto(B+'/my-analytics#data'); g.wait_for_selector('.lvs'); g.click('text=Sync now'); g.wait_for_selector('#toast.on'); t('sync asked',json.loads(req('/api/mine?op=status',O)[2])['state'].get('now')==1); g.click('.btnr >> text=Pause'); g.wait_for_selector('text=Resume'); t('pause',True); g.click('text=Resume')
    t('no script errors',not g.er,g.er)
    # phone: bottom sheet and one tap filters
    g=open_(O,390,has_touch=True,is_mobile=True); g.wait_for_selector('.hero'); g.tap('[data-f]'); g.wait_for_timeout(200); b=g.locator('dialog.sh').bounding_box(); t('filters rise from the bottom',b['y']>60 and abs(b['y']+b['height']-900)<3,b); g.tap('dialog .pri'); g.goto(B+'/my-analytics#players'); g.wait_for_selector('.colb'); g.tap('.colb'); g.check('dialog input[value=x]'); g.keyboard.press('Escape'); t('phone columns',g.locator('th:has-text("ROI")').first.is_visible()); t('no phone errors',not g.er,g.er); br.close()
print(ok,'passed',bad,'failed'); raise SystemExit(1 if bad else 0)
