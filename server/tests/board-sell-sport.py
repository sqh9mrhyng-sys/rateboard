"""Board, Seller side: a member can see and change the sport they sell, and the sport shown in All offers.
Signed out and signed in, 390 and 1280 wide. Needs no server: board.html and the site's files are read from disk and
every /api call is answered here.   python3 server/tests/board-sell-sport.py   (BOARD=other.html tests another copy)"""
import json,os,mimetypes,time
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); B='http://board.test'
def market():
    of=[];us={'tess':{'name':'tess','hasPass':True}};i=0
    def add(sp,se,n,names):
        nonlocal i
        for k in range(n):
            i+=1;u=f'buyer{sp.lower()}{k}';us[u]={'name':u}
            of.append({'id':f'o{i}','user':u,'sport':sp,'season':se,'player':names[k%len(names)],'rate':5+k,'ts':1797000000000+i,'link':'https://www.realapp.com/x'})
    add('NFL','',12,['Isaiah Likely','Drake Maye','Bo Nix']);add('NFL','2025',2,['Bo Nix']);add('NFL','2023',1,['Bo Nix'])
    add('FC','2026-27',9,['Bukayo Saka','Cole Palmer']);add('FC','2025-26',4,['Cole Palmer'])
    add('NBA','',8,['Cooper Flagg','Victor Wembanyama']);add('CFB','',6,['Arch Manning']);add('CBB','',5,['Cameron Boozer'])
    add('NHL','',4,['Macklin Celebrini']);add('UFC','',3,['Ilia Topuria']);add('GOLF','2025',2,['Scottie Scheffler']);add('GOLF','2016',2,['Jordan Spieth']);add('MLB','',2,['Paul Skenes'])
    return {'users':us,'offers':of,'reports':[],'minimums':[],'keeplist':[],'house':[],'gamedata':[],'packdata':[]}
def ctx(b,board,who=None,ls=None,w=390,h=844,mkdelay=0,state=None,mk=None):
    c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,is_mobile=w<700,has_touch=w<700); st=state if state is not None else {}; st.setdefault('pulls',[]); M=mk or market()
    def rt(r):
        u=urlparse(r.request.url)
        if not r.request.url.startswith(B): return r.abort()
        p=u.path;q=parse_qs(u.query);js=lambda d,s=200:r.fulfill(status=s,content_type='application/json',body=json.dumps(d))
        if p.startswith('/api/'):
            if p=='/api/kv' and r.request.method=='GET':
                if mkdelay: time.sleep(mkdelay)
                if st.get('fail'): return js({'error':'x'},503)
                return js({'value':json.dumps(M)})
            if p=='/api/collection':
                st['pulls'].append((q['sport'][0],q.get('season',[''])[0]))
                sp=q['sport'][0]; nm={o['player'] for o in M['offers'] if o['sport']==sp}
                return js({'players':[{'name':n,'total':3,'totalValue':42.5} for n in nm],'hashId':'h','hasMore':False,'fetchedAt':1797000000000})
            if 'market=me' in u.query: return js({'session':'ok','user':who})
            return js({})
        f=ROOT+p if p!='/board' else board
        if os.path.isfile(f): return r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'text/html')
        return r.fulfill(status=404,body='')
    c.route('**/*',rt); s=dict(ls or {})
    if who: s['ratebrd_token_v1']='t';s['ratebrd_device_v1']=json.dumps({'key':who,'name':who,'ts':1797000000000})
    c.add_init_script("if(!sessionStorage.x0){sessionStorage.x0=1;const s="+json.dumps(s)+";for(const k in s)localStorage.setItem(k,s[k])}")
    p=c.new_page();p.errs=[];p.on('pageerror',lambda e:p.errs.append(str(e)[:300]));return c,p,st

J=json.dumps; BOARD=os.environ.get('BOARD',ROOT+'/board.html'); OUT=os.environ.get('SHOTS'); ok=0; bad=[]
def ck(n,c,x=''):
    global ok
    if c: ok+=1
    else: bad.append(n)
    print('PASS' if c else 'FAIL',n,x if not c or x else '')
