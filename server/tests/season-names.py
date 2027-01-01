"""Seasons read as 2025-26 on the Board and Bulk while everything saved, sent or matched keeps its old value (2026-12-31).
Needs no server: pages are read from disk, /api is answered here.   python3 server/tests/season-names.py"""
import importlib.util,json,os,sys,contextlib,io
HERE=os.path.dirname(os.path.abspath(__file__)); src=open(HERE+'/board-sell-sport.py').read().split("\nNFL={'ratebrd_sell_v1'")[0]
T={'__file__':HERE+'/board-sell-sport.py'}; exec(compile(src,'board-sell-sport.py','exec'),T); ctx,ck,B,go,OUT=T['ctx'],T['ck'],T['B'],T['go'],os.environ.get('SHOTS')
with T['sync_playwright']() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w in (390,1200):
        c,p,st=ctx(b,T['BOARD'],'tess',{'ratebrd_sell_v1':json.dumps({'NFL':['2026','2025']})},w); go(p)
        t=p.inner_text('#sellcfg'); ck(f'{w} seller picks read as two years','2026-27' in t and '2025-26' in t)
        ck(f'{w} saved picks still the one year',p.evaluate("JSON.parse(localStorage.ratebrd_sell_v1).NFL.join()")=='2026,2025' and p.locator('[data-sellse="NFL|2025"][aria-pressed=true]').count()==1)
        p.click('#rs-go'); p.wait_for_timeout(900); ck(f'{w} pull still asks for 2025 and 2026',sorted(s for _,s in st['pulls'])==['2025','2026'],st['pulls'])
        h=p.evaluate("[...document.querySelectorAll('.hit .sptag')].map(e=>e.textContent)"); ck(f'{w} matches found for the 2025 season, shown as 2025-26','NFL · 2025-26' in h and 'NFL · 2026-27' in h,h[:6])
        if OUT: p.screenshot(path=f'{OUT}/board-seasons-{w}.png')
        r=p.evaluate("""()=>{const R={};for(const sp of Object.keys(BSEAS))R[sp]=BSEAS[sp].map(s=>[s,seaTxt(sp,s),seasonKeyOf(sp,s)]);return R}""")
        ck(f'{w} values unchanged, NFL and CFB shown as two years',r['NFL'][1]==['2025','2025-26',2025] and r['CFB'][0]==['2026','2026-27',2026] and r['MLB'][0][:2]==['2026','2026'] and r['GOLF'][0][:2]==['2026','2026'] and r['NBA'][0]==['2026-27','2026-27',2027])
        ck(f'{w} search results still match the Board\'s seasons',p.evaluate("seasonLblOf('NFL',2025)")=='2025')
        ck(f'{w} offer season list: new words, old values',p.evaluate("""()=>{setPicked({name:'Bo Nix',sport:'NFL',season:'2025'});return [...document.querySelectorAll('#b-season option')].map(o=>o.value+'='+o.textContent).join('|')+'#'+document.querySelector('#b-season').value}""").startswith('2026=2026-27 (this season)|2025=2025-26|'))
        ck(f'{w} game data seasons',p.evaluate("[seasonLabel('nfl',2025),seasonLabel('nba',2026),seasonLabel('mlb',2026)].join()")=='2025-26,2025-26,2026')
        ck(f'{w} no page errors, nothing wider than the screen',not p.errs and p.evaluate("document.documentElement.scrollWidth-innerWidth")<=0,p.errs); c.close()
    # Every page's own season helper, read out of the page and run.
    R=T['ROOT']; c=b.new_context(); p=c.new_page()
    def fn(f,start): s=open(f'{R}/{f}').read(); i=s.index(start); return s[i:i+900]
    for f,start,call in [('bulk.html','const seasonLbl =','seasonLbl'),('my.html','const seasonLabel =','seasonLabel'),('boosts.html','const SEAS =','SEAS'),('notifications.html','const seas =','seas'),('top500.html','const seas =','seas')]:
        g=p.evaluate('''([s,call])=>{for(let i=s.indexOf(';');i>0;i=s.indexOf(';',i+1)){try{return new Function(s.slice(0,i+1)+";return [['nfl',2025],['ncaaf',2026],['nhl',2023],['soccer',2026],['nba',2024],['ncaam',2026],['mlb',2026],['wnba',2026],['golf',2026],['ufc',2023]].map(x=>"+call+"(...x)).join()")()}catch(e){}}}''',[fn(f,start),call])
        ck(f,g=='2025-26,2026-27,2023-24,2026-27,2023-24,2025-26,2026,2026,2026,2023',g)
    b.close()
print(T['ok'],'passed',len(T['bad']),'failed',T['bad']); sys.exit(1 if T['bad'] else 0)
