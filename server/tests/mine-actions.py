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
OPS=['data&f=core','data&f=cards','data&f=daily','status','audit','peek','file&n=backup.json.gz','data&who=dennis','status&key=dennis&user=dennis']; POST=['sync','pause','retry','share','rebuild','backup','rules','say','fix','restore','checkfile']
for who,k in (('guest',''),('member',M),('look-only',V),('made-up token','a'*64)):
    for o in OPS: s,h,b=req('/api/mine?op='+o,k); t(f'{who} {o}',s==403 and len(b)<120,s)
    for o in POST: s,h,b=req('/api/mine?op='+o,k,'POST',b'{}'); t(f'{who} POST {o}',s==403,s)
s,h,b=req('/api/mine?op=data&f=core',O); H={k.lower():v for k,v in h.items()}; t('owner gets data',s==200 and gzip.decompress(b)[:1]==b'{'); t('never cached','no-store' in H['cache-control'] and 'private' in H['cache-control']); t('not indexed','noindex' in H['x-robots-tag'])
for o,x in (('sync',{}),('pause',{'on':1}),('pause',{'on':0}),('retry',{})):
    s,h,b=req('/api/mine?op='+o,O,'POST',json.dumps(x).encode()); t(f'collecting off: {o} {x}',s==409 and b'turned off' in b,(s,b[:80]))
s,h,b=req('/api/mine?op=status',O); S0=json.loads(b); t('status says collecting is off',S0.get('off')==1 and not S0['state'].get('now') and not S0['state'].get('pause'),S0['state'])
t('other site cannot post',req('/api/mine?op=rules',O,'POST',b'{}',{'origin':'https://evil.example'})[0]==403)
for bad_b in ({'tx':"L1' OR 1=1",'type':'pack'},{'tx':'L5','type':'nonsense'},{'tx':'L5','grp':'<b>'}): t('bad fix refused',req('/api/mine?op=fix',O,'POST',json.dumps(bad_b).encode())[0]==400)
t('bad file refused',req('/api/mine?op=restore',O,'POST',b'hello')[0]==400); t('path tricks refused',req('/api/mine?op=file&n=../mine.db',O)[0]==404)
for p in ('/mine/core.json.gz','/lib/mine/core.js','/data/mine.db','/mine.db'): t('no file at '+p,b'virtualcurrency' not in req(p)[2] and req(p)[0]==404,req(p)[0])
s,h,b=req('/my-analytics'); t('no ads',b'adsbygoogle' not in b and b'googlesyndication' not in b); t('page noindex','noindex' in {k.lower():v for k,v in h.items()}.get('x-robots-tag','')); t('page holds no data',len(b)<4500 and b'balance' not in b)
def data(): return json.loads(gzip.decompress(req('/api/mine?op=data&f=core',O)[2]))
def built(): return json.loads(req('/api/mine?op=status',O)[2])['built']['at']
def waitbuilt(v0):
    for _ in range(40):
        if built()>v0: return True
        time.sleep(1)
    return False
def num(x): return int(x.split('\n')[0].replace(',','').replace('+','').replace('\u2212','-'))
def tile(g,n): return g.locator(f'#view .tle:has(.tll:text-is("{n}")) b').first.inner_text()
def view(g,h,sel=None):
    g.evaluate("h=>{location.hash=h}",'#'+h); g.wait_for_selector(f'#view[data-p="{h.split("/")[0]}"]')
    g.wait_for_function("!document.querySelector('#view>.wait')")
    if sel: g.wait_for_selector(sel)
def opened(g,title):
    f=g.locator(f'details.fold:has(>summary b:text-is("{title}"))')
    if f.get_attribute('open') is None: f.locator('>summary').click()
    g.wait_for_timeout(200); return f
