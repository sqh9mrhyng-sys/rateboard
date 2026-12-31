"""Member reports of Dec 2026 (2026-12-30): the bottom bar and the iPhone keyboard, Your buys by sport, players Boosts leaves
out, in-game polls at 0, page errors on Bulk and OTD, and which script errors are sent. Needs no server: the pages are read from
disk and every /api call is answered here. The keyboard and pinch zoom are played by a stand-in visualViewport.
  python3 server/tests/site-fixes.py            (ROOT=folder tests another copy, SHOTS=folder saves pictures)"""
import json,os,mimetypes,re,time
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); ROOT=os.environ.get('ROOT',HERE); B='http://site.test'; OUT=os.environ.get('SHOTS')
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
VV="""(()=>{const t=new EventTarget();Object.assign(t,{height:innerHeight,width:innerWidth,scale:1,offsetTop:0,offsetLeft:0,pageTop:0});Object.defineProperty(window,'visualViewport',{value:t,configurable:true});
window.vvSet=o=>{Object.assign(t,o);t.dispatchEvent(new Event('resize'))};window.__sy=[];addEventListener('scroll',()=>__sy.push(scrollY))})();"""
ok=0; bad=[]
def ck(n,c,x=''):
    global ok
    if c: ok+=1
    else: bad.append(n)
    print('PASS' if c else 'FAIL',n,'' if c else x)
def ctx(b,api,w=390,h=844,ios=False,who='tess',init='',ls=None):
    c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if w<700 else 1,is_mobile=w<700,has_touch=w<700,**({'user_agent':IOS} if ios else {})); calls=[]
    def rt(r):
        u=urlparse(r.request.url)
        if not r.request.url.startswith(B): return r.abort()
        p=u.path
        if p.startswith('/api/'):
            q={k:v[0] for k,v in parse_qs(u.query).items()}; calls.append((r.request.method,p,q,r.request.post_data)); a=api(p,q,r.request)
            if a is None: a={'session':'ok','user':who,'signedIn':True} if 'market' in q else {}
            return r.fulfill(status=200,content_type='application/json',body=json.dumps(a))
        f=ROOT+(p if p!='/' else '/index.html'); f=f if os.path.isfile(f) else f+'.html'
        return r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'text/html') if os.path.isfile(f) else r.fulfill(status=404,body='')
    c.route('**/*',rt); s=dict(ls or {})
    if who: s.update({'ratebrd_token_v1':'t','ratebrd_device_v1':json.dumps({'key':who,'name':who,'ts':1797000000000})})
    c.add_init_script("try{if(!sessionStorage.x0){sessionStorage.x0=1;const s="+json.dumps(s)+";for(const k in s)localStorage.setItem(k,s[k])}}catch(e){}"+init)
    p=c.new_page(); p.errs=[]; p.on('pageerror',lambda e:p.errs.append(str(e)[:300])); return c,p,calls
over=lambda p:p.evaluate("document.documentElement.scrollWidth-innerWidth")
def shot(p,n):
    if OUT: p.wait_for_timeout(250); p.screenshot(path=f'{OUT}/sitefix-{n}.png')
seen=lambda p:p.evaluate("(()=>{const b=document.querySelector('.rbtab');if(!b)return null;const c=getComputedStyle(b);return c.visibility==='visible'&&c.display!=='none'})()")
BARBOT="(()=>{const r=document.querySelector('.rbtab').getBoundingClientRect();return Math.round(innerHeight-r.bottom)})()"

