/* My Analytics: data. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig } from './charts.js';
import { D, h1, P1, btn, noCards } from './kit.js';
import { txList } from './s-tx.js';
import { openSheet, how } from './s-swaps.js';
import { rebuilt } from './s-tx.js';
const { facts, tiles, lead, fold, table, box, sheet, go, page, sg, pc, dt, when, span, api, toast, LS, $ } = A;
/* ---------- Your data (the section is still #data). Collecting from Real is off for good. ---------- */
const SRC = {
    ledger: ['Rax history', 'Every rax in and out. All the money figures come from here.'],
    predictions: ['Predictions', 'Kept only so your balance adds up.'],
    offers_in: ['Offers you accepted', 'Who bought, and which card'],
    offers_out: ['Offers they accepted', 'Who sold, and which card'],
    listings: ['Your closed auctions', ''],
    bids: ['Auctions you bid on', 'Won and lost'],
    pass_earnings: ['Pass earnings by day', 'Real only showed the last two days at a time'],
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
    const newer = h('<div></div>'),
      col = h('<div></div>'),
      B = async (op, b, t) => {
        try {
          await api(op, b || {});
          toast(t);
          refresh();
        } catch (e) {
          toast(e.message, 1);
        }
      };
    let seen = '';
    const paint = s => {
        const z = s.share || {},
          opened = z.opens ? `Opened ${N(z.opens)} time${z.opens === 1 ? '' : 's'}, last ${ago(z.last)}.` : 'Not opened yet.',
          built = s.built && s.built.at > X.v0,
          errText = s.err && s.now - s.err.at < 86400000 ? `Last problem, ${ago(s.err.at)}: ${s.err.e}` : '',
          /* only redraw when something on screen changes, so a focused button stays put */
          sig = JSON.stringify([z.off, opened, built, errText, s.off, s.state, s.packs, s.files]);
        if (sig === seen) return;
        seen = sig;
        newer.replaceChildren();
        if (built) {
          const n = h('<p class="nt"><span>New figures are ready. </span></p>');
          n.append(btn('Show them', () => A.reload()));
          newer.append(n);
        }
        live.replaceChildren(
          h(
            `<div><p class="dst"><b>${z.off ? 'Off' : 'On'}</b> ${z.off ? 'Nobody can open it.' : opened}</p><p class="mu">Whoever has the link sees your stats, but not your notes, who you traded with, or this section. Rax you bought just says "Other rax".</p></div>`,
          ),
          box(
            'btnr',
            btn(z.off ? 'Turn the link on' : 'Turn the link off', () =>
              B('share', { on: z.off ? 1 : 0 }, z.off ? 'The link works again' : 'The link is off'),
            ),
          ),
        );
        col.replaceChildren(
          h(
            `<p class="mu">${s.off ? 'Collecting from Real is turned off. Nothing new is read, and everything already saved stays here.' : 'Collecting from Real is on.'}</p>`,
          ),
        );
        if (!s.off)
          col.append(
            box(
              'btnr',
              btn('Sync now', () => B('sync', {}, 'Sync asked for. It starts within a minute.'), 'pri'),
              s.state.pause ? btn('Resume', () => B('pause', { on: 0 }, 'Resumed')) : btn('Pause', () => B('pause', { on: 1 }, 'Paused')),
              btn('Retry failed', () => B('retry', {}, 'Failed reads will be tried again.')),
            ),
          );
        if (s.packs.n)
          col.append(
            h(`<p class="mu">${N(s.packs.r || 0)} of ${N(s.packs.n)} pack lists were read${s.packs.f ? `. ${N(s.packs.f)} didn't load` : ''}.</p>`),
          );
        if (errText) col.append(h(`<p class="mu">${esc(errText)}</p>`));
        bk.replaceChildren(
          ...(s.files.length
            ? s.files.map(f => {
                const e = h(
                  `<div class="rl"><span>${f.f.startsWith('auto') ? 'Automatic, ' + dt(X.dayOf(f.at)) : f.f.startsWith('before') ? 'Before the last restore' : 'Made by you, ' + when(f.at)}<small>${mb(f.bytes)}</small></span></div>`,
                );
                const b = btn('Download', () => dl(f.f));
                b.setAttribute('aria-label', 'Download the copy from ' + when(f.at));
                e.append(b);
                return e;
              })
            : [h('<p class="nil">No copies yet.</p>')]),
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
    const changes = () => {
      const au = h('<div><div class="wait sm"><i></i></div></div>');
      api('audit').then(
        j => {
          au.replaceChildren(
            j.list.length
              ? table(
                  'au',
                  [
                    { k: 'w', n: 'What', l: 1, f: a => esc(a.what[0].toUpperCase() + a.what.slice(1)) },
                    { k: 'a', n: 'When', l: 1, f: a => (A.PH.matches ? `<small>${when(a.at)}</small>` : when(a.at)), m: 1, pl: '' },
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
      return au;
    };
    const led = q.src.find(s => s.n === 'ledger') || {},
      bal = q.balance != null ? q.balance - q.ledSum : null,
      noList = noCards(),
      okAt = Math.max(0, ...q.src.map(s => s.ok || 0)),
      newest = X.n ? X.at[X.n - 1] : 0,
      adds = Math.abs(r.diff) < 1,
      out = X.open.filter(o => o.dir === 'out'),
      inn = X.open.filter(o => o.dir === 'in');
    const sums = () => [
      h(`<p class="mu">Every rax you spent, less what you got from sales, has to be on a player or on the short list of what isn't.</p>`),
      h(
        `<div class="tw"><table class="tb rcn drc"><tbody><tr><td class="l">Spent</td><td>${N(r.spend)}</td></tr><tr><td class="l">Less sales</td><td>−${N(r.sales)}</td></tr><tr class="tot"><td class="l">Net cost</td><td>${N(r.net)}</td></tr><tr><td class="l">On players</td><td>${N(r.onPlayers)}</td></tr><tr><td class="l">Packs with no card list</td><td>${N(r.off.packUnread)}</td></tr><tr><td class="l">Listing fees</td><td>${N(r.off.fee)}</td></tr><tr><td class="l">Trades and cards with no player on record</td><td>${N(r.off.noPlayer + r.off.other)}</td></tr><tr class="tot"><td class="l">Left over</td><td class="${adds ? 'up' : 'dn'}">${adds ? '0, it adds up' : sg(r.diff)}</td></tr></tbody></table></div>`,
      ),
      /* the gap only means something once the whole ledger and the predictions were read */
      q.balance != null && led.done && (q.src.find(s => s.n === 'predictions') || {}).done
        ? h(
            `<div><h3 class="dh">Your balance</h3><div class="tw"><table class="tb rcn drc"><tbody><tr><td class="l">Balance on Real when last read</td><td>${N(q.balance)}</td></tr><tr><td class="l">Every saved rax added up, predictions included</td><td>${N(q.ledSum)}</td></tr><tr class="tot"><td class="l">Gap the records don't explain</td><td>${sg(bal)}</td></tr></tbody></table></div></div>`,
          )
        : null,
    ];
    const complete = () =>
      facts([
        ['Records in your history', N(X.n), {}],
        [
          'Records with a known kind',
          pc((cl / Math.max(1, X.n)) * 100, 1),
          {
            go: un.length ? () => sheet('Kind not known', txList(un.slice().reverse(), { h: 500 })) : null,
            s: un.length ? N(un.length) + ' to look at' : '',
          },
        ],
        ['Spending traced to players', pc(known, 1), { ex: 'alloc' }],
        ['Pass earnings with a real date', pe ? pc((q.earnActual / pe) * 100, 1) : '–', { s: 'the days of the rest are worked out' }],
        ['Packs with no card list', N(noList), { s: noList ? 'left out of pack results' : '' }],
        ['Trades missing a player', N(thin), {}],
        [
          'Matches to review',
          N(may),
          {
            go: may
              ? () => {
                  LS.set('swf', 'review');
                  go('swaps');
                }
              : null,
          },
        ],
        ['Cards given with nothing back', N(out.length), { go: out.length ? () => openSheet(out) : null }],
        ['Cards received with nothing back', N(inn.length), { go: inn.length ? () => openSheet(inn) : null }],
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
      ]);
    const backups = () => [
      h('<p class="mu">A copy is made every day and the last three are kept. Download one now and then to keep it somewhere else.</p>'),
      box(
        'btnr',
        btn(
          'Make a copy now',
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
        btn('Restore from a file', () => fi.click()),
        fi,
      ),
      bk,
      h('<h3 class="dh">Recalculate</h3>'),
      h('<p class="mu">Works every figure out again from the saved records. Nothing is read from Real.</p>'),
      box(
        'btnr',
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
      ),
    ];
    const state = s => (s.err ? '<span class="wr">Had a problem</span>' : s.done ? '<span class="up">Complete</span>' : 'Stopped partway');
    const collected = () => [
      col,
      h('<h3 class="dh">Sources</h3>'),
      table(
        'src',
        [
          {
            k: 'n',
            n: 'Source',
            l: 1,
            f: s => `<span><b>${SRC[s.n][0]}</b>${SRC[s.n][1] ? `<small class="blk">${SRC[s.n][1]}</small>` : ''}</span>`,
          },
          { k: 's', n: 'Records', f: s => N(s.added || s.seen) },
          { k: 'o', n: 'Back to', f: s => (s.old ? dt(X.dayOf(s.old)) : '–'), hide: 1 },
          { k: 'd', n: 'State', f: state, m: 1, pl: '' },
        ],
        q.src.filter(s => SRC[s.n] && (s.added || s.seen)),
        {},
      ),
      h('<h3 class="dh">Packs by sport and season</h3>'),
      table(
        'pks',
        [
          { k: 'n', n: 'Season', l: 1, f: s => esc(s.nm), v: s => s.nm },
          { k: 's', n: 'Packs', f: s => N(s.added), v: s => s.added, m: 1 },
          { k: 'o', n: 'From', f: s => (s.old ? dt(X.dayOf(s.old)) : '–'), v: s => s.old, hide: 1 },
          /* On a phone only a list that isn't complete says so. */
          { k: 'd', n: 'State', f: s => (A.PH.matches && s.done && !s.err ? '' : state(s)), pl: '' },
        ],
        packs,
        { sort: 's', pn: 6, nil: 'No pack lists were saved.' },
      ),
      facts([
        ['Items saved from Real, cards included', N(q.src.reduce((a, s) => a + (s.added || 0), 0) + q.cards), {}],
        ['Repeats skipped', N(dup), {}],
        q.size ? ['Space used on the server', mb(q.size), {}] : null,
        q.disk ? ['Free on the server', mb(q.disk[0]), { s: 'of ' + mb(q.disk[1]) }] : null,
      ]),
    ];
    const fAdds = fold('data_adds', 'Does it all add up?', sums, { note: adds ? 'Yes, to the rax' : `No, ${sg(r.diff)} left over` });
    return [
      h1('Your data'),
      lead(
        `Your history from <b>${led.old ? dt(X.dayOf(led.old)) : 'the start'}</b> to <b>${newest ? dt(X.dayOf(newest)) : 'today'}</b> is saved, ${adds ? 'and the spending adds up to the rax.' : `but <b class="dn">${N(Math.abs(r.diff))} rax</b> of spending doesn't add up.`}`,
      ),
      newer,
      tiles([
        ['History starts', led.old ? dt(X.dayOf(led.old)) : '–', {}],
        ['Last updated', okAt ? dt(X.dayOf(okAt), 0) : '–', { s: okAt ? ago(okAt) : '' }],
        [
          'Packs with a card list',
          q.ledPacks ? pc((1 - noList / q.ledPacks) * 100, noList ? 1 : 0) : '–',
          { s: noList ? `${N(noList)} have none` : '' },
        ],
        [
          'Spending adds up',
          adds ? 'Yes' : 'No',
          {
            c: adds ? 'up' : 'dn',
            s: 'see the sums',
            go: () => {
              fAdds.open = true;
              fAdds.scrollIntoView({ block: 'start' });
              $('summary', fAdds).focus({ preventScroll: true });
            },
          },
        ],
      ]),
      fig('View-only link', '', live),
      box(
        'folds',
        fAdds,
        fold('data_full', 'How complete it is', complete, { note: 'What is known, missing or waiting for review' }),
        fold('data_bk', 'Backups and recalculating', backups, { note: 'Daily copies, restore a file, work figures out again' }),
        fold('data_chg', "What you've changed", changes, { note: 'Your corrections, matches and settings' }),
        fold(
          'data_match',
          'Matching rules',
          () => [
            h(`<p class="mu">Offers within ${X.rules.window} minutes of each other are matched into swaps.</p>`),
            box('btnr', btn('How it works', how)),
          ],
          { note: 'How swaps and 160s are paired' },
        ),
        fold('data_how', 'How it was collected', collected, { note: 'Sources, pack lists and storage' }),
      ),
    ];
  },
  { nobar: 1 },
);