def settle(g): g.wait_for_timeout(350)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def open_(k,w=1440,**x):
        c=br.new_context(viewport={'width':w,'height':900},accept_downloads=True,**x)
        if k: c.add_init_script(f"if(!localStorage.getItem('ratebrd_token_v1'))localStorage.setItem('ratebrd_token_v1','{k}')")
        g=c.new_page(); g.er=[]; g.on('pageerror',lambda e:g.er.append(str(e)[:200])); g.on('console',lambda m:g.er.append(m.text[:200]) if m.type=='error' and 'Failed to load' not in m.text else None); g.goto(B+'/my-analytics'); return g
    for n,k in (('guest',''),('member',M),('look-only',V)): g=open_(k); g.wait_for_selector('.gate'); x=g.inner_text('body'); t(n+' sees only the closed page','private' in x and 'Overview' not in x and not g.locator('#view .tle, #tabs a').count(),x[:100])
    g=open_(O); g.wait_for_selector('.hero'); net=tile(g,'Net cash flow')
    g.click('#fb [data-p=d30]'); g.wait_for_timeout(200); t('30 days changes figures',tile(g,'Net cash flow')!=net); t('comparison shown',g.locator('.dl').count()>3,g.locator('.dl').count()); g.click('#fb [data-p=all]'); g.wait_for_timeout(200); t('back to all',tile(g,'Net cash flow')==net)
    g.click('#view .tle >> nth=0'); t('figure explains itself','Actual' in g.inner_text('dialog.sh')); g.keyboard.press('Escape'); g.wait_for_timeout(150); t('escape closes',g.locator('dialog').count()==0)
    C=data(); life=sum(x['earned'] or 0 for x in C['passes']); view(g,'earnings','#view .tle'); v=tile(g,'Pass earnings'); t('lifetime earnings are the numbers on the passes',v==f'{round(life):,}',(v,life)); g.click('.fig:has(h2:text-is("Over time")) [aria-label="Show as a table"]'); t('earnings table view',g.locator('.fig:has(h2:text-is("Over time")) .tbl tbody tr').count()>3)
    x=max(C['passes'],key=lambda q:q['earned'] or 0); view(g,'players/'+x['k'],'.plh'); v=tile(g,'Earned'); t('one pass shows its own number',v==f"{round(x['earned']):,}",(v,x['earned'])); g.click('.fig.hero [aria-label="Show as a table"]'); t('player chart table view',g.locator('.fig.hero .tbl tbody tr').count()>0); view(g,'overview','.hero')
    # chart hover, zoom, legend, table, full screen
    h=g.locator('.fig.hero .pl svg'); h.scroll_into_view_if_needed(); settle(g); c=h.bounding_box(); g.mouse.move(c['x']+300,c['y']+100); t('tooltip',g.is_visible('#tip') and 'Spent' in g.inner_text('#tip')); g.mouse.down(); g.mouse.move(c['x']+600,c['y']+100,steps=6); g.mouse.up(); t('drag zooms',g.is_visible('.fig.hero .zo')); g.click('.fig.hero .zo'); t('zoom out',not g.is_visible('.fig.hero .zo'))
    n=g.locator('.fig.hero .pl path[stroke]').count(); g.click('.fig.hero .lg button >> nth=0'); t('series hides',g.locator('.fig.hero .pl path[stroke]').count()<n and g.get_attribute('.fig.hero .lg button >> nth=0','aria-pressed')=='false',n); g.click('.fig.hero .lg button >> nth=0')
    g.click('.fig.hero [aria-label="Show as a table"]'); t('table view',g.locator('.fig.hero .tbl tbody tr').count()>3); g.click('.fig.hero [aria-label="Show as a table"]'); t('chart again',g.is_visible('.fig.hero .pl svg'))
    view(g,'portfolio'); g.wait_for_selector('[aria-label="Full screen"]'); n=g.locator('.fb .pl svg').count(); g.click('[aria-label="Full screen"] >> nth=0'); t('full screen',g.is_visible('dialog.full .pl svg')); g.keyboard.press('Escape'); g.wait_for_timeout(200); t('chart comes back',g.locator('dialog').count()==0 and g.locator('.fb .pl svg').count()==n,n); opened(g,"What if I'd done it differently?"); t('what if',g.locator('.wif li, .fob .nil').count()>0)
    # filters
    view(g,'overview','.hero'); g.keyboard.press('f'); g.click('.flt [data-k=sp] button >> nth=1'); g.click('dialog .pri'); g.wait_for_timeout(200); t('sport chip',g.locator('.cps [data-c]').count()==1); g.reload(); g.wait_for_selector('.cps [data-c]'); t('filter remembered',g.locator('.cps [data-c]').count()==1); g.click('.cps [data-c]'); t('chip removes',g.locator('.cps [data-c]').count()==0)
    g.click('#fb [data-more]'); g.fill('#da','2026-06-01'); g.fill('#db','2026-06-30'); g.click('#dg'); t('custom range','Jun 1, 2026 – Jun 30, 2026' in g.inner_text('.rng')); g.click('#fb [data-more]'); g.click('[data-z=UTC]'); g.wait_for_timeout(150); g.click('#fb [data-p=all]')
    # players: search, sort, compare
    view(g,'players','#view [data-r]'); who=g.locator('.plist [data-r] .pn b').first.inner_text(); g.fill('.inp',who.lower()); g.wait_for_timeout(150); l=g.locator('[data-r] .pn b').all_inner_texts(); t('player search',l and all(who in x for x in l),l[:5]); g.fill('.inp',''); g.click('[data-s=e]'); v=[num(x) for x in g.locator('.plist [data-r] td:nth-child(5)').all_inner_texts()[:20]]; t('sorts',len(v)>5 and v==sorted(v,reverse=True),v); g.check('[data-k] >> nth=0'); g.check('[data-k] >> nth=1'); g.click('text=Compare 2'); t('compare',g.locator('.cmp2 thead th').count()==2); g.keyboard.press('Escape')
    g.wait_for_timeout(150); g.keyboard.press('/'); g.keyboard.type(who.lower()); g.wait_for_timeout(100); g.keyboard.press('Enter'); g.wait_for_selector('.plh'); t('find opens a player',g.inner_text('.plh h1')==who,(who,g.inner_text('.plh h1')))
    # transactions: search, detail, note, bookmark, kind change, export, print
    view(g,'transactions','.txr'); n0=g.locator('.txr').count(); t('only visible rows drawn',n0<60,n0); g.evaluate("document.querySelector('.txv').scrollTop=300000"); g.wait_for_timeout(200); t('scrolls deep',g.locator('.txr').count()>5 and g.evaluate("document.querySelector('.txv').scrollTop")>10000)
    g.fill('.inp','Listing fee'); g.wait_for_timeout(400); g.click('.txr >> nth=0'); g.wait_for_selector('.txs .own'); t('record explained','rax' in g.inner_text('.txq')); rid=g.inner_text('.dl2 code'); g.fill('.own textarea','check <b>this</b>'); g.locator('.own textarea').blur(); g.wait_for_selector('#toast.on'); g.check('.own input'); g.wait_for_timeout(400); v0=built(); g.select_option('.own select','other_out'); t('rebuilt after change',waitbuilt(v0))
    C=data(); i=C['tx']['id'].index(rid); t('kind changed',list(C['types'])[C['tx']['ty'][i]]=='other_out' and C['tx']['ov'][i]==1); t('note kept',C['notes'].get(rid)==['check <b>this</b>',1],C['notes']); t('still adds up',abs(C['recon']['diff'])<.01); g.wait_for_timeout(5000)
    a=json.loads(req('/api/mine?op=audit',O)[2])['list']; t('changes logged',{'type changed','note','bookmark'}<={x['what'] for x in a})
    view(g,'data','.lv'); f=opened(g,"What you've changed"); f.locator('[data-r]').first.wait_for(); t('changes shown on Your data','Bookmark' in f.inner_text() and 'Note' in f.inner_text())
    v0=built(); req('/api/mine?op=fix',O,'POST',json.dumps({'tx':rid,'type':None,'note':None,'mark':0}).encode()); waitbuilt(v0)
    g.reload(); g.wait_for_selector('.lv'); view(g,'transactions','.txr'); g.fill('.inp',who); g.wait_for_timeout(400); n=num(g.inner_text('#view .lead b >> nth=0').split()[0]); g.click('.txtools button:text-is("Export")')
    with g.expect_download() as d: g.click('dialog button:text-is("CSV")')
    L=open(d.value.path(),encoding='utf-8-sig').read().split('\n'); t('CSV has just the filtered rows',n>0 and len(L)-1==n,(len(L),n))
    g.click('.txtools button:text-is("Export")')
    with g.expect_download() as d: g.click('dialog button:text-is("JSON")')
    j=json.load(open(d.value.path())); t('JSON has just the filtered rows',len(j['records'])==n,(len(j['records']),n))
    g.evaluate("window.print=()=>{window.printed=document.querySelectorAll('#print tbody tr').length}"); g.click('.txtools button:text-is("Export")'); g.click('dialog button:text-is("Print")'); t('print',g.evaluate('window.printed')==min(n,2000) and not g.locator('#print').count(),(g.evaluate('window.printed'),n))
    # swaps: detail, take apart, put back, matching window
    view(g,'swaps','#view .tle'); s0=num(tile(g,'Swaps completed')); g.locator('.fig:has(h2:text-is("Every swap")) [data-r]').first.click(); x=g.inner_text('dialog'); t('both sides shown',all(w in x.lower() for w in ('you gave','you got','cost you')),x[:200]); g.click('dialog button:text-is("Not a swap")')
    for _ in range(30):
        g.wait_for_timeout(1000)
        if num(tile(g,'Swaps completed'))==s0-1: break
    t('taken apart',num(tile(g,'Swaps completed'))==s0-1,(s0,tile(g,'Swaps completed'))); C=data(); t('adds up after',abs(C['recon']['diff'])<.01); k=[x['k'] for x in json.loads(req('/api/mine?op=audit',O)[2])['list'] if x['what']=='match'][0]
    v0=built(); req('/api/mine?op=say',O,'POST',json.dumps({'k':k,'v':None}).encode()); waitbuilt(v0); g.reload(); g.wait_for_selector('#view .tle'); t('put back',num(tile(g,'Swaps completed'))==s0,(s0,tile(g,'Swaps completed')))
    g.click('button:text-is("How it works")'); t('matching limits listed',g.locator('dialog .wnd tbody tr').count()>3); g.click('dialog [data-m="5"]'); g.click('dialog button:text-is("Use this limit")'); g.wait_for_selector('#toast:has-text("Matched at 5 minutes")',timeout=60000); t('window changes',data()['rules']['window']==5)
    r=json.loads(req('/api/mine?op=rules',O,'POST',b'{"window":10}')[2]); t('window back',r.get('tx',0)>0 and data()['rules']['window']==10,r)
    # your data: nothing to start collecting with, backup and restore
    view(g,'data','.lv .dst'); opened(g,'How it was collected'); g.wait_for_selector('text=Collecting from Real is turned off'); x=g.locator('#view button').all_inner_texts(); t('no sync, pause, resume or retry buttons',not [b for b in x if b.strip() in ('Sync now','Pause','Resume','Retry failed')],x)
    opened(g,'Backups and recalculating'); g.click('button:text-is("Make a copy now")'); g.wait_for_selector('#toast:has-text("Backup ready")',timeout=60000)
    with g.expect_download() as d: g.click('[aria-label^="Download the copy"] >> nth=0')
    fp=d.value.path(); t('copy downloads',open(fp,'rb').read(2)==b'\x1f\x8b')
    g.set_input_files('input[type=file]',fp); g.wait_for_selector('dialog :text("Restore this backup?")'); v0=built(); g.click('dialog button:text-is("Restore")'); g.wait_for_selector('#toast:has-text("Restored")',timeout=60000); t('restore from a file',True); waitbuilt(v0)
    r=json.loads(req('/api/mine?op=backup',O,'POST',b'{}')[2]); t('backup',r.get('ok')==1,r); f=req('/api/mine?op=file&n=backup.json.gz',O)[2]; r=json.loads(req('/api/mine?op=restore',O,'POST',f)[2]); t('restore adds nothing twice',r.get('ok')==1 and sum(v for q,v in r['added'].items() if q!='audit')==0,r)
    t('no script errors',not g.er,g.er)
    # phone: bottom sheet and one tap filters
    g=open_(O,390,has_touch=True,is_mobile=True); g.wait_for_selector('.hero')
    def bottom(n):
        g.wait_for_timeout(350); b=g.locator('dialog.sh').bounding_box(); t(n+' rises from the bottom',b['y']>60 and abs(b['y']+b['height']-900)<3,b)
    g.tap('[data-f]'); bottom('filters'); g.tap('dialog .pri')
    g.tap('#view .tle >> nth=0'); bottom('a figure'); g.tap('dialog [data-x]')
    # bottom tabs and More open every section
    NAMES=['overview','portfolio','players','sports','packs','market','swaps','160s','earnings','records','transactions','insights','data']
    def there(k):
        g.wait_for_selector(f'#view[data-p="{k}"]'); g.wait_for_function("!document.querySelector('#view>.wait')")
        return g.locator('#view h1').count()>0 and "didn't load" not in g.inner_text('#view')
    for k in NAMES:
        g.tap('#tabs button'); g.wait_for_selector('dialog .alls'); 
        if k=='overview': bottom('More'); t('More lists every section',g.locator('dialog .alls a[href^="#"]').count()==len(NAMES))
        g.tap(f'dialog .alls a[href="#{k}"]'); t('More opens '+k,there(k) and g.locator('dialog').count()==0)
    seen=set()
    for n,k in (('Overview','overview'),('Collection','players'),('Packs','packs'),('Trading','market')):
        g.tap(f'#tabs a:has-text("{n}")'); t(f'tab {n}',there(k) and g.get_attribute(f'#tabs a[href="#{k}"]','aria-current')=='true'); seen.add(k)
        for s in [a.get_attribute('href')[1:] for a in g.locator('.sib a').all()]:
            g.tap(f'.sib a[href="#{s}"]'); t(f'{n} then {s}',there(s)); seen.add(s)
    t('tabs reach every section but Your data',seen==set(NAMES)-{'data'},seen)
    # Back returns to the same spot
    def back(n,leave,back_=None):
        g.evaluate('scrollTo(0,500)'); g.wait_for_timeout(300); y=g.evaluate('scrollY'); at=g.evaluate('location.hash'); leave(); g.wait_for_function('a=>location.hash!==a',arg=at); settle(g); (back_ or g.go_back)(); g.wait_for_function('a=>location.hash===a',arg=at); settle(g); z=g.evaluate('scrollY'); t(n,y>100 and abs(z-y)<3,(y,z))
    def card():
        i=g.evaluate("[...document.querySelectorAll('.plist .cd .cdt')].findIndex(e=>{const r=e.getBoundingClientRect();return r.top>150&&r.bottom<700})"); g.locator('.plist .cd .cdt').nth(i).tap()
    view(g,'players','.plist .cd'); back('Back from a player to the same spot',card)
    back('All players link to the same spot',card,lambda:g.locator('a.pbk >> nth=0').click())
    view(g,'overview','.hero'); back('Back from a tab to the same spot',lambda:g.tap('#tabs a:has-text("Packs")'))
    # phone: sort and figures, export from More
    view(g,'players','.plist .cd'); t('Return left off to start',not g.locator('.plist .cd2 small:text-is("Return")').count()); g.tap('.plist .tbt button'); bottom('sort and figures'); g.check('dialog input[value=x]'); g.keyboard.press('Escape'); t('phone columns',g.locator('.plist .cd2 small:text-is("Return")').first.is_visible())
    view(g,'transactions','.txr'); g.tap('.txtools .txmore'); bottom('records More'); g.tap('dialog button:has-text("Export or print")'); t('phone export',g.locator('dialog button:text-is("CSV")').is_visible()); g.keyboard.press('Escape')
    t('no phone errors',not g.er,g.er); br.close()
print(ok,'passed',bad,'failed'); raise SystemExit(1 if bad else 0)