def bar(b):
    empty=lambda p,q,r:None
    for page,box in (('/swaps','#q0'),('/contact','textarea'),('/board','#bd-q')):
        c,p,_=ctx(b,empty,ios=True,init=VV); T=f'bar {page}: '; p.goto(B+page); p.wait_for_selector('.rbtab'); p.wait_for_timeout(900)
        # a box and a long list of our own: what's on the page depends on the account
        p.evaluate("const i=document.createElement('input');i.id='tbox';i.type='search';document.body.prepend(i);const l=document.createElement('div');l.innerHTML=Array.from({length:60},(_,k)=>`<p class='tln' style='padding:12px 0;margin:0'>Player ${k}</p>`).join('');document.body.insertBefore(l,document.querySelector('.rbtab'))")
        ck(T+'16px or more off the bottom, centred',p.evaluate(BARBOT)==16 and p.evaluate("(()=>{const r=document.querySelector('.rbtab').getBoundingClientRect();return Math.abs(r.left-(innerWidth-r.right))<1})()"),p.evaluate(BARBOT))
        ck(T+'text boxes never zoom the page in','maximum-scale=1' in p.get_attribute('meta[name=viewport]','content') and p.evaluate("document.querySelectorAll('meta[name=viewport]').length")==1)
        p.focus('#tbox'); p.wait_for_timeout(50); ck(T+'away the moment a box is tapped',seen(p) is False)
        p.evaluate("vvSet({height:500})"); p.wait_for_timeout(1100); ck(T+'away while the keyboard is up',seen(p) is False)
        p.evaluate("vvSet({height:844})"); p.wait_for_timeout(100); ck(T+'back when the keyboard is closed with the cursor still in the box',seen(p) is True)
        p.evaluate("vvSet({height:500})"); ck(T+'away again when it opens again',seen(p) is False)
        p.evaluate("document.activeElement.blur();vvSet({height:844})"); p.wait_for_timeout(1500); ck(T+'back at the bottom after typing',seen(p) is True and p.evaluate(BARBOT)==16,p.evaluate(BARBOT))
        # stuck: the phone goes on measuring short
        p.focus('#tbox'); p.evaluate("vvSet({height:500})"); p.wait_for_timeout(200); p.evaluate("window.__m=[];new MutationObserver(()=>__m.push(document.querySelector('meta[name=viewport]').content)).observe(document.querySelector('meta[name=viewport]'),{attributes:true});document.activeElement.blur()"); p.wait_for_timeout(2400)
        ck(T+'phone stuck measuring short: the viewport is set again, then put back',p.evaluate("__m.length")>0 and 'height=' not in p.get_attribute('meta[name=viewport]','content')); ck(T+'...and the bar is moved down by what is missing',p.evaluate("document.querySelector('.rbtab').style.transform").replace(' ','')=='translate3d(0px,344px,0px)',p.evaluate("document.querySelector('.rbtab').style.transform"))
        p.evaluate("vvSet({height:844})"); p.wait_for_timeout(100); ck(T+'and back in place once it measures right',p.evaluate(BARBOT)==16)
        p.evaluate("vvSet({scale:2,height:422})"); ck(T+'away while zoomed in',seen(p) is False); p.evaluate("vvSet({scale:1,height:844})"); ck(T+'back when zoomed out',seen(p) is True)
        p.evaluate("scrollTo({top:300,behavior:'instant'})"); p.wait_for_timeout(100); p.evaluate("(()=>{__sy.length=0;window.__st=[];const f=scrollTo;window.scrollTo=function(...a){f.apply(window,a);__st.push(scrollY)};rbSettle();window.scrollTo=f})()"); p.wait_for_timeout(700); ck(T+'settling really scrolls, and ends where it was',p.evaluate("scrollY")==300 and 301 in p.evaluate("__sy.concat(__st)"),p.evaluate("[scrollY,__sy,__st]"))
        p.evaluate("scrollTo({top:1e6,behavior:'instant'})"); p.wait_for_timeout(200); g=p.evaluate("(()=>{const l=[...document.querySelectorAll('.tln')].pop().getBoundingClientRect(),t=document.querySelector('.rbtab').getBoundingClientRect();return l.height>10&&l.bottom>400?Math.round(t.top-l.bottom):-999})()"); ck(T+'the last line scrolls clear of the bar',g>=0,g)
        ck(T+'no page errors',not p.errs,p.errs); c.close()
    # Swaps's own Save bar and the bar
    c,p,_=ctx(b,empty,init=VV); p.goto(B+'/swaps'); p.wait_for_selector('.rbtab'); m=p.get_attribute('meta[name=viewport]','content'); ck('bar: Android keeps its own zoom setting','maximum-scale' not in m,m)
    p.evaluate("const i=document.createElement('input');i.id='tbox';document.body.prepend(i);i.focus()"); p.wait_for_timeout(1100); ck('bar: a real keyboard (nothing covers the page) keeps the bar',seen(p) is True); c.close()
    c,p,_=ctx(b,empty,1280,850); p.goto(B+'/swaps'); p.wait_for_timeout(900); ck('bar: not on a wide screen',p.evaluate("getComputedStyle(document.querySelector('.rbtab')).display")=='none'); c.close()