VIS="""sel=>{const e=document.querySelector(sel);if(!e)return 'missing';e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return h&&(e===h||e.contains(h)||h.contains(e)&&h.tagName==='LABEL')?'ok':'covered by '+(h&&h.outerHTML.slice(0,80))}"""
sw=lambda s:f'.sellcfg label:has([data-sellsp="{s}"])'; se=lambda s,y:f'[data-sellse="{s}|{y}"]'
cfg=lambda p:json.loads(p.evaluate("localStorage.ratebrd_sell_v1||'null'")); on=lambda p,s:p.evaluate("s=>document.querySelector(`[data-sellsp=${s}]`).checked",s)
over=lambda p:p.evaluate("document.documentElement.scrollWidth-innerWidth")
def go(p,q='',sell=True):
    p.goto(B+'/board'+q); p.wait_for_selector('#app:not(.hide)'); p.wait_for_timeout(900)
    if sell: p.click('#tab-sell'); p.wait_for_timeout(200)
def shot(p,n):
    if OUT: p.evaluate("scrollTo({top:0,behavior:'instant'})"); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/board-{n}.png')
NFL={'ratebrd_sell_v1':J({'NFL':['2026']})}; NFL3={'ratebrd_sell_v1':J({'NFL':['2026','2025','2023']}),'ratebrd_spf_v1':J(['NFL'])}
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w,h in ((390,844),(1280,850)):
        for n,who,ls in (('guest',None,{}),('member, nothing saved','tess',{}),('member, NFL saved','tess',NFL)):
            T=f'{w} {n}: '; c,p,st=ctx(b,BOARD,who,ls,w,h); go(p)
            v={s:p.evaluate(VIS,sw(s)) for s in ('FC','NFL','NBA','CFB','CBB','NHL','UFC','GOLF','MLB')}; good=all(x=='ok' for x in v.values()); ck(T+'every sport with a buyer can be seen and tapped',good,'' if good else v)
            if not good: c.close(); continue
            o=over(p); ck(T+'no sideways scroll',o<=0,o)
            if w<700:
                small=p.evaluate("[...document.querySelectorAll('.sellcfg label,.sellcfg button')].map(e=>{const r=e.getBoundingClientRect();return [e.innerText,r.width,r.height]}).filter(r=>r[1]<40||r[2]<40)"); ck(T+'tap targets 40px or more',not small,small)
            shot(p,f'after-{w}-{n.replace(", ","-").replace(" ","-")}')
            was='NFL' if ls else 'FC'; ck(T+'starts on '+was,on(p,was)); p.click(sw(was)); ck(T+'can be turned off',not on(p,was) and 'Turn on' in p.inner_text('#sellnote'))
            p.click(sw('NBA')); ck(T+'switches to NBA',on(p,'NBA') and cfg(p)=={'NBA':['2026-27']},cfg(p)); ck(T+'season chip shows pressed',p.get_attribute(se('NBA','2026-27'),'aria-pressed')=='true')
            p.focus('[data-sellsp=NHL]'); p.keyboard.press('Space'); ck(T+'keyboard: Space turns a sport on and focus stays',on(p,'NHL') and p.evaluate("document.activeElement.dataset.sellsp")=='NHL'); p.keyboard.press('Space')
            if who:
                p.click('#rs-go'); p.wait_for_selector('.scrim .hit'); ck(T+'pull reads NBA and nothing else',st['pulls']==[('NBA','2027')],st['pulls']); ck(T+'best sellers are NBA cards',set(x.split(' ')[0] for x in p.locator('.scrim .sptag').all_inner_texts())=={'NBA'}); p.click('.scrim [data-x]')
            else: p.click('#rs-go'); ck(T+'pull asks for an account',p.locator('#rbvo').is_visible() and not st['pulls'])
            if ls: p.reload(); p.wait_for_timeout(1200); p.click('#tab-sell'); ck(T+'still NBA after a reload',on(p,'NBA') and not on(p,'NFL'))
            ck(T+'no page errors',not p.errs,p.errs); c.close()
        # full: 3 NFL seasons, and the offers list left on NFL
        T=f'{w} three NFL seasons: '; c,p,st=ctx(b,BOARD,'tess',NFL3,w,h); go(p)
        if p.evaluate(VIS,sw('UFC'))=='ok':
            ck(T+'the limit is said by the switches','Turn one off' in p.inner_text('#sellnote')); p.click(sw('UFC')); t=p.locator('.toast'); ck(T+'a refused tap says why, on screen',not on(p,'UFC') and t.count()==1 and 'turn one off' in t.inner_text())
            p.click(se('NFL','2025')); p.click(sw('UFC')); ck(T+'one off, then UFC goes on',on(p,'UFC') and cfg(p)=={'NFL':['2026','2023'],'UFC':['']},cfg(p)); ck(T+'old message gone',not p.locator('#rs-msg').is_visible())
        if p.get_attribute('#bd-open','aria-expanded')=='false': p.click('#bd-open')
        ck(T+'list starts on NFL',set(x.split(' ')[0] for x in p.locator('#board .seas').all_inner_texts())=={'NFL'}); chip=lambda s:f'#spf [data-spf="{s}"]'; r=p.evaluate(VIS,chip('NFL')); ck(T+'All offers has the sport chips on the Seller side',r=='ok',r)
        if r=='ok':
            p.click(chip('NFL')); p.click(chip('NBA')); p.wait_for_timeout(400); ck(T+'list switches to NBA',set(x.split(' ')[0] for x in p.locator('#board .seas').all_inner_texts())=={'NBA'} and p.get_attribute(chip('NBA'),'aria-pressed')=='true'); ck(T+'what they sell is untouched by it','NFL' in cfg(p))
            if OUT: p.evaluate("document.querySelector('#bd-open').scrollIntoView({behavior:'instant'});scrollBy({top:-70,behavior:'instant'})"); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/board-after-{w}-offers.png')
            p.click(chip('')); p.wait_for_timeout(300); ck(T+'All sports works',len(set(x.split(' ')[0] for x in p.locator('#board .seas').all_inner_texts()))>5); o=over(p); ck(T+'no sideways scroll',o<=0,o)
            p.click('#tab-buy'); ck(T+'Buyer side has the chips under the switch',p.evaluate("document.querySelector('#spf').previousElementSibling.querySelector('#tab-buy')!==null") and p.locator('#spf').is_visible()); shot(p,f'after-{w}-buyer')
        ck(T+'no page errors',not p.errs,p.errs); c.close()
    T='slow offers: '; c,p,st=ctx(b,BOARD,'tess',NFL,mkdelay=2); p.goto(B+'/board',wait_until='commit'); p.wait_for_timeout(1000); early=p.evaluate("document.querySelector('#sellcfg')?.innerText||''"); p.wait_for_selector('#app:not(.hide)'); p.click('#tab-sell'); p.wait_for_timeout(2600); r=p.evaluate(VIS,sw('NBA')); ck(T+'rows arrive with the offers',r=='ok',(early,r)); c.close()
    T='failed offers: '; c,p,st=ctx(b,BOARD,'tess',NFL,state={'fail':1}); go(p); r=p.locator('[data-sellretry]'); ck(T+'says so with a retry',r.count()==1,p.inner_text('#sellcfg'))
    if r.count(): st['fail']=0; r.click(); p.wait_for_timeout(900); ck(T+'retry brings the sports',p.evaluate(VIS,sw('NBA'))=='ok')
    c.close()
    T='saved season has no buyers now: '; c,p,st=ctx(b,BOARD,'tess',{'ratebrd_sell_v1':J({'GOLF':['2026']})}); go(p); ck(T+'does not look on',not on(p,'GOLF'))
    if p.evaluate(VIS,sw('GOLF'))=='ok': p.click(sw('GOLF')); ck(T+'tap picks one with a buyer',cfg(p)=={'GOLF':['2025']},cfg(p))
    c.close()
    T='2016 golf: '
    for q in ('buy','sell'):
        c,p,st=ctx(b,BOARD,'tess',NFL3); go(p,'?g16='+q,False); ck(T+q+' keeps its sport controls hidden',not any(p.locator(x).is_visible() for x in ('#spf','#sellcfg','#bd-sports','#sport','#sellnote'))); ck(T+q+' no errors',not p.errs,p.errs)
        if q=='sell': p.click('#rs-go'); p.wait_for_selector('.scrim'); ck(T+'pull is 2016 golf',st['pulls']==[('GOLF','2016')],st['pulls'])
        c.close()
    b.close()
print(ok,'passed',len(bad),'failed',bad); raise SystemExit(bool(bad))
