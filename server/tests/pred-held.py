"""Predictions for a member who already has a bet (2026-12-31): the EV at 1 and 2 points up, the other side only suggested when both
   bets lock in a profit, "I bought more" and an editable "Bought at". Made-up answers, a real browser.
   python3 server/tests/pred-held.py            (SHOTS=/dir for the pictures)"""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__)); exec(open(HERE + '/pred-bets-page.py', encoding='utf8').read().split('with sync_playwright() as pw:')[0].replace('__file__', repr(HERE + '/pred-bets-page.py')))
mk = lambda id, gid, side, amt, price, **x: dict({'id': id, 'gid': gid, 'side': side, 'amt': amt, 'price': price, 'fair': .5, 'ev': round(.5 / price - 1, 4), 'sport': 'nba', 'game': 'TOR @ HOU', 'name': ['Houston Rockets', 'Toronto Raptors'][side], 'teams': ['Houston Rockets', 'Toronto Raptors'], 'at': T0}, **x)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def open_(w, s, h=844, keep=True, theme=''):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if w < 600 else 1, has_touch=w < 600, timezone_id='America/Sitka'); c.route('**/*', s.handle); p = c.new_page(); p.errs = []; p.on('pageerror', lambda e: p.errs.append(str(e)[:200])); p.clock.install(time=T0 / 1000)
        c.add_init_script("localStorage.setItem('ratebrd_token_v1','%s');" % ('d' * 64) + ("localStorage.setItem('pred_keepbets','1');" if keep else '') + ("localStorage.setItem('rb_ui_v1','{\"theme\":\"%s\"}');" % theme if theme else ''))
        def go(ms):
            for _ in range(0, ms, 250): s.t += 250; p.clock.run_for(250); p.wait_for_timeout(4)
        p.go = go; p.goto(B + '/predictions'); p.wait_for_selector('#g-4'); go(1000); return p
    wide = lambda p: p.evaluate('document.documentElement.scrollWidth'); num = lambda t: [float(x) for x in re.findall(r'([+-]?\d+\.\d)%', t)]
    small = lambda p, q: p.evaluate("q=>[...document.querySelectorAll(q)].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<39.5).map(e=>e.outerHTML.slice(0,60))", q)
    full = lambda p: p.evaluate("VIEW.mode='full';applyView()")
    def shot(p, n, q='#g-1', full_page=False):   # without the tab bar on top of it
        p.add_style_tag(content='.rbtab{display:none!important}'); p.evaluate("q=>{const e=document.querySelector(q);if(e)scrollTo(0,e.getBoundingClientRect().top+scrollY-110)}", q); p.screenshot(path=OUT + '/' + n, full_page=full_page)
    # 1. EV a point or two higher: full view only, same careful slippage as the EV above it.
    s = Srv(); p = open_(390, s); ck('Clean: no extra line', p.locator('#g-1 .evup:visible').count() == 0); full(p); t = p.locator('#g-1 .evup').first.inner_text(); main = num(p.locator('#g-1 .ev').first.inner_text())[0]; up = num(t)
    want = p.evaluate("(()=>{const g=derive(J.games.find(x=>x.id===1)),s=g.sides[0],st=stakeOf(g,s,units(g,s));return [0,1,2].map(n=>Math.round((s.fair/fillAt(g,s.price+n/100,st)-1)*1000)/10)})()")
    ck('EV now, +1 and +2 use one slippage', [main] + up == want and main > up[0] > up[1], (main, up, want)); ck('the line stays on one row', p.evaluate("[...document.querySelectorAll('#list .evup')].every(e=>e.getBoundingClientRect().height<32)") and wide(p) <= 390)
    ck('Custom can turn it on, off to start', p.evaluate("(()=>{VIEW.mode='custom';applyView();const c=document.querySelector('[data-vp=evup]');return !!c&&!c.checked})()")); full(p); shot(p, 'held-evup-390.png', '#g-1'); ck('no script errors', not p.errs, p.errs)
    # 2. Holding Toronto (fair says Houston): Houston isn't suggested, its EV alone is no reason.
    s = Srv(); s.bets = [mk('h1', 1, 1, 1000, .47)]; p = open_(390, s); full(p); g = p.locator('#g-1'); t = g.inner_text()
    ck('other side: said, not suggested', 'You hold the other side' in t and '+EV up to' not in g.locator('.sd').first.inner_text() and g.locator('.sd').first.locator('.ev .u').count() == 0, t[:200]); ck('not marked as a bet to make', 'hot' not in g.get_attribute('class').split()); ck('its EV still shows', num(g.locator('.ev').first.inner_text())[0] > 0)
    g.scroll_into_view_if_needed(); shot(p, 'held-other-390.png', '#g-1'); p.evaluate("chip='_ev';draw()"); ck('not in +EV', p.locator('#g-1').count() == 0 and p.locator('#g-2').count() == 1); p.evaluate("chip='';draw()")
    p.evaluate("location.hash='g=1&s=0&a=500&q=54'"); p.go(500); t = p.inner_text('#alertv'); ck('an alert opened later says so too', 'You hold the other side of this game' in t and 'Betting ladder' not in t and 'on Real →' not in t, t[:300]); shot(p, 'held-alert-390.png', '#alertv')
    # The same bet made at 30%: both together now lock in a profit.
    s = Srv(); s.bets = [mk('h1', 1, 1, 1000, .3)]; p = open_(390, s); full(p); t = p.locator('#g-1 .oth').inner_text(); a = p.evaluate("(()=>{const a=arbOf(BETS[0]);return [Math.round(a.legs[0].stake),Math.round(a.profit),a.profit>0]})()")
    ck('locks in: says how much, by the Arbitrage math', f'{a[0]:,} rax' in t and f'+{a[1]:,} rax' in t and a[2], (t, a)); ck('marked as a bet to make', 'hot' in p.get_attribute('#g-1', 'class').split()); ck('the Arbitrage tab stays hidden', p.locator('#tabs [data-t="r"]:visible').count() == 0 and p.locator('.arb:visible').count() == 0); shot(p, 'held-lock-390.png', '#g-1')
    p.click('#g-1 .sd .place[data-s="0"]'); p.go(250); ck('the form fills in that size', p.input_value('#list form.bf [name=amt]') == str(a[0])); p.click('#list .bfx')
    s = Srv(); s.bets = [mk('h1', 1, 1, 1000, .47), mk('h2', 1, 0, 1000, .5)]; p = open_(390, s); ck('both held: neither side is pushed', p.inner_text('#g-1').count('You hold both sides') == 2 and 'hot' not in p.get_attribute('#g-1', 'class').split())
    s = Srv(); s.bets = [mk('h1', 1, 0, 50, .5)]; p = open_(390, s); ck('the side you hold works as before', p.locator('#g-1 .oth').count() == 1 and p.locator('#g-1 .sd').first.locator('.ev .u').count() == 1)
    # 3. My bets.
    for w in (390, 1200):
        s = Srv(); s.bets = [mk('b1', 1, 0, 1000, .524), mk('b2', 2, 0, 500, .41, name='Philadelphia 76ers', game='PHI @ PHX'), mk('b3', 2, 1, 600, .6, name='Phoenix Suns', game='PHI @ PHX'), mk('b4', 99, 0, 800, .5, res='won', name='Miami Heat', game='MIA @ ORL')]; p = open_(w, s, keep=False); p.click('#tabs [data-t="b"]'); p.go(500)
        ck(f'{w}: a box and a button on each open bet, none on a settled one', p.locator('[data-at]').count() == 3 and p.locator('[data-more]').count() == 3); ck(f'{w}: fits', wide(p) <= w and (w > 600 or not small(p, '[data-at], [data-more]')), (wide(p), small(p, '[data-at], [data-more]'))); shot(p, f'held-bets-{w}.png', '#blist', full_page=True)
        n = len(s.posts); p.fill('[data-at=b1]', '0'); p.press('[data-at=b1]', 'Tab'); p.go(250); ck(f'{w}: 0% is refused', len(s.posts) == n and p.input_value('[data-at=b1]') == '52.4'); p.fill('[data-at=b1]', '50.5'); p.press('[data-at=b1]', 'Tab'); p.go(500); ck(f'{w}: a new percent is saved once', s.posts[n:] == [{'set': {'id': 'b1', 'price': .505}}], s.posts[n:])
        p.evaluate("document.activeElement.blur();document.querySelector('[data-more=b1]').scrollIntoView({block:'center'})"); p.go(500)   # the tab bar comes back once the keyboard closes
        p.locator('[data-more=b1]').click(); p.go(250); ck(f'{w}: opens at Real\'s price now', p.input_value('.moref [name=pct]') == '52'); p.fill('.moref [name=amt]', '400'); p.go(250); ck(f'{w}: payout fills in', p.input_value('.moref [name=pay]') == str(round(400 / .524)), p.input_value('.moref [name=pay]')); ck(f'{w}: form fits', wide(p) <= w and (w > 600 or not small(p, '.moref input, .moref button'))); shot(p, f'held-more-{w}.png', '#blist', full_page=True)
        p.go(61000); ck(f'{w}: a refresh leaves it alone', p.input_value('.moref [name=amt]') == '400'); s.fail = True; p.click('.moref [type=submit]'); p.go(500); ck(f'{w}: not saved: what you typed stays', p.input_value('.moref [name=amt]') == '400' and 'try again' in p.inner_text('.moref')); s.fail = False; p.click('.moref [type=submit]'); p.go(500); m = s.posts[-1].get('more') or {}
        ck(f'{w}: sent as more on that bet', m.get('id') == 'b1' and m.get('amt') == 400 and m.get('price') == .52 and m.get('fill') == .524 and abs(m.get('fair') - .6) < 1e-6 and p.locator('.moref').count() == 0, m); ck(f'{w}: no script errors', not p.errs, p.errs)
    s = Srv(); s.bets = [mk('h1', 1, 1, 1000, .47), mk('h3', 3, 1, 900, .3, game='SJS @ NYR', sport='nhl', name='New York Rangers')]; p = open_(1200, s, 1000); full(p); shot(p, 'held-cards-1200.png', '#g-1')
    s = Srv(); s.bets = [mk('h1', 1, 1, 1000, .47), mk('h3', 2, 1, 900, .3, game='PHI @ PHX')]; p = open_(390, s, 1500, theme='light'); full(p); shot(p, 'held-light-390.png', '#g-1'); s.bets = [mk('b1', 1, 0, 1000, .524)]; p.evaluate('betsCall()'); p.click('#tabs [data-t="b"]'); p.go(300); p.click('[data-more=b1]'); p.go(250); shot(p, 'held-light-bets-390.png', '#blist')
    b.close()
print(f'{bad} FAILED' if bad else 'all good'); raise SystemExit(1 if bad else 0)