def errors(b):
    c,p,calls=ctx(b,lambda p,q,r:None); p.goto(B+'/contact'); p.wait_for_selector('.rbtab'); p.wait_for_timeout(300)
    sent=lambda:[json.loads(x[3])['msg'] for x in calls if x[2].get('op')=='jserr']
    noise=["undefined is not an object (evaluating 'window.__firefox__.reader')","ReferenceError: unsafeWindow is not defined","Cannot redefine property: ethereum","null is not an object (evaluating 'window.ethereum.selectedAddress = undefined')","Script error."]
    for m in noise: p.evaluate("m=>window.dispatchEvent(new ErrorEvent('error',{message:m}))",m)
    p.evaluate("window.dispatchEvent(new ErrorEvent('error',{message:'x is null',filename:'chrome-extension://abc/x.js',lineno:3}))")
    for m in ("Failed to update a ServiceWorker for scope ('https://raxacademy.app/') with script ('https://raxacademy.app/sw.js'): An unknown error","Skipping view transition because document visibility state has become hidden.","Transition was skipped"): p.evaluate("m=>{window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection',{promise:Promise.resolve(),reason:new Error(m)}))}",m)
    p.wait_for_timeout(300); ck('errors: none of the noise is sent',sent()==[],sent())
    p.evaluate("window.dispatchEvent(new ErrorEvent('error',{message:'Cannot read properties of null',filename:'https://raxacademy.app/bulk',lineno:373}));window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection',{promise:Promise.resolve(),reason:new Error('ED is null')}))"); p.wait_for_timeout(300)
    ck('errors: real ones still are',sent()==['Cannot read properties of null','Unhandled: ED is null'],sent()); c.close()

def board(b):
    of=[{'id':f'o{i}','user':u,'sport':s,'season':'','player':n,'rate':r,'ts':1797000000000+i,'link':'https://www.realapp.com/x'} for i,(u,s,n,r) in enumerate([('tess','NFL','Bo Nix',12),('tess','NFL','Drake Maye',9),('tess','NBA','Cooper Flagg',15),('tess','GOLF','Scottie Scheffler',6),('buyer1','CFB','Arch Manning',20),('buyer1','NHL','Macklin Celebrini',8)])]
    M=lambda mine:{'users':{'tess':{'name':'tess','hasPass':True},'buyer1':{'name':'buyer1'}},'offers':[o for o in of if mine or o['user']!='tess'],'reports':[],'minimums':[],'keeplist':[],'house':[],'gamedata':[],'packdata':[]}
    for w,h in ((390,844),(1280,850)):
        for mine in (1,0):
            api=lambda p,q,r:{'value':json.dumps(M(mine))} if p=='/api/kv' and r.method=='GET' else None
            c,p,_=ctx(b,api,w,h); T=f'board {w}{"" if mine else " no buys"}: '; p.goto(B+'/board'); p.wait_for_selector('#app:not(.hide)'); p.wait_for_timeout(900); p.click('[data-bsub=mine]'); p.wait_for_timeout(200)
            rows=lambda:p.locator('#mine .player').all_inner_texts(); chip=lambda s:p.click(f'#spf [data-spf="{s}"]') or p.wait_for_timeout(300); cnt=lambda:p.inner_text('#mine-count'); tab=lambda:p.inner_text('[data-bsub=mine]')
            if not mine:
                chip('NBA'); ck(T+'plain empty words, no way back needed','No buy offers yet' in p.inner_text('#mine') and p.locator('#mine-all').count()==0); c.close(); continue
            ck(T+'all of them first',len(rows())==4 and cnt()=='4 up' and tab()=='Your buys (4)',(rows(),cnt()))
            chip('NFL'); ck(T+'NFL chip narrows Your buys',sorted(rows())==['Bo Nix','Drake Maye'] and cnt()=='2 of 4 up' and tab()=='Your buys (4)',(rows(),cnt(),tab())); ck(T+'focus stays on the chip',p.evaluate("document.activeElement.dataset.spf")=='NFL'); shot(p,f'board-{w}-nfl')
            chip('GOLF'); ck(T+'two sports at once',len(rows())==3 and cnt()=='3 of 4 up'); chip('NFL'); chip('GOLF'); chip('CFB')
            t=p.inner_text('#mine'); ck(T+'a sport you have none in says so','None of your buys are CFB' in t and '4 in other sports' in t and cnt()=='0 of 4 up',t); r=p.locator('#mine-all').bounding_box(); ck(T+'its button is big enough',r['height']>=40,r); shot(p,f'board-{w}-empty'); ck(T+'no sideways scroll',over(p)<=0)
            p.click('#mine-all'); p.wait_for_timeout(300); ck(T+'and brings them all back',len(rows())==4 and p.get_attribute('#spf [data-spf=""]','aria-pressed')=='true'); p.locator('#mine [data-del]').first.is_visible() or ck(T+'Remove is there',False)
            ck(T+'no page errors',not p.errs,p.errs); c.close()

