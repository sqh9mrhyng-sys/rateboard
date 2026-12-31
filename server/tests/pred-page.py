"""The Predictions page's live prices in a real browser, every answer made up (2026-12-31): how often it asks, "same" answers,
   prices changing in place, a bet form being typed in, and the age shown.   python3 server/tests/pred-page.py"""
import json, os, copy
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); OUT = os.environ.get('SHOTS', '/tmp'); B = 'http://rax.test'
bad = 0
def ck(n, c, x=''):
    global bad
    if not c: bad += 1
    print('ok  ' if c else 'FAIL', n, f'[{x}]' if x != '' else '')
T0 = 1798700000000
BK = [('Betfair', 1.5), ('ProphetX', 1.25), ('DraftKings', 1), ('FanDuel', 1), ('BetMGM', 1), ('Caesars', 1)]
def game(id, sp, a, b, p, fair, live, start, now, vol='184k rax', locked=False):
    bk = [{'t': t, 'w': w, 'u': now - 4000 - i * 3000, 'p': [round(fair + (i - 2) * .004, 3), round(1 - fair - (i - 2) * .004, 3)], 'd': [1.9, 1.95]} for i, (t, w) in enumerate(BK)]
    s = lambda k, n, c, q, f: {'oid': id * 10, 'key': k, 'label': k, 'logo': None, 'name': n, 'color': c, 'price': q, 'fair': f, 'ev': f / q - 1}
    return {'sport': sp, 'id': id, 'game': f'{a[0]} @ {b[0]}', 'path': None, 'link': 'https://www.realapp.com/x', 'locked': locked, 'volume': vol, 'vn': 184000, 'start': start, 'oddsAt': now - 3000, 'live': live, 'hist': [p, p + .01, p - .01, p],
            'sources': [{'src': '6 books', 'p': [fair, 1 - fair], 'books': [t for t, _ in BK], 'bk': bk}], 'refs': [], 'sides': [s(*a, p, fair), s(*b, round(1 - p, 3), round(1 - fair, 3))]}
