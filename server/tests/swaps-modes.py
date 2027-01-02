"""Swaps: Just buy 160s never leaves selling on, and each kind of hours is kept. The page with a mocked API, no site needed.
python3 server/tests/swaps-modes.py   """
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
    elif 'op=saveslots' in u: st['slots']=r.request.post_data; j=dict(ok=True)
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
    st.update(wants=['nfl:2025:100']); c,p=page(375); J=lambda q:p.evaluate(q)
    ck('starts on swaps, selling off',J("!prof.only160&&!prof.buyOnly&&!prof.s160"))
    hf=lambda k:(J(f"document.querySelector('[data-hf=\"{k}\"]').click()"),p.wait_for_timeout(80))
    hf('160'); ck('just sell: selling on',J("prof.s160===true")); hf('buy'); ck('then just buy: selling off, buying on',J("!prof.s160&&prof.b160&&!document.querySelector('#s160').checked")); ck('no warning',J("document.querySelector('#bothnote').hidden"))
    J("(()=>{const e=document.querySelector('#s160');e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))})()"); ck('both on is said at the top',not J("document.querySelector('#bothnote').hidden"))
    p.locator('#herefor').scroll_into_view_if_needed(); os.environ.get('SHOTS') and p.screenshot(path=os.environ['SHOTS']+'/both.png'); ck('fits',J('document.documentElement.scrollWidth-innerWidth')<=0)
    p.click('#selloff'); ck('one tap turns selling off',J("!prof.s160&&document.querySelector('#bothnote').hidden"))
    hf('swaps'); ck('back to swaps: selling still off',J("!prof.s160")); J("prof.s160=true,draw160()"); hf('160'); hf('swaps'); ck('someone who swaps and sells keeps selling',J("prof.s160===true"))
    md=lambda k:(J(f"document.querySelector('#hmode [data-m={k}]').click()"),p.wait_for_timeout(80))
    J("prof.slots=[18,19];prof.sched=null;drawHours()"); md('weekly'); J("prof.sched.week={0:[9],1:[10],2:[],3:[],4:[],5:[],6:[]};hDay=1;drawHours()"); md('date'); J("prof.slots=[3]"); J("setHours([15]);drawHours();saveHours()"); p.wait_for_timeout(250)
    b2=json.loads(st['slots']); ck('one day is sent with the weekday and every-day hours',b2['sched']['mode']=='date' and b2['sched']['week']['1']==[10] and b2['sched']['every']==[18,19] and b2['sched']['hours']==[15],b2)
    md('weekly'); ck('weekday hours still there',J("JSON.stringify(curHours())")=='[10]'); md('daily'); ck('every-day hours still there',J("JSON.stringify(prof.slots)")=='[18,19]'); c.close()
    ck('no page errors',not errs,errs); b.close()
print(f'{ok} passed, {len(bad)} failed'); raise SystemExit(1 if bad else 0)
