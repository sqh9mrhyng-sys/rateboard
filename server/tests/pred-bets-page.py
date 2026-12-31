"""Logging a bet on the Predictions page in a real browser, every answer made up (2026-12-31): a game opened on Real stays in
   place, "Bet placed?" on it, the payout it fills in, and Add a bet in My bets.   python3 server/tests/pred-bets-page.py"""
import json, os
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); OUT = os.environ.get('SHOTS', '/tmp'); B = 'http://rax.test'; bad = 0
def ck(n, c, x=''):
    global bad
    if not c: bad += 1
    print('ok  ' if c else 'FAIL', n, f'[{x}]' if x != '' else '')
T0 = 1798700000000; iso = lambda ms: datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat().replace('+00:00', 'Z')
class Srv:
    def __init__(s): s.t = 0; s.shift = 0; s.v = 1; s.posts = []; s.bets = []; s.fail = False; s.lock = set()
    now = lambda s: T0 + s.t
    def games(s):
        now = s.now(); G = [(1, 'nba', 'HOU', 'Houston Rockets', '#ce1141', 'TOR', 'Toronto Raptors', '#753bbd', .524 + s.shift, .60, 6), (2, 'nba', 'PHI', 'Philadelphia 76ers', '#0d5cab', 'PHX', 'Phoenix Suns', '#5b2a86', .41, .47, 6),
             (3, 'nhl', 'SJS', 'San Jose Sharks', '#006d75', 'NYR', 'New York Rangers', '#0038a8', .38, .46, 6), (4, 'nhl', 'EDM', 'Edmonton Oilers', '#d1470c', 'BOS', 'Boston Bruins', '#b48a1c', .5, .5, 0), (5, 'soccer', 'MUN', 'Manchester United', '#c70101', 'LIV', 'Liverpool', '#b80102', .36, .37, 6)]
        out = []
        for i, sp, a, an, ac, b, bn, bc, p, f, n in G:
            p = round(p, 4); bk = [{'t': f'Book {k}', 'w': 1, 'u': now - 4000, 'p': [f, 1 - f], 'd': [1.9, 1.95]} for k in range(n)]; sd = lambda k, nm, c, q, fr: {'oid': i * 10, 'key': k, 'label': k, 'logo': None, 'name': nm, 'color': c, 'price': q, 'fair': fr if n else None, 'ev': fr / q - 1 if n else None}
            out.append({'sport': sp, 'id': i, 'game': f'{a} @ {b}', 'path': None, 'link': f'https://www.realapp.com/x{i}', 'locked': i in s.lock, 'volume': '184k rax', 'vn': 184000, 'start': iso(now + 5400000), 'oddsAt': now - 3000, 'live': False, 'hist': [p, p], 'sources': [{'src': '6 books', 'p': [f, 1 - f], 'books': [], 'bk': bk}] if n else [], 'refs': [], 'sides': [sd(a, an, ac, p, f), sd(b, bn, bc, round(1 - p, 4), 1 - f)]})
        return out
    def handle(s, r):
        u = r.request.url; now = s.now()
        if 'realapp.com' in u: return r.fulfill(body='<title>Real</title>', content_type='text/html')
        if not u.startswith(B): return r.abort()
        path = u[len(B):]; j = lambda o, st=200: r.fulfill(status=st, body=json.dumps(o), content_type='application/json')
        if path.split('?')[0] == '/predictions': return r.fulfill(body=open(ROOT + '/predictions.html', encoding='utf8').read(), content_type='text/html')
        head = {'at': now - 2000, 'ra': {k: now - 2000 for k in ('nba', 'nhl', 'soccer')}, 'oa': {k: now - 3000 for k in ('nba', 'nhl', 'soccer')}}
        if 'op=predev' in path: return j({**head, 'games': s.games(), 'me': {'bank': 100000, 'upct': 1, 'at': now}, 'keySet': True, 'errs': []})
        if 'predlive=1' in path: return j({'v': f'v{s.v}', 'now': now, **head, **({'same': True} if path.endswith(f'&v=v{s.v}') else {'games': s.games()})})
        if 'op=predbets' in path:
            if r.request.method == 'POST':
                if s.fail: return j({'error': 'x'}, 500)
                b = json.loads(r.request.post_data); s.posts.append(b)
                if b.get('add'): s.bets.insert(0, {'id': f'n{len(s.posts)}', 'at': now, **b['add']})
            return j({'bets': s.bets})
        if '/api/' in path: return j({})
        f = ROOT + path.split('?')[0]; return r.fulfill(path=f) if os.path.isfile(f) else r.fulfill(status=404, body='')
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def open_(w, s, h=844):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if w < 600 else 1, has_touch=w < 600, timezone_id='America/Sitka'); c.route('**/*', s.handle); p = c.new_page(); p.errs = []; p.on('pageerror', lambda e: p.errs.append(str(e)[:200])); p.clock.install(time=T0 / 1000)
        def go(ms):
            for _ in range(0, ms, 250): s.t += 250; p.clock.run_for(250); p.wait_for_timeout(4)
        p.go = go; p.goto(B + '/predictions'); p.wait_for_selector('#g-1'); go(1000); return p
    HID = "h=>{Object.defineProperty(document,'hidden',{get:()=>window.H,configurable:true});Object.defineProperty(document,'visibilityState',{get:()=>window.H?'hidden':'visible',configurable:true});window.H=h;document.dispatchEvent(new Event('visibilitychange'))}"
    top = lambda p, q: p.evaluate("q=>{const e=document.querySelector(q);return e&&Math.round(e.getBoundingClientRect().top)}", q); cards = lambda p: p.evaluate("[...document.querySelectorAll('#list .g[id]')].map(x=>x.id).join()")
    small = lambda p, q: p.evaluate("q=>[...document.querySelectorAll(q)].filter(e=>e.offsetParent).map(e=>[e.textContent.trim().slice(0,14)||e.name,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<40)", q); wide = lambda p: p.evaluate('document.documentElement.scrollWidth')
    def tap_real(p, q):
        with p.context.expect_page() as x: p.click(q)
        x.value.close(); p.go(250)

    s = Srv(); p = open_(390, s); p.click('#chips [data-c="_ev"]'); p.go(300); o0 = cards(p); tap_real(p, '#g-1 .go'); y0 = top(p, '#g-1'); ck('tapping Predict: "Bet placed?" on that game only', p.locator('.hold').count() == 1 and p.locator('#g-1 .hold').count() == 1); p.evaluate(HID, True); s.shift = .08; s.v = 2; p.go(6 * 60000)
    p.evaluate(HID, False); p.go(1500); ck('6 minutes on Real, no longer +EV: still there, same place', cards(p) == o0 and top(p, '#g-1') == y0, f'{o0} / {cards(p)} {y0} {top(p, "#g-1")}'); ck('with the new price', p.inner_text('#g-1 .sd .c b') == '60%'); p.evaluate("document.querySelector('#g-1').scrollIntoView({block:'center',behavior:'instant'})"); p.wait_for_timeout(300); p.screenshot(path=OUT + '/predfix-hold-390.png'); ck('tap targets', not small(p, '.hold button'), small(p, '.hold button'))
    p.go(50000); ck('still there after 50 s', 'g-1' in cards(p)); p.go(15000); ck('gone about a minute after coming back', 'g-1' not in cards(p), cards(p)); s.shift = 0; s.v = 3; p.go(11000); ck('back in the list on its own when it is +EV again, no strip', 'g-1' in cards(p) and p.locator('.hold').count() == 0)
    # Log it from the strip.
    tap_real(p, '#g-1 .go'); s.shift = .09; s.v = 4; p.go(11000); p.click('#g-1 .hold .place[data-s="0"]'); p.go(250); f = lambda n: p.input_value(f'#g-1 form.bfg input[name={n}]')
    ck("Real's price from the tap, not the one your bet moved", f('pct') == '52', f('pct')); p.fill('#g-1 form.bfg input[name=amt]', '1000'); q = .524 + 1.0 / 200; ck('payout: exact price plus half your own move', f('pay') == str(round(1000 / q)), f('pay')); ck('the strip makes way for the form', p.locator('.hold').count() == 0); p.screenshot(path=OUT + '/predfix-form-390.png'); ck('form: tap targets, no sideways scroll', not small(p, 'form.bfg input, form.bfg button') and wide(p) <= 390, small(p, 'form.bfg input, form.bfg button'))
    p.go(150000); ck('a form being filled in keeps the game up past the 2 minutes', f('amt') == '1000'); s.fail = True; p.click('#g-1 form.bfg [type=submit]'); p.go(500); ck('not saved: says so, keeps what you typed', 'try again' in p.inner_text('#g-1 form.bfg [type=submit]') and f('amt') == '1000'); s.fail = False
    p.fill('#g-1 form.bfg input[name=pay]', '1885'); ck('profit follows', '+885 rax' in p.inner_text('#g-1 .bfn'), p.inner_text('#g-1 .bfn')); p.click('#g-1 form.bfg [type=submit]'); p.go(500); a = s.posts[-1]['add']; ck('saved with the payout typed and the side\'s label', a.get('pay') == 1885 and a['lb'] == 'HOU' and a['gid'] == 1 and 'fill' not in a, a); ck('and the game moves to My bets', 'g-1' not in cards(p) and p.inner_text('#bn') == '(1)')
    # A side with no odds: the box used to open nowhere.
    p.click('#chips [data-c=""]'); p.go(300); p.click('#g-4 .place.inl[data-s="1"]'); p.go(250); ck('no odds: the form opens too', p.locator('#g-4 form.bfg').count() == 1); p.fill('#g-4 form.bfg input[name=amt]', '200'); ck('no tap on Predict: nothing added to the price', p.input_value('#g-4 form.bfg input[name=pay]') == '400'); p.click('#g-4 .bfx'); p.go(250)
    tap_real(p, '#g-3 .go'); p.click('#g-3 [data-hx]'); p.go(250); ck('"No bet" takes the strip away', p.locator('.hold').count() == 0)
    # A phone reloading the page on the way back.
    tap_real(p, '#g-3 .go'); p.evaluate(HID, True); p.go(500); s.t += 200000; p.clock.run_for(200000); p.reload(); p.wait_for_selector('#g-3'); p.go(1000); ck('page reloaded on return: still held', p.locator('#g-3 .hold').count() == 1)
    # Add a bet.
    p.click('[data-addbet]'); p.go(600); ck('"Placed a bet that isn\'t listed" opens Add a bet', p.is_visible('#cform')); p.evaluate("scrollTo({top:0,behavior:'instant'})"); ck('only the game to choose at first', p.locator('#cform label:visible').count() == 1); p.select_option('#cgame', '2'); p.click('#csb [data-cs="0"]'); p.fill('#cform [name=amt]', '500'); p.go(250); ck('side, price and payout fill in', p.input_value('#cform [name=pct]') == '41' and p.input_value('#cform [name=pay]') == str(round(500 / .41)), p.input_value('#cform [name=pay]'))
    p.screenshot(path=OUT + '/predfix-add-390.png'); ck('Add a bet: tap targets, no sideways scroll', not small(p, '#cbox summary, #cform input, #cform select, #cform button') and wide(p) <= 390, small(p, '#cbox summary, #cform input, #cform select, #cform button')); p.click('#cform .place'); p.go(500); a = s.posts[-1]['add']; ck('added as that market\'s bet', a['gid'] == 2 and a['side'] == 0 and a['amt'] == 500 and a['fill'] == .41 and not p.is_visible('#cform'), a)
    p.click('#cbox summary'); p.go(250); p.select_option('#cgame', 'x'); p.go(250); p.fill('#cform [name=name]', 'Houston Rockets -6.5'); p.fill('#cform [name=opp]', 'Toronto Raptors'); p.fill('#cform [name=pct]', '55'); p.fill('#cform [name=amt]', '1000'); p.go(250); p.screenshot(path=OUT + '/predfix-type-390.png', full_page=True); ck('typed in: fits', wide(p) <= 390 and not small(p, '#cform input, #cform select, #cform button')); p.click('#cform .place'); p.go(500); a = s.posts[-1]['add']
    ck('typed in: the day, both teams', a['custom'] and a['teams'] == ['Houston Rockets -6.5', 'Toronto Raptors'] and a['start'].endswith('T17:00:00.000Z') and p.inner_text('#bn') == '(3)', a)
    base = dict(sport='nba', price=.52, fair=.56, ev=.08, at=T0, side=0, amt=1000, teams=['-6.5 Houston Rockets', '+6.5 Toronto Raptors'], name='-6.5 Houston Rockets', game='TOR @ HOU · Spread'); s.bets += [dict(base, id='z1', gid=901, res='lost', auto=True, fixed=True, sc='119-114'), dict(base, id='z2', gid=902, res='', push=True, sc='119-112', name='-7 Houston Rockets'), dict(base, id='z3', gid=903, res='won', auto=True, sc='121-109'), dict(base, id='z4', gid=904, sport='soccer', name='Manchester United', game='MUN @ LIV', logo='https://a.espncdn.com/i/teamlogos/soccer/500/132.png', res='won')]
    p.evaluate('betsCall()'); p.go(600); t = p.inner_text('#blist'); ck('corrected, on the line and score shown', 'Lost · corrected' in t and 'On the line: set W or L' in t and 'Final 121-109' in t); ck("no Bayern crest left on a United bet", p.locator('#blist img[src*="/132.png"]').count() == 0); p.screenshot(path=OUT + '/predfix-bets-390.png', full_page=True); ck('My bets fits 390px, no tag cut off', wide(p) <= 390 and p.evaluate("[...document.querySelectorAll('#blist .meta .tag')].every(t=>t.getBoundingClientRect().right<=t.closest('.g').getBoundingClientRect().right-8)"), wide(p)); ck('no script errors', not p.errs, p.errs)
    s = Srv(); p = open_(1280, s, 900); tap_real(p, '#g-1 .go'); p.screenshot(path=OUT + '/predfix-hold-1280.png'); p.click('#g-1 .hold .place[data-s="1"]'); p.go(250); p.screenshot(path=OUT + '/predfix-form-1280.png'); p.click('#g-1 .bfx'); p.click('#tabs [data-t="b"]'); p.click('#cbox summary'); p.go(250); p.select_option('#cgame', '3'); p.click('#csb [data-cs="0"]'); p.go(250); p.screenshot(path=OUT + '/predfix-add-1280.png'); ck('desktop, no errors', not p.errs, p.errs)
    b.close()
print(f'{bad} FAILED' if bad else 'all good'); raise SystemExit(1 if bad else 0)
