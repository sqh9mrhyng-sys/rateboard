"""Swaps, Players you want: finding a pass by name, and saying why when it isn't there. The page with a mocked API, no site needed.
python3 server/tests/swaps-find.py   (SHOTS=folder keeps screenshots)"""
import json,os,time
from playwright.sync_api import sync_playwright
R=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..')); ok=0; bad=[]
def ck(n,c,x=''):
    global ok
    if c: ok+=1
    else: bad.append(n); print('FAIL',n,x)
P=lambda sp,se,i,n,kind='player',**k: dict(key=f"{sp}:{se}:{'t' if kind=='team' else ''}{i}",sport=sp,season=se,id=i,name=n,kind=kind,rating=50,**k)
base=[P('nhl',2026,1,'Tim Stützle'),P('nhl',2026,2,"Ryan O'Reilly"),P('nhl',2026,3,'New York Rangers','team'),P('nba',2027,4,'Jalen Brunson'),P('nhl',2025,5,'Joel Hofer')]+[P('nfl',2025,100+i,f'Filler {i}') for i in range(12)]
igor=P('nhl',2026,8478048,'Igor Shesterkin'); st={'passes':base,'scan':'new','wants':[]}
def api(r):
    u=r.request.url
    if 'op=me&' in u or u.endswith('op=me'): j=dict(swapsAccess=True,key='tess',tokenFound=True,connected=True,wantNames={},real='tess',profile=dict(rsUser='tess',hashId='x',wants=st['wants'],keep=[],touch=[],slots=[],sched=None,passes=st['passes'],lowPlays=[],scannedAt=1798000000000,active=True,caps={}))
    elif 'op=scan&' in u:
        if st['scan']=='new': st['passes']=base+[igor]; j=dict(done=True,passes=st['passes'],errors=[],scannedAt=int(time.time()*1000))
        else: j=dict(done=True,cached=True,passes=base,errors=[],scannedAt=1798000000000,note='A fresh scan is allowed once every hour - next in 41 min.')
    elif 'op=savewants' in u: j=dict(ok=True,wants=json.loads(r.request.post_data)['wants'],calledOff=0)
    else: j={}
    r.fulfill(status=200,content_type='application/json',body=json.dumps(j))
def route(r):
    u=r.request.url
    if not u.startswith('http://swaps.test/'): return r.abort()
    if '/api/' in u: return api(r)
    p=u[len('http://swaps.test/'):].split('?')[0] or 'swaps.html'; f=os.path.join(R,p if os.path.isfile(os.path.join(R,p)) else p+'.html')
    r.fulfill(path=f) if os.path.isfile(f) else r.fulfill(status=404,body='')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); errs=[]
    def page(w):
        c=b.new_context(viewport={'width':w,'height':820},service_workers='block'); c.route('**/*',route); c.add_init_script("localStorage.setItem('ratebrd_token_v1','t')")
        p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)[:200])); p.goto('http://swaps.test/swaps'); p.wait_for_function('prof.passes.length>0',timeout=15000); p.wait_for_timeout(700)
        p.evaluate("()=>{const h=document.querySelector('#swho h2 button'); if(!document.querySelector('#wq').offsetParent) h.click(); document.querySelector('#tour')?.remove()}"); p.wait_for_timeout(300); return c,p
    for w in (375,1280):
        st.update(passes=base,scan='new',wants=[]); c,p=page(w); t=lambda q:(p.fill('#wq',q),p.wait_for_timeout(60),p.inner_text('#wres'))[2]
        ck('accent not needed','Tim Stützle' in t('stutzle')); ck('curly apostrophe',"Ryan O'Reilly" in t('o’reilly'))
        ck('team pass explained',"team passes can't be swapped" in t('rangers'),t('rangers')); ck('off season explained',"can't be swapped yet" in t('brunson'),t('brunson'))
        x=t('igor shesterkin'); ck('says it goes by the last scan','No pass by that name in your last scan (' in x and 'Scan my passes' in x,x)
        if os.environ.get('SHOTS'): p.locator('#swho').scroll_into_view_if_needed(); p.screenshot(path=f"{os.environ['SHOTS']}/find-{w}.png")
        ck('no sideways scroll',p.evaluate('document.documentElement.scrollWidth-innerWidth')<=0)
        p.click('#wrescan'); p.wait_for_function("document.querySelector('#wres [data-k=\"nhl:2026:8478048\"]')",timeout=8000); ck('after the scan he is there',True)
        p.click('#wres [data-k="nhl:2026:8478048"]'); ck('and can be picked','Igor Shesterkin' in p.inner_text('#wants')); c.close()
    st.update(passes=base,scan='cached'); c,p=page(375); p.fill('#wq','igor'); p.click('#wrescan'); p.wait_for_function("/Still no pass/.test(document.querySelector('#wres').textContent)",timeout=8000)
    x=p.inner_text('#wres'); ck('scan not allowed yet: says when','next in 41 min' in x,x); c.close()
    st.update(passes=base+[igor],wants=[f'nfl:2025:{100+i}' for i in range(10)]); c,p=page(375); p.fill('#wq','igor'); p.click('#wres [data-k]'); ck('10 already picked: said right there','already have 10' in p.inner_text('#wres')); c.close()
    ck('no page errors',not errs,errs); b.close()
print(f'{ok} passed, {len(bad)} failed'); raise SystemExit(1 if bad else 0)
