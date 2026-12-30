/* My Analytics: data. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig } from './charts.js';
import { D, h1, P1, H2, btn } from './kit.js';
import { txList } from './s-tx.js';
import { openSheet, how } from './s-swaps.js';
import { rebuilt } from './s-tx.js';
const { facts, table, row, box, sheet, go, page, sg, pc, dt, when, clock, span, api, toast, LS, $ } = A;
/* ---------- Data & Sync ---------- */
const SRC = {
    ledger: ['Rax ledger', 'Every rax in and out. All the money figures come from here.'],
    predictions: ['Predictions', 'Kept only so your balance adds up.'],
    offers_in: ['Offers you accepted', 'Who bought, and which card'],
    offers_out: ['Offers they accepted', 'Who sold, and which card'],
    listings: ['Your closed auctions', ''],
    bids: ['Auctions you bid on', 'Won and lost'],
    pass_earnings: ['Pass earnings by day', 'Real shows only the last two days, so this grows from your first sync'],
    passes: ['Your passes', ''],
    otd_calendar: ['On This Day calendar', ''],
  },
  mb = b => (b == null ? '–' : b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB'),
  ago = t => (!t ? 'never' : Date.now() - t < 90000 ? 'just now' : span(Date.now() - t) + ' ago');
let poll;
page(
  'data',
  () => {
    const X = D(),
      q = X.q,
      live = h('<div class="lv"><div class="wait sm"><i></i></div></div>'),
      r = X.recon,
      cl = X.tx.ty.reduce((a, t, i) => a + (X.TY[t] === 'other_in' || X.TY[t] === 'other_out' ? 0 : 1), 0),
      known = r.spend ? ((r.spend - r.off.packUnread - r.off.noPlayer - Math.max(0, r.off.other)) / r.spend) * 100 : null,
      pe = X.passes.reduce((a, p) => a + (p.earned || 0), 0),
      thin = X.id.reduce((a, _, i) => a + (/^(buy|sell)_/.test(X.TY[X.ty[i]]) && P1(i) < 0 && X.t[i] < 0 ? 1 : 0), 0),
      un = X.ty
        .map((t, i) => [t, i])
        .filter(([t]) => X.TY[t] === 'other_in' || X.TY[t] === 'other_out')
        .map(z => z[1]),
      may = X.groups.filter(g => g.conf === 1).length,
      packs = q.src
        .filter(s => s.n.startsWith('packs:'))
        .filter(s => s.seen)
        .map(s => {
          const [, sp, y] = s.n.split(':');
          return { ...s, sp, y: +y, nm: `${C.seasonName(sp, +y)} ${C.SPN[sp] || sp}` };
        }),
      dup = q.src.reduce((a, s) => a + (s.dup || 0), 0);
    const paint = s => {
        const st = s.state,
          hold = st.hold > s.now,
          bf = s.src.filter(z => !z.done && !z.name.startsWith('packs:')),
          run = s.tick && s.now - s.tick.at < 180000,
          B = async (op, b, t) => {
            try {
              await api(op, b || {});
              toast(t);
              refresh();
            } catch (e) {
              toast(e.message, 1);
            }
          },
          el = h(
            `<div><p class="lvs ${s.off || st.pause ? 'wr' : hold ? 'wr' : bf.length || s.packs.n > (s.packs.r || 0) ? 'on' : 'ok'}"><i></i><span><b>${s.off ? 'Collecting is turned off' : st.pause ? 'Paused' : hold ? `Resting until ${clock(st.hold)}` : bf.length ? 'Importing your history' : s.packs.n > (s.packs.r || 0) ? 'Reading what was in each pack' : 'Up to date'}</b><small>${s.off ? 'Nothing new is read from Real. Everything already saved stays here.' : hold ? 'Real asked it to slow down. It carries on by itself.' : run ? `Last ran ${ago(s.tick.at)}, ${N(s.tick.reqs)} pages read` : st.pause ? '' : "Waiting its turn. It shares your account with the site's own collecting and gives way to it."}</small></span></p><div class="btnr"></div><div class="pgs"></div></div>`,
          ),
          pg = $('.pgs', el),
          bar1 = (n, v, t, sub) =>
            pg.append(
              h(
                `<div><span>${n}<b>${t ? pc(Math.min(100, (v / t) * 100), v / t > 0.99 && v < t ? 1 : 0) : N(v)}</b></span><i style="--w:${t ? Math.min(100, (v / t) * 100) : 100}%"></i><small>${sub}</small></div>`,
              ),
            );
        const L = s.src.find(z => z.name === 'ledger');
        if (L && !L.done) bar1('Rax ledger', L.seen, 0, `${N(s.led.n)} records, back to ${s.led.a ? dt(X.dayOf(s.led.a)) : '–'}`);
        if (s.packs.n)
          bar1(
            'Packs with their cards',
            s.packs.r || 0,
            s.packs.n,
            `${N(s.packs.r || 0)} of ${N(s.packs.n)}${s.packs.f ? `, ${N(s.packs.f)} didn't load` : ''}`,
          );
        for (const z of bf)
          if (z.name !== 'ledger' && SRC[z.name])
            bar1(SRC[z.name][0], z.seen, 0, `${N(z.seen)} so far${z.oldest ? ', back to ' + dt(X.dayOf(z.oldest)) : ''}`);
        if (!s.off)
          $('.btnr', el).append(
            btn('Sync now', () => B('sync', {}, 'Sync asked for. It starts within a minute.'), 'pri'),
            st.pause
              ? btn(bf.length ? 'Resume import' : 'Resume', () => B('pause', { on: 0 }, 'Resumed'))
              : btn('Pause', () => B('pause', { on: 1 }, 'Paused')),
            btn('Retry failed', () => B('retry', {}, 'Failed reads will be tried again.')),
          );
        $('.btnr', el).append(
          btn('Recalculate', async e => {
            const b = e.target;
            b.disabled = true;
            b.textContent = 'Working…';
            try {
              await api('rebuild', {});
              await A.reload();
              toast('Worked out again');
            } catch (x2) {
              toast(x2.message, 1);
              b.disabled = false;
              b.textContent = 'Recalculate';
            }
          }),
        );
        live.replaceChildren(el);
        {
          const z = s.share || {},
            w = h(
              `<p class="mu">View-only link: <b>${z.off ? 'off' : 'on'}</b>. ${z.opens ? `Opened ${N(z.opens)} time${z.opens === 1 ? '' : 's'}, last ${ago(z.last)}.` : 'Not opened yet.'} Whoever has it sees your stats, but not your notes, who you traded with, or this section. Rax you bought just says "Other rax". </p>`,
            );
          w.append(
            btn(z.off ? 'Turn the link on' : 'Turn the link off', () =>
              B('share', { on: z.off ? 1 : 0 }, z.off ? 'The link works again' : 'The link is off'),
            ),
          );
          el.append(w);
        }
        if (s.err && s.now - s.err.at < 86400000) el.append(h(`<p class="mu">Last problem, ${ago(s.err.at)}: ${esc(s.err.e)}</p>`));
        if (s.built && s.built.at > X.v0) {
          const n = h('<p class="nt"><span>New figures are ready. </span></p>');
          n.append(btn('Show them', () => A.reload()));
          el.prepend(n);
        }
        bk.replaceChildren(
          ...s.files
            .map(f =>
              h(
                `<div class="rl"><span>${f.f.startsWith('auto') ? 'Automatic, ' + dt(X.dayOf(f.at)) : f.f.startsWith('before') ? 'Before the last restore' : 'Made by you, ' + when(f.at)}<small>${mb(f.bytes)}</small></span></div>`,
              ),
            )
            .map((e, i) => {
              e.append(btn('Download', () => dl(s.files[i].f)));
              return e;
            }),
        );
      },
      refresh = () =>
        api('status').then(paint, e => {
          live.innerHTML = `<p class="nil">${esc(e.message)}</p>`;
        }),
      bk = h('<div></div>'),
      dl = async f => {
        try {
          const r2 = await fetch('/api/mine?op=file&n=' + encodeURIComponent(f), {
            headers: { 'x-rb-token': localStorage.getItem('ratebrd_token_v1') || '' },
            cache: 'no-store',
          });
          if (!r2.ok) throw new Error("Couldn't download it.");
          const a = document.createElement('a');
          a.href = URL.createObjectURL(await r2.blob());
          a.download = 'my-analytics-' + f;
          a.click();
        } catch (e) {
          toast(e.message, 1);
        }
      };
    refresh();
    clearInterval(poll);
    poll = setInterval(() => {
      if (!live.isConnected) return clearInterval(poll);
      if (!document.hidden) refresh();
    }, 15000);
    const fi = h('<input type="file" accept=".gz,application/gzip" hidden>');
    fi.onchange = async () => {
      const f = fi.files[0];
      fi.value = '';
      if (!f) return;
      toast('Checking the file…');
      try {
        const c = await api('checkfile', f);
        const d = sheet(
          'Restore this backup?',
          `<p>Made ${when(c.at)}. It holds ${N(Object.values(c.rows).reduce((a, v) => a + v, 0))} rows.</p><p>Records you're missing are added and your saved corrections and notes are put back. Nothing already imported is deleted, and a copy of today's data is made first.</p>`,
          {
            foot: [
              btn('Cancel', () => d.close()),
              btn(
                'Restore',
                async () => {
                  d.close();
                  toast('Restoring…');
                  try {
                    await api('restore', f);
                    toast('Restored. Working everything out again.');
                    rebuilt();
                  } catch (e) {
                    toast(e.message, 1);
                  }
                },
                'pri',
              ),
            ],
          },
        );
      } catch (e) {
        toast(e.message, 1);
      }
    };
    const au = h('<div><div class="wait sm"><i></i></div></div>');
    api('audit').then(
      j => {
        au.replaceChildren(
          j.list.length
            ? table(
                'au',
                [
                  { k: 'a', n: 'When', l: 1, f: a => when(a.at) },
                  { k: 'w', n: 'What', l: 1, f: a => esc(a.what) },
                  { k: 'k', n: 'Record', l: 1, f: a => `<code>${esc(a.k || '')}</code>`, hide: 1 },
                  { k: 'o', n: 'From', l: 1, f: a => esc(X.types[a.old] || a.old || '–') },
                  { k: 'n', n: 'To', l: 1, f: a => esc(X.types[a.new] || a.new || '–') },
                ],
                j.list,
                { n: 10 },
              )
            : h('<p class="nil">You haven\'t changed anything.</p>'),
        );
      },
      () => {
        au.innerHTML = '<p class="nil">Couldn\'t load.</p>';
      },
    );
    const bal = q.balance != null ? q.balance - q.ledSum : null,
      need = q.ledPacks > q.packRead ? (q.ledPacks - q.packRead) * 1400 : 0,
      led = q.src.find(s => s.n === 'ledger') || {};
    return [
      h1('Data & Sync', "What's been imported from Real, how complete it is, and how the money adds up"),
      live,
      row(
        box(
          'col',
          H2('Coverage'),
          facts([
            ['Records', N(q.src.reduce((a, s) => a + (s.added || 0), 0) + q.cards), { s: `${N(X.n)} in your history` }],
            ['From', led.old ? dt(X.dayOf(led.old)) : '–', { s: led.done ? 'the very first rax' : 'still going back' }],
            ['Last good sync', led.ok ? ago(led.ok) : 'not finished yet', {}],
            ['Repeats skipped', N(dup), {}],
            [
              'Quiet spells over 4 days',
              N(q.gaps.length),
              {
                go: q.gaps.length
                  ? () =>
                      sheet(
                        'Quiet spells',
                        `<p>No rax moved at all in these stretches. Usually that means you were away.</p>${q.gaps
                          .slice()
                          .reverse()
                          .map(g => `<div class="rl"><span>${when(g[0])}<small>to ${when(g[1])}</small></span><b>${span(g[1] - g[0])}</b></div>`)
                          .join('')}`,
                      )
                  : null,
              },
            ],
          ]),
        ),
        box(
          'col',
          H2('Quality'),
          facts([
            [
              'Records classified',
              pc((cl / Math.max(1, X.n)) * 100, 1),
              {
                go: un.length
                  ? () => {
                      const d = sheet('Not classified', txList(un.slice().reverse(), { h: 500 }));
                      void d;
                    }
                  : null,
                s: un.length ? N(un.length) + ' to look at' : '',
              },
            ],
            ['Spending with a known cost', pc(known, 1), { ex: 'alloc' }],
            ['Earnings seen day by day', pe ? pc((q.earnActual / pe) * 100, 1) : '–', { s: "every lifetime total is Real's own" }],
            ['Trades missing a player', N(thin), { s: 'filled in as offers and auctions import' }],
            [
              'Matches to review',
              N(may),
              {
                go: () => {
                  LS.set('swf', 'review');
                  go('swaps');
                },
              },
            ],
            ['Given with nothing back', N(X.open.filter(o => o.dir === 'out').length), { go: () => openSheet(X.open.filter(o => o.dir === 'out')) }],
            ['Received with nothing back', N(X.open.filter(o => o.dir === 'in').length), { go: () => openSheet(X.open.filter(o => o.dir === 'in')) }],
          ]),
        ),
        box(
          'col',
          H2('Storage'),
          facts([
            ['Used', mb(q.size), { s: "its own file, apart from the site's" }],
            ['Still to come', need ? 'about ' + mb(need) : 'nothing', {}],
            ['Free on the server', q.disk ? mb(q.disk[0]) : '–', { s: q.disk ? 'of ' + mb(q.disk[1]) : '' }],
          ]),
        ),
      ),
      fig(
        'Does it all add up?',
        "Every rax you spent has to be somewhere: on a player, or on the list of what isn't.",
        h(
          `<div class="tw"><table class="tb rcn"><tbody><tr><td class="l">Spent</td><td>${N(r.spend)}</td></tr><tr><td class="l">Less sales</td><td>−${N(r.sales)}</td></tr><tr class="tot"><td class="l">Net cost</td><td>${N(r.net)}</td></tr><tr><td class="l">Sitting on players</td><td>${N(r.onPlayers)}</td></tr><tr><td class="l">Packs whose cards aren't read yet</td><td>${N(r.off.packUnread)}</td></tr><tr><td class="l">Listing fees</td><td>${N(r.off.fee)}</td></tr><tr><td class="l">Trades and cards with no player on record</td><td>${N(r.off.noPlayer + r.off.other)}</td></tr><tr class="tot"><td class="l">Difference</td><td class="${Math.abs(r.diff) < 1 ? 'up' : 'dn'}">${Math.abs(r.diff) < 1 ? '0, it all adds up' : sg(r.diff)}</td></tr>${q.balance != null ? `<tr><td class="l">Your balance on Real</td><td>${N(q.balance)}</td></tr><tr><td class="l">All imported rax added up, predictions included</td><td>${N(q.ledSum)}</td></tr><tr><td class="l">Not explained yet</td><td>${led.done && (q.src.find(s => s.n === 'predictions') || {}).done ? sg(bal) : 'Waiting for the full history'}</td></tr>` : ''}</tbody></table></div>`,
        ),
      ),
      row(
        fig(
          'Sources',
          '',
          table(
            'src',
            [
              { k: 'n', n: 'Source', l: 1, f: s => `<b>${SRC[s.n][0]}</b><small class="blk">${SRC[s.n][1]}</small>` },
              { k: 's', n: 'Records', f: s => N(s.added || s.seen) },
              { k: 'o', n: 'Back to', f: s => (s.old ? dt(X.dayOf(s.old)) : '–'), hide: 1 },
              {
                k: 'd',
                n: 'State',
                f: s =>
                  s.err ? `<span class="wr" title="${esc(s.err)}">Trying again</span>` : s.done ? '<span class="up">Complete</span>' : 'Importing',
              },
            ],
            q.src.filter(s => SRC[s.n]),
            {},
          ),
        ),
        fig(
          'Packs by sport and season',
          '',
          table(
            'pks',
            [
              { k: 'n', n: 'Season', l: 1, f: s => esc(s.nm), v: s => s.nm },
              { k: 's', n: 'Packs', f: s => N(s.added), v: s => s.added },
              { k: 'o', n: 'From', f: s => (s.old ? dt(X.dayOf(s.old)) : '–'), v: s => s.old, hide: 1 },
              { k: 'd', n: 'State', f: s => (s.done ? '<span class="up">Complete</span>' : 'Importing') },
            ],
            packs,
            { sort: 's', nil: 'Pack lists start after the ledger, offers and auctions.' },
          ),
        ),
      ),
      row(
        fig(
          'Backups',
          'A full copy is kept every day, for three days',
          box(
            '',
            box(
              'btnr',
              btn(
                'Make one now',
                async e => {
                  const b = e.target;
                  b.disabled = true;
                  try {
                    await api('backup', {});
                    toast('Backup ready');
                  } catch (x2) {
                    toast(x2.message, 1);
                  }
                  b.disabled = false;
                  refresh();
                },
                'pri',
              ),
              btn('Import or restore a backup', () => fi.click()),
              fi,
            ),
            bk,
          ),
        ),
        fig("What you've changed", '', au),
      ),
      fig('Matching', `Offers are matched within ${X.rules.window} minutes`, btn('Rules and window', how)),
    ];
  },
  { nobar: 1 },
);