def boosts(b):
    now=time.time(); iso=lambda h:time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(now+h*3600)); day=time.strftime('%Y-%m-%d',time.gmtime(now-5*3600))
    def plan(sp,q):
        n={'nhl':14,'nba':6}.get(sp,0); rows=[{'id':100+i,'name':f'{sp.upper()} Player {i}','team':'BOS','pos':'C','opp':'NYR','home':True,'at':iso(-1 if i<3 else 3),'exp':{},'avg':3.2,'games':30,'avgLast':3,'proj':round(9-i*.5,1),'basis':'last 4 games weighted','flags':['Out: knee'] if i==5 else [],'skip':i==5,'boost':'epic' if i in (3,4) else None,'best':{'label':'G +1','avg':1,'gain':1,'mult':15} if i in (3,4) else None,'mult':15,'withBoost':90 if i in (3,4) else None} for i in range(n)]
        st=[r for r in rows if r['at']<iso(0)] if q.get('upcoming')=='1' else []; rows=[r for r in rows if r not in st]
        d={'sport':sp,'season':2026,'date':day,'rows':rows,'players':100 if sp=='nhl' else 31 if sp=='nba' else 0,'games':8,'bars':[None,7.5,4],'started':len(st),'notPlaying':86 if sp=='nhl' else 0}
        if q.get('away')=='1': d['away']=[[f'Idle {sp} {i}','TOR',0] for i in range(83 if sp=='nhl' else 25 if sp=='nba' else 0)]+([['New Guy',None,1],["O'Neil <b>",None,1],['Old Card',None,2]] if sp=='nhl' else []); d['startedRows']=[[r['name'],r['team'],r['at']] for r in st]
        return d
    def api(p,q,r):
        if q.get('op')=='boostplan': return plan(q['sport'],q)
        if q.get('op')=='boostdays': return {'days':[{'day':day,'players':14,'games':8}],'passes':100,'today':day}
        if q.get('op')=='me': return {'me':{'key':'tess','rsUser':'tess','scannedAt':int(now*1000),'passes':[{'sport':'nhl','season':2026,'id':1,'name':'A'}]*100},'key':'tess'}
    for w,h in ((390,844),(1280,850)):
        c,p,calls=ctx(b,api,w,h,ls={'boosts_hidestart_v1':'1','boosts_showall_v1':'0'}); T=f'boosts {w}: '; p.goto(B+'/boosts'); p.wait_for_timeout(1500); p.evaluate("$('#main').hidden=false;$('#lock').hidden=true;$('#day').innerHTML=`<option value='%s'>Today</option>`"%day)
        p.evaluate("$('#sport').value='all';paintSport();runAll()"); p.wait_for_selector('#alllist .left'); S=lambda:p.inner_text('#allout .left summary'); H=lambda:p.inner_text('#allhead')
        ck(T+'All: says how many of all passes still play','14 of your 131 passes still to play' in H(),H()); ck(T+'All: 4 shown, everyone else counted with why',p.locator('#alllist .srow').count()==4 and '127 of your 131' in S() and '10 playing without a boost, 6 already started, 2 with no team found, 108 with no game, 1 from last season'==S().split(': ')[1],S())
        shot(p,f'boosts-{w}-closed'); p.click('#allout .left summary'); p.wait_for_timeout(150); t=p.inner_text('#allout .left'); ck(T+'All: every one named, by sport','Idle nhl 82' in t and "O'Neil <b>" in t and 'NHL Player 0 NHL' in t and 'Old Card' in t); ck(T+'no sideways scroll, open',over(p)<=0)
        small=p.evaluate("[...document.querySelectorAll('.left summary,.left button')].map(e=>Math.round(e.getBoundingClientRect().height)).filter(h=>h<40)"); ck(T+'tap targets 40px or more',not small,small); p.evaluate("document.querySelector('.left').scrollIntoView({block:'start',behavior:'instant'});scrollBy({top:-90,behavior:'instant'})"); shot(p,f'boosts-{w}-open')
        p.click('[data-leftshow=all]'); p.wait_for_timeout(500); ck(T+'All: Show them lists everyone playing',p.locator('#alllist .srow').count()==14 and 'without a boost' not in S(),S()); ck(T+'the box stays open',p.evaluate("document.querySelector('.left').open"))
        p.click('[data-leftshow=start]'); p.wait_for_timeout(700); ck(T+'All: started ones come back too',p.locator('#alllist .srow').count()==20 and 'already started' not in S() and '20 of your 131 passes playing' in H(),(S(),H()))
        p.evaluate("localStorage.setItem('boosts_simple_v1','1');applySimple();$('#sport').value='nhl';paintSport();run()"); p.wait_for_selector('#leftout .left'); t=p.inner_text('#leftout summary'); ck(T+'NHL, simple layout: the rest are counted','98 of your 100 passes' in t and '12 playing without a boost' in t,t)
        p.click('#leftout [data-leftshow=full]') if p.locator('#leftout [data-leftshow=full]').is_visible() else (p.click('#leftout summary'),p.click('#leftout [data-leftshow=full]')); p.wait_for_timeout(200); ck(T+'NHL: full layout shows all 14',p.locator('#rows tr').count()==14 and p.locator('#rows').is_visible() and 'without a boost' not in p.inner_text('#leftout summary')); shot(p,f'boosts-{w}-nhl')
        ck(T+'no page errors',not p.errs,p.errs); c.close()