class Srv:
    def __init__(s, live=True): s.live = live; s.shift = 0; s.v = 1; s.log = []; s.age = {'ra': 2000, 'oa': 4000}; s.down = False; s.lock = set(); s.gone = False
    def games(s, now):
        from datetime import datetime, timezone
        iso = lambda ms: datetime.fromtimestamp((now + ms) / 1000, timezone.utc).isoformat().replace('+00:00', 'Z')
        d = s.shift
        g = [game(1, 'nba', ('BOS', 'Boston Celtics', '#0a7a3c'), ('CHI', 'Chicago Bulls', '#b01230'), round(.52 + d, 3), .58, s.live, iso(-3600000 if s.live else 5400000), now),
             game(2, 'nba', ('PHI', 'Philadelphia 76ers', '#0d5cab'), ('PHX', 'Phoenix Suns', '#5b2a86'), round(.41 - d, 3), .47, s.live, iso(-1800000 if s.live else 7200000), now),
             game(3, 'nhl', ('EDM', 'Edmonton Oilers', '#d1470c'), ('BOS', 'Boston Bruins', '#b48a1c'), .5, .505, False, iso(3600000), now), game(4, 'nhl', ('TOR', 'Toronto Maple Leafs', '#123c8c'), ('LAK', 'Los Angeles Kings', '#555'), round(.44 + d, 3), .5, False, iso(9000000), now)]
        for x in g: x['locked'] = x['id'] in s.lock
        return [] if s.gone else g
    def handle(s, r, clock):
        u = r.request.url; now = clock()
        if not u.startswith(B): return r.abort()
        path = u[len(B):]
        if path.split('?')[0] in ('/predictions',): return r.fulfill(body=open(ROOT + '/predictions.html', encoding='utf8').read(), content_type='text/html')
        if '/api/' in path:
            s.log.append((now, path))
            if s.down: return r.abort()
            j = lambda o: r.fulfill(body=json.dumps(o), content_type='application/json')
            head = {'at': now - s.age['ra'], 'ra': {k: now - s.age['ra'] for k in ('nba', 'nhl')}, 'oa': {k: now - s.age['oa'] for k in ('nba', 'nhl')}}
            if 'op=predev' in path: return j({'at': head['at'], 'games': s.games(now), 'me': {'bank': 20000, 'upct': 1, 'at': now}, 'keySet': True, 'errs': []})
            if 'predlive=1' in path:
                v = 'v' + str(s.v)
                return j({'same': True, 'v': v, 'now': now, **head}) if path.endswith('&v=' + v) else j({'v': v, 'now': now, **head, 'games': s.games(now)})
            if 'op=predbets' in path: return j({'bets': []})
            return j({})
        f = ROOT + path.split('?')[0]
        return r.fulfill(path=f) if os.path.isfile(f) else r.fulfill(status=404, body='')
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def open_(w, srv, h=844, **k):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if w < 600 else 1, **k); c.route('**/*', lambda r: srv.handle(r, lambda: p.evaluate('Date.now()') if 0 else srv.now()))
        p = c.new_page(); p.errs = []; p.on('pageerror', lambda e: p.errs.append(str(e)[:200])); p.clock.install(time=T0 / 1000); srv.t = 0; srv.now = lambda: T0 + srv.t
        def go(ms):   # the page's clock and the made-up server's move together
            for _ in range(0, ms, 250): srv.t += 250; p.clock.run_for(250); p.wait_for_timeout(4)
        p.go = go; p.goto(B + '/predictions'); p.wait_for_selector('#g-1, #list .empty, #list .endbox'); go(1000); return p
    ago = lambda p: p.inner_text('#ago').replace('\n', ' ')
    asks = lambda s, t0: [x for x in s.log if x[0] >= t0 and 'predlive' in x[1]]

    s = Srv(); p = open_(390, s); ck('live age shown', ago(p).startswith('Live · updated ') and ago(p).endswith('s ago'), ago(p)); p.screenshot(path=OUT + '/pred-live-390.png')
    ck('fits 390px on one line', p.evaluate("document.documentElement.scrollWidth<=390 && Math.abs(document.querySelector('.top h1').getBoundingClientRect().bottom-document.querySelector('#rfr').getBoundingClientRect().bottom)<14"))
    t = s.now(); p.go(20000); a = asks(s, t); ck('live: asks about every 4 s', 4 <= len(a) <= 6, len(a)); ck('sends the version it has', all('v=v1' in x[1] for x in a)); ck('the whole page only once a minute', not [x for x in s.log if x[0] >= t and 'predev' in x[1]])
    # New prices: the same card, changed in place.
    p.evaluate("()=>{window.c1=document.querySelector('#g-1');window.b1=c1.querySelector('details.bd');b1.open=true}"); p.go(250); was = p.inner_text('#g-1 .sd .c b'); s.shift = .03; s.v = 2; p.go(4500)
    ck('a new price shows within 4.5 s', p.inner_text('#g-1 .sd .c b') == '55%' and was == '52%', was + ' to ' + p.inner_text('#g-1 .sd .c b')); ck('same card, breakdown still open', p.evaluate("window.c1===document.querySelector('#g-1')&&window.b1===c1.querySelector('details.bd')&&b1.open"))
    # A bet being typed in.
    p.click('#g-2 .sd .place.inl'); p.fill('#g-2 form.bf input[name=amt]', '777'); p.evaluate("()=>{window.f=document.activeElement;f.scrollIntoView({block:'center',behavior:'instant'})}"); p.go(250); y = p.evaluate("f.getBoundingClientRect().top")
    s.shift = -.02; s.v = 3; p.go(4500); ck('typing: prices still update around it', p.inner_text('#g-1 .sd .c b') == '50%', p.inner_text('#g-1 .sd .c b')); ck('typing: what you typed, the cursor and the box stay', p.evaluate("f===document.activeElement&&f.isConnected&&f.value==='777'"))
    ck('typing: the box doesn\'t move on screen', abs(p.evaluate("f.getBoundingClientRect().top") - y) < 2, round(p.evaluate("f.getBoundingClientRect().top") - y, 1)); p.screenshot(path=OUT + '/pred-typing-390.png')
    s.lock = {2}; s.v = 4; p.go(4500); ck('its market locks while you type: still there', p.evaluate("f===document.activeElement&&f.value==='777'")); s.lock = set(); s.v = 5; p.go(4500); p.click('#g-2 .bfx'); p.go(500); ck('cancel closes it', p.query_selector('#list form.bf') is None)
    # Sorted by EV: no jumping while you read.
    p.click('#chips [data-c="_ev"]'); p.go(300); o1 = p.evaluate("[...document.querySelectorAll('#list .g[id]')].map(x=>x.id).join()"); p.evaluate("scrollTo({top:400,behavior:'instant'})"); s.shift = .012; s.v = 6; p.go(4500); o2 = p.evaluate("[...document.querySelectorAll('#list .g[id]')].map(x=>x.id).join()")
    ck('+EV list keeps its order as prices move', o1 == o2 or set(o2.split(',')) < set(o1.split(',')), o1 + ' / ' + o2); p.click('#chips [data-c=""]')
    # Old prices, then no answer at all.
    s.age = {'ra': 3000, 'oa': 52000}; p.go(4500); ck('books over 45 s old: amber, and says how old', 'stale' in p.get_attribute('#pulse', 'class') and 50 <= int(''.join(c for c in ago(p) if c.isdigit())) <= 58, ago(p)); p.evaluate("scrollTo({top:0,behavior:'instant'})"); p.screenshot(path=OUT + '/pred-stale-390.png')
    s.age = {'ra': 2000, 'oa': 4000}; p.go(4500); ck('back to green by itself', 'stale' not in p.get_attribute('#pulse', 'class')); s.down = True; p.go(70000); ck('site unreachable: the prices stay, amber', p.query_selector('#g-1') is not None and 'stale' in p.get_attribute('#pulse', 'class'), ago(p)); s.down = False
    p.go(9000); a1 = ago(p); w1 = p.evaluate("document.querySelector('#pulse').getBoundingClientRect().width"); s.age = {'ra': 2000, 'oa': 21000}; p.go(4500); a2 = ago(p); w2 = p.evaluate("document.querySelector('#pulse').getBoundingClientRect().width"); s.age = {'ra': 2000, 'oa': 4000}; ck('the age ticking doesn\'t move the header', abs(w1 - w2) < 1, f'{a1} {w1:.1f} / {a2} {w2:.1f}')
    # Hidden: nothing asked. Back: at once.
    p.evaluate("()=>{Object.defineProperty(document,'hidden',{get:()=>window.H,configurable:true});Object.defineProperty(document,'visibilityState',{get:()=>window.H?'hidden':'visible',configurable:true});window.H=true;document.dispatchEvent(new Event('visibilitychange'))}")
    p.go(5000); t = s.now(); p.go(30000); ck('hidden: nothing asked', len(asks(s, t)) == 0, len(asks(s, t))); t = s.now(); p.evaluate("()=>{window.H=false;document.dispatchEvent(new Event('visibilitychange'))}"); p.go(500); ck('back on the page: fresh at once', len(asks(s, t)) >= 1); ck('no script errors', not p.errs, p.errs)

    s = Srv(live=False); p = open_(390, s); t = s.now(); p.go(40000); ck('nothing live: every 10 s, as before', 3 <= len(asks(s, t)) <= 5, len(asks(s, t))); ck('pregame wording', ago(p).startswith('Updated '), ago(p)); p.screenshot(path=OUT + '/pred-pregame-390.png'); ck('no script errors, pregame', not p.errs, p.errs)
    s = Srv(); s.gone = True; p = open_(390, s); ck('nothing open', ago(p) == 'No open markets' and 'idle' in p.get_attribute('#pulse', 'class'), ago(p)); p.screenshot(path=OUT + '/pred-none-390.png')
    s = Srv(); p = open_(1280, s, 900); p.go(4000); p.screenshot(path=OUT + '/pred-live-1280.png'); ck('desktop, no errors', not p.errs, p.errs)
    b.close()
print(f'{bad} FAILED' if bad else 'all good'); raise SystemExit(1 if bad else 0)