def polls(b):
    now=int(time.time()*1000)
    def api(p,q,r):
        if q.get('op')=='polls': 
            row=lambda i,cls,k,mins:{'id':i,'sp':'nba','teams':'HOU @ GSW','home':'GSW','kind':'midgame','spread':None,'line':None,'what':'Next basket','header':'Next basket','url':None,'lockAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(now/1000+mins*60)),'life':'open','cls':cls,'game':{'k':k,'at':now-3600000},'readAt':now,'sides':[{'id':1,'label':'HOU','mult':1,'p':None,'ev':None}],'nSides':1,'best':None,'none':'live','props':None,'nProps':0}
            live=[row(1,'pregame','before',200)]+([row(2,'ingame','started',3)] if api.on else []); return {'v':'v'+str(api.on),'now':now,'at':now,'live':live,'counts':{'open':len(live),'pregame':1,'ingame':len(live)-1,'playing':5}}
    c,p,_=ctx(b,api,who=None); api.on=0; p.goto(B+'/polls?tab=live'); p.wait_for_timeout(900); p.click('#lcls [data-c=ingame]'); t=p.inner_text('#list'); ck('polls: 0 in-game says why','In-game 0' in p.inner_text('#lcls') and '5 games are being played' in t and 'few minutes at a time' in t,t); shot(p,'polls-none')
    api.on=1; p.evaluate("load(true)"); p.wait_for_timeout(500); ck('polls: one that opens shows by itself','In-game 1' in p.inner_text('#lcls') and 'In-game polls (1)' in p.inner_text('#list')); shot(p,'polls-one'); ck('polls: no sideways scroll or errors',over(p)<=0 and not p.errs,p.errs); c.close()

def bulk(b):
    now=int(time.time()*1000); r=lambda i:{'id':i,'endsAt':now+3600000*i,'sport':'nfl','season':2026,'playerId':i,'name':f'Player {i}','rarity':'Epic 1','rating':200,'buyNow':900+i,'link':'x'}
    api=lambda p,q,rq:{'rows':[r(1),r(2)],'ended':[],'mine':[],'own':[],'plays':{},'inj':{},'signedIn':True,'grind':True} if q.get('op')=='bulklist' else {'watches':[]}
    for kill in ('','#bar2','#rar'):
        c,p,_=ctx(b,api,init=("document.addEventListener('DOMContentLoaded',()=>{const e=document.querySelector('%s');if(e)e.remove()});"%kill) if kill else ''); T=f'bulk{" without "+kill if kill else ""}: '; p.goto(B+'/bulk'); p.wait_for_timeout(1000); p.click('#seg [data-v=live]'); p.wait_for_timeout(300)
        ck(T+'the list shows',p.locator('#list .row').count()==2,p.inner_text('body')[:200]); ck(T+'with its second row of controls',p.locator('#bar2 #lsort').is_visible()); p.select_option('#lsort','price'); p.click('#seg [data-v=grind]'); p.select_option('#gway','full'); p.wait_for_timeout(100); ck(T+'which still work',p.input_value('#gway')=='full' and not p.errs,p.errs)
        if kill=='#bar2': p.click('#seg [data-v=live]'); shot(p,'bulk')
        c.close()

def otd(b):
    def api(p,q,r):
        if q.get('op')=='otdloadouts' and r.method=='POST': time.sleep(.5); return {'loadouts':json.loads(r.post_data)['loadouts']}
    for how in ('delete tapped again','left while saving','left while showing'):
        c,p,_=ctx(b,api); p.goto(B+'/otd'); p.wait_for_timeout(1200); T='otd, '+how+': '
        p.evaluate("()=>{GUEST=false}") if p.evaluate("(()=>{try{GUEST=GUEST;return true}catch(e){return false}})()") else None
        p.evaluate("()=>{const l=id=>({id,name:'L'+id,base:'none',adds:[{sport:'nfl',season:2025,id:1,name:'A',lv:1}]});LOADS=[l('a'),l('b')];openEd(LOADS[0],true)}"); p.wait_for_timeout(300); n0=len(p.errs)
        if how.startswith('delete'): p.evaluate("()=>{const b=$('#ed-del');b.click();b.click();b.click()}"); p.wait_for_timeout(1600); good=p.evaluate("LOADS.length")==1 and p.evaluate("ED===null||ED.id!=='a'")
        elif 'showing' in how: p.evaluate("()=>{ED.name='New';ED.dirty=true;$('#ed-show').click();setTimeout(dropEd,100)}"); p.wait_for_timeout(1600); good=p.evaluate("LOADS.length")==2
        else: p.evaluate("()=>{ED.name='New';ED.dirty=true;saveEd();dropEd()}"); p.wait_for_timeout(1200); good=p.evaluate("LOADS[0].name")=='New'
        e=[x for x in p.errs[n0:]]; ck(T+'no error, and it happened',not e and good,(e,p.evaluate("JSON.stringify(LOADS.map(l=>l.name))"))); c.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); only=os.environ.get('ONLY','').split(',')
    for f in (bar,errors,board,boosts,polls,bulk,otd):
        if only==[''] or f.__name__ in only: f(b)
    b.close()
print(ok,'passed',len(bad),'failed',bad); raise SystemExit(bool(bad))
