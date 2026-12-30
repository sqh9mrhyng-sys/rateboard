/* My Analytics charts. Every chart: one scale, a tooltip on touch or mouse, a table of the same numbers, full screen, and
   (where it makes sense) a tap through to the records behind it. */
export const N = v => (v == null || !isFinite(v) ? '–' : (Math.round(v) || 0).toLocaleString('en-US').replace('-', '−')),
  K0 = v => {
    const a = Math.abs(v);
    return a >= 1e6
      ? (v / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M'
      : a >= 1e4
        ? Math.round(v / 1e3) + 'k'
        : a >= 1e3
          ? (v / 1e3).toFixed(1).replace('.0', '') + 'k'
          : String(Math.round(v * 10) / 10);
  },
  K = v => K0(v).replace('-', '−');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const h = html => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const S = 'http://www.w3.org/2000/svg',
  mk = (n, a, p) => {
    const e = document.createElementNS(S, n);
    for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]);
    if (p) p.appendChild(e);
    return e;
  };
function nice(lo, hi, n = 4) {
  if (lo === hi) {
    hi = lo + 1;
  }
  const raw = (hi - lo) / n,
    p = Math.pow(10, Math.floor(Math.log10(raw))),
    m = raw / p,
    st = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p,
    a = Math.floor(lo / st) * st,
    b = Math.ceil(hi / st) * st,
    t = [];
  for (let v = a; v <= b + st / 2; v += st) t.push(Math.abs(v) < st / 1e6 ? 0 : v);
  return { a, b, t };
}
/* The full screen chart lies on its side on a phone held upright: along it is down the screen. */
const turned = () => (matchMedia('(orientation: portrait) and (max-width: 700px)').matches ? document.querySelector('dialog.full[open] .fw') : null),
  /* Where a touch is on a chart drawn w wide, measured the way it was drawn. */
  spot = (e, g, w) => {
    const b = g.getBoundingClientRect(),
      t = turned(),
      sc = (t ? b.height : b.width) / w || 1;
    return t ? [(e.clientY - b.top) / sc, (b.right - e.clientX) / sc] : [(e.clientX - b.left) / sc, (e.clientY - b.top) / sc];
  };
let tip;
export function showTip(html, x, y) {
  tip = tip || document.body.appendChild(h('<div id="tip" role="status"></div>'));
  const t = turned();
  (document.fullscreenElement || t || document.querySelector('dialog.full[open]') || document.body).appendChild(tip);
  tip.innerHTML = html;
  tip.hidden = false;
  if (t) [x, y] = [y, innerWidth - x];
  const w = tip.offsetWidth,
    hh = tip.offsetHeight,
    W = t ? innerHeight : innerWidth,
    H = t ? innerWidth : innerHeight;
  tip.style.left = Math.max(6, Math.min(W - w - 6, x + (x > W / 2 ? -w - 14 : 14))) + 'px';
  tip.style.top = Math.max(6, Math.min(H - hh - 6, y - hh - 12 < 6 ? y + 16 : y - hh - 12)) + 'px';
}
export const hideTip = () => {
  if (tip) tip.hidden = true;
};
/* A finger leaves the figures up, to read once it's lifted. A scroll or a touch anywhere else puts them away. */
let held = null;
const hold = (e, g, end) => {
    if (e.pointerType !== 'touch') return;
    if (held && held.g !== g) held.end();
    held = { g, end };
  },
  letGo = () => {
    if (held) held.end();
    held = null;
    hideTip();
  },
  AGAIN = matchMedia('(hover: hover)').matches ? 'Click for the records' : 'Tap again for the records';
addEventListener('scroll', letGo, { passive: true, capture: true });
addEventListener(
  'pointerdown',
  e => {
    if (held && !held.g.contains(e.target)) letGo();
  },
  true,
);
const ro = new ResizeObserver(l => {
  for (const e of l) {
    const el = e.target,
      w = Math.round(e.contentRect.width);
    if (w && el._w !== w) {
      el._w = w;
      el._draw(w);
    }
  }
});
const live = (el, draw) => {
  el._draw = draw;
  ro.observe(el);
  return el;
};
export const swatch = (c, dash) => `<i class="sw" style="--c:${c}"${dash ? ' data-d' : ''}></i>`;

/* A figure: title, one line saying what it shows, the chart, and its tools. */
export function fig(title, sub, chart, o = {}) {
  const el = h(
      `<section class="fig${o.cls ? ' ' + o.cls : ''}"><header><div><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}</div><div class="ft"></div></header><div class="fb"></div></section>`,
    ),
    ft = el.querySelector('.ft'),
    fb = el.querySelector('.fb');
  if (o.tools) for (const t of o.tools) ft.append(t);
  if (typeof chart === 'string') fb.innerHTML = chart;
  else if (chart) fb.append(chart);
  const tb = o.table || (chart && chart._table);
  if (tb) {
    const b = h(
      '<button type="button" class="ib" aria-pressed="false" aria-label="Show as a table" title="Show as a table"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 4.5h14v11H3zM3 8.2h14M3 11.9h14M8 4.5v11"/></svg></button>',
    );
    let t = null;
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      if (on) {
        t = h('<div class="tw tbl"></div>');
        const d = tb();
        t.innerHTML = `<table class="tb"><thead><tr>${d.cols.map((c, i) => `<th scope="col"${i ? '' : ' class="l"'}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${d.rows
          .slice(0, 500)
          .map(r => `<tr>${r.map((v, i) => `<td${i ? '' : ' class="l"'}>${esc(typeof v === 'number' ? N(v) : v)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`;
        fb.hidden = true;
        fb.after(t);
      } else {
        t.remove();
        fb.hidden = false;
      }
    };
    ft.append(b);
  }
  if (chart && chart._draw && !o.nofull) {
    const b = h(
      '<button type="button" class="ib" aria-label="Full screen" title="Full screen"><svg viewBox="0 0 20 20"><path d="M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4"/></svg></button>',
    );
    b.onclick = () => full(title, chart, fb);
    ft.append(b);
  }
  return el;
}
/* Full screen: the same chart, turned on its side on a phone held upright so it gets the long edge. */
function full(title, chart, home) {
  const d = h(
    `<dialog class="full"><div class="fw"><header><h2>${esc(title)}</h2><button type="button" class="ib" aria-label="Close"><svg viewBox="0 0 20 20"><path d="m5 5 10 10M15 5 5 15"/></svg></button></header><div class="fc"></div></div></dialog>`,
  );
  document.body.append(d);
  d.querySelector('.fc').append(chart);
  chart._full = 1;
  chart._w = 0;
  d.querySelector('button').onclick = () => d.close();
  d.onclose = () => {
    chart._full = 0;
    chart._w = 0;
    home.append(chart);
    hideTip();
    d.remove();
  };
  d.showModal();
}
/* A chart of nothing but zeros is a sentence, not an empty grid. */
const empty = (pl, lg) => {
  lg.hidden = true;
  pl.innerHTML = '<p class="nil">Nothing to chart here.</p>';
};
const heightOf = (el, def) => (el._full ? Math.max(200, el.parentElement.clientHeight - 60) : def);

/* Lines over time. series: [{ n, c, v: [..], dash, area }], x: [label], opt.xt: full label for the tooltip, onPick(i). Tap a
   legend name to hide a line; drag across the chart to zoom in, double tap to zoom out. */
export function line(x, series, o = {}) {
  const el = h('<div class="ch"><div class="lg"></div><div class="pl"></div></div>'),
    lg = el.querySelector('.lg'),
    pl = el.querySelector('.pl'),
    off = new Set();
  let z = null,
    fmt = o.fmt || N,
    axis = o.axis || K;
  if (series.length > 1 || o.legend)
    for (const s of series) {
      const b = h(`<button type="button" aria-pressed="true">${swatch(s.c, s.dash)}${esc(s.n)}</button>`);
      b.onclick = () => {
        off.has(s) ? off.delete(s) : off.size < series.length - 1 && off.add(s);
        b.setAttribute('aria-pressed', !off.has(s));
        el._draw(el._w);
      };
      lg.append(b);
    }
  else lg.remove();
  const zb = h('<button type="button" class="zo" hidden>Zoom out</button>');
  zb.onclick = () => {
    z = null;
    zb.hidden = true;
    el._draw(el._w);
  };
  el.append(zb);
  live(el, w => {
    const H = heightOf(el, o.h || 260),
      i0 = z ? z[0] : 0,
      i1 = z ? z[1] : x.length - 1,
      on = series.filter(s => !off.has(s)),
      vals = on.flatMap(s => Array.from(s.v).slice(i0, i1 + 1)).filter(v => v != null);
    if (!off.size && !vals.some(v => v)) return empty(pl, lg);
    let lo = Math.min(...vals),
      hi = Math.max(...vals);
    if (!vals.length) {
      lo = 0;
      hi = 1;
    }
    if (o.zero !== false) {
      lo = Math.min(0, lo);
      hi = Math.max(0, hi);
    }
    const Y = nice(lo, hi, H > 220 ? 4 : 3),
      L = Math.max(...Y.t.map(t => axis(t).length)) * 6.6 + 10,
      n = i1 - i0,
      px = i => L + (n ? (i - i0) / n : 0.5) * (w - L - 8),
      py = v => 8 + (1 - (v - Y.a) / (Y.b - Y.a)) * (H - 34);
    pl.innerHTML = '';
    const said = on.map(s => {
        for (let i = i1; i >= i0; i--) if (s.v[i] != null) return `${s.n} ends at ${fmt(s.v[i])}`;
        return `${s.n} has no figures`;
      }),
      g = mk(
        'svg',
        { width: w, height: H, role: 'img', 'aria-label': `${o.label || 'Chart'}. ${said.join(', ')}. Every figure is in the table view.` },
        pl,
      );
    for (const t of Y.t) {
      mk('line', { x1: L, x2: w, y1: py(t), y2: py(t), class: t === 0 ? 'ax0' : 'gl' }, g);
      mk('text', { x: L - 7, y: py(t) + 4, class: 'at', 'text-anchor': 'end' }, g).textContent = axis(t);
    }
    const step = Math.max(1, Math.ceil((n + 1) / Math.max(2, Math.floor((w - L) / (o.lw || 78)))));
    for (let i = i0; i <= i1; i += step) {
      const tx = px(i);
      if (tx > w - 26 && i !== i0) break;
      mk('text', { x: Math.max(24, tx), y: H - 7, class: 'at', 'text-anchor': 'middle' }, g).textContent = x[i];
    }
    for (const s of on) {
      let d = '',
        up = false,
        fx = null,
        lx = null;
      for (let i = i0; i <= i1; i++) {
        const v = s.v[i];
        if (v == null) {
          up = false;
          continue;
        }
        const X = px(i),
          Yy = py(v);
        d += s.step && up ? `H${X.toFixed(1)}V${Yy.toFixed(1)}` : `${up ? 'L' : 'M'}${X.toFixed(1)} ${Yy.toFixed(1)}`;
        up = true;
        if (fx == null) fx = X;
        lx = X;
      }
      if (s.area && fx != null) mk('path', { d: d + `L${lx} ${py(0)}L${fx} ${py(0)}Z`, fill: s.c, opacity: 0.13 }, g);
      mk('path', { d, fill: 'none', stroke: s.c, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-dasharray': s.dash ? '5 4' : null }, g);
      if (n === 0 && s.v[i0] != null) mk('circle', { cx: px(i0), cy: py(s.v[i0]), r: 4, fill: s.c }, g);
    }
    if (o.marks)
      for (const m of o.marks)
        if (m.i >= i0 && m.i <= i1) {
          const X = px(m.i);
          mk('line', { x1: X, x2: X, y1: 8, y2: H - 26, class: 'mk' }, g);
          mk('circle', { cx: X, cy: 10, r: 4, fill: m.c || 'var(--act)' }, g);
        }
    const cur = mk('line', { y1: 8, y2: H - 26, class: 'cur', visibility: 'hidden' }, g),
      sel = mk('rect', { y: 8, height: H - 34, class: 'zs', visibility: 'hidden' }, g),
      dots = on.map(s => mk('circle', { r: 4, fill: s.c, class: 'dt', visibility: 'hidden' }, g));
    let down = null,
      at = null;
    const idx = e => Math.max(i0, Math.min(i1, Math.round(i0 + ((spot(e, g, w)[0] - L) / (w - L - 8)) * n)));
    const move = e => {
        const i = idx(e);
        at = i;
        cur.setAttribute('x1', px(i));
        cur.setAttribute('x2', px(i));
        cur.setAttribute('visibility', 'visible');
        on.forEach((s, k) => {
          const v = s.v[i];
          dots[k].setAttribute('visibility', v == null ? 'hidden' : 'visible');
          if (v != null) {
            dots[k].setAttribute('cx', px(i));
            dots[k].setAttribute('cy', py(v));
          }
        });
        if (down != null && Math.abs(i - down) > 1) {
          sel.setAttribute('visibility', 'visible');
          sel.setAttribute('x', Math.min(px(i), px(down)));
          sel.setAttribute('width', Math.abs(px(i) - px(down)));
        }
        const mm = (o.marks || []).filter(m => m.i === i).slice(0, 6);
        showTip(
          `<b>${esc((o.xt || x)[i])}</b>${on.map(s => `<span>${swatch(s.c, s.dash)}${esc(s.n)}<em>${s.v[i] == null ? '–' : fmt(s.v[i])}</em></span>`).join('')}${mm.map(m => `<span class="mm">${esc(m.t)}</span>`).join('')}${o.onPick ? `<small>${AGAIN}</small>` : ''}`,
          e.clientX,
          e.clientY,
        );
      },
      end = () => {
        cur.setAttribute('visibility', 'hidden');
        dots.forEach(d => d.setAttribute('visibility', 'hidden'));
        el._last = null;
        hideTip();
      };
    g.style.touchAction = 'pan-y';
    g.addEventListener('pointerdown', e => {
      down = idx(e);
      hold(e, g, end);
      move(e);
      try {
        g.setPointerCapture(e.pointerId);
      } catch (x) {}
    });
    g.addEventListener('pointermove', move);
    g.addEventListener('pointerleave', e => e.pointerType !== 'touch' && end());
    g.addEventListener('pointercancel', () => {
      down = null;
      sel.setAttribute('visibility', 'hidden');
      end();
    });
    g.addEventListener('pointerup', e => {
      const i = idx(e),
        d0 = down;
      down = null;
      sel.setAttribute('visibility', 'hidden');
      if (d0 != null && Math.abs(i - d0) > 2 && e.pointerType === 'mouse') {
        z = [Math.min(i, d0), Math.max(i, d0)];
        zb.hidden = false;
        end();
        el._draw(el._w);
      } else if (o.onPick && at != null && (e.pointerType === 'mouse' || el._last === at)) o.onPick(at);
      el._last = at;
    });
    g.tabIndex = 0;
    g.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Enter') return;
      e.preventDefault();
      if (e.key === 'Enter') {
        if (o.onPick && at != null) o.onPick(at);
        return;
      }
      at = Math.max(i0, Math.min(i1, (at ?? i0) + (e.key === 'ArrowRight' ? 1 : -1)));
      const b = g.getBoundingClientRect();
      move({ clientX: b.left + px(at), clientY: b.top + 40 });
    });
    g.addEventListener('blur', end);
  });
  el._table = () => ({ cols: [o.xn || 'Date', ...series.map(s => s.n)], rows: x.map((l, i) => [(o.xt || x)[i], ...series.map(s => s.v[i])]) });
  return el;
}

/* Columns over time, stacked by series; negatives hang below zero. */
export function cols(x, series, o = {}) {
  const el = h('<div class="ch"><div class="lg"></div><div class="pl"></div></div>'),
    lg = el.querySelector('.lg'),
    pl = el.querySelector('.pl'),
    off = new Set(),
    fmt = o.fmt || N,
    axis = o.axis || K;
  if (series.length > 1)
    for (const s of series) {
      const b = h(`<button type="button" aria-pressed="true">${swatch(s.c)}${esc(s.n)}</button>`);
      b.onclick = () => {
        off.has(s) ? off.delete(s) : off.size < series.length - 1 && off.add(s);
        b.setAttribute('aria-pressed', !off.has(s));
        el._draw(el._w);
      };
      lg.append(b);
    }
  else lg.remove();
  live(el, w => {
    const H = heightOf(el, o.h || 220),
      on = series.filter(s => !off.has(s)),
      n = x.length;
    let lo = 0,
      hi = 0;
    for (let i = 0; i < n; i++) {
      let p = 0,
        m = 0;
      for (const s of on) {
        const v = s.v[i] || 0;
        if (o.group) {
          hi = Math.max(hi, v);
          lo = Math.min(lo, v);
        } else v > 0 ? (p += v) : (m += v);
      }
      hi = Math.max(hi, p);
      lo = Math.min(lo, m);
    }
    if (!off.size && !lo && !hi) return empty(pl, lg);
    if (o.max) hi = Math.min(hi, o.max);
    const Y = nice(lo, hi || 1, o.max ? 4 : 3),
      L = Math.max(...Y.t.map(t => axis(t).length)) * 6.6 + 10,
      bw = (w - L - 2) / n,
      py = v => 6 + (1 - (v - Y.a) / (Y.b - Y.a)) * (H - 32),
      gap = bw > 6 ? 2 : bw > 3 ? 1 : 0,
      wd = Math.min(o.maxw || 34, Math.max(1, bw - gap));
    pl.innerHTML = '';
    const said = on.map(s => {
      let top = 0;
      for (let i = 1; i < n; i++) if (Math.abs(s.v[i] || 0) > Math.abs(s.v[top] || 0)) top = i;
      return n && s.v[top] ? `${s.n} is biggest at ${fmt(s.v[top])}, ${(o.xt || x)[top]}` : `${s.n} has nothing`;
    });
    const g = mk(
      'svg',
      { width: w, height: H, role: 'img', 'aria-label': `${o.label || 'Chart'}. ${said.join('. ')}. Every figure is in the table view.` },
      pl,
    );
    /* Counts of whole things get no line at 1.5. */
    const whole = on.every(s => Array.from(s.v).every(v => !v || v % 1 === 0));
    for (const t of Y.t) {
      if (whole && t % 1) continue;
      mk('line', { x1: L, x2: w, y1: py(t), y2: py(t), class: t === 0 ? 'ax0' : 'gl' }, g);
      mk('text', { x: L - 7, y: py(t) + 4, class: 'at', 'text-anchor': 'end' }, g).textContent = axis(t);
    }
    const hov = mk('rect', { y: 6, height: H - 32, width: bw, class: 'hv', visibility: 'hidden' }, g);
    for (let i = 0; i < n; i++) {
      const cx = L + (i + 0.5) * bw;
      let p = 0,
        m = 0;
      if (o.group) {
        const gw = Math.max(1, (wd - (on.length - 1)) / on.length);
        on.forEach((s, k) => {
          const v = s.v[i] || 0;
          if (v)
            mk(
              'rect',
              {
                x: cx - wd / 2 + k * (gw + 1),
                width: gw,
                y: Math.min(py(0), py(v)),
                height: Math.max(1, Math.abs(py(v) - py(0))),
                rx: Math.min(3, gw / 3),
                fill: s.c,
              },
              g,
            );
        });
      } else
        for (const s of on) {
          const v = s.v[i] || 0;
          if (!v) continue;
          const a = v > 0 ? p : m,
            b = a + v;
          v > 0 ? (p = b) : (m = b);
          const y0 = py(Math.max(a, b)),
            hh = Math.abs(py(a) - py(b));
          mk(
            'rect',
            {
              x: cx - wd / 2,
              width: wd,
              y: y0,
              height: Math.max(1, hh - (on.length > 1 && hh > 4 ? 1.5 : 0)),
              rx: Math.min(3, wd / 3),
              fill: s.neg && v < 0 ? s.neg : s.c,
            },
            g,
          );
        }
    }
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - L) / (o.lw || 60)))));
    for (let i = 0; i < n; i += step) {
      const tx = L + (i + 0.5) * bw;
      if (tx > w - 18 && i) break;
      mk('text', { x: Math.max(24, tx), y: H - 7, class: 'at', 'text-anchor': 'middle' }, g).textContent = x[i];
    }
    let last = null,
      again = false,
      touch = false;
    const idx = e => Math.max(0, Math.min(n - 1, Math.floor((spot(e, g, w)[0] - L) / bw))),
      move = e => {
        const i = idx(e);
        hov.setAttribute('x', L + i * bw);
        hov.setAttribute('visibility', 'visible');
        const t = on.reduce((a, s) => a + (s.v[i] || 0), 0);
        showTip(
          `<b>${esc((o.xt || x)[i])}</b>${on
            .filter(s => on.length < 4 || s.v[i])
            .map(s => `<span>${on.length > 1 ? swatch(s.c) : ''}${esc(s.n)}<em>${fmt(s.v[i] || 0)}</em></span>`)
            .join(
              '',
            )}${on.length > 1 && !o.group ? `<span class="tt">Total<em>${fmt(t)}</em></span>` : ''}${o.note ? `<small>${o.note(i)}</small>` : o.onPick ? `<small>${AGAIN}</small>` : ''}`,
          e.clientX,
          e.clientY,
        );
        return i;
      },
      end = () => {
        hov.setAttribute('visibility', 'hidden');
        last = null;
        hideTip();
      };
    g.style.touchAction = 'pan-y';
    g.addEventListener('pointerdown', e => {
      hold(e, g, end);
      const i = move(e);
      touch = e.pointerType !== 'mouse';
      again = last === i;
      last = i;
    });
    g.addEventListener('pointermove', e => {
      const i = move(e);
      if (last != null && i !== last) {
        last = i;
        again = false;
      }
    });
    /* A click, so that a scroll that starts on a column never opens anything. */
    g.addEventListener('click', () => {
      if (o.onPick && last != null && (!touch || again)) o.onPick(last);
    });
    g.addEventListener('pointercancel', end);
    g.addEventListener('pointerleave', e => e.pointerType !== 'touch' && end());
  });
  el._table = () => ({ cols: [o.xn || 'Date', ...series.map(s => s.n)], rows: x.map((l, i) => [(o.xt || x)[i], ...series.map(s => s.v[i] || 0)]) });
  return el;
}

/* Bars with names. rows: [{ n, v, c, s (small text), t (tooltip), go }]; negatives grow left from a middle line.
   A phone shows the first 5 of a long list, then the rest on a tap (o.all: always every one). */
export function bars(rows, o = {}) {
  if (!rows.length) return h('<p class="nil">Nothing here for these filters.</p>');
  const few = rows.length > 7 && !o.all,
    mx = Math.max(1e-9, ...rows.map(r => Math.abs(r.v))),
    neg = rows.some(r => r.v < 0),
    fmt = o.fmt || N,
    el = h(
      `<ol class="hb${neg ? ' ng' : ''}">${rows.map((r, i) => `<li${few && i > 4 ? ' class="hbx"' : ''}><button type="button" data-i="${i}"${r.go ? '' : ' tabindex="-1" class="st"'}><span class="hn">${r.pre || ''}<b>${esc(r.n)}</b>${r.s ? `<small>${esc(r.s)}</small>` : ''}</span><span class="hv">${fmt(r.v)}</span><span class="hz"><i style="--w:${((Math.abs(r.v) / mx) * 100).toFixed(1)}%;--c:${r.v < 0 ? 'var(--dn)' : r.c || 'var(--c1)'}"${r.v < 0 ? ' class="m"' : ''}></i></span></button></li>`).join('')}${few ? `<li class="hbm"><button type="button" class="more">Show ${rows.length - 5} more</button></li>` : ''}</ol>`,
    );
  el.onclick = e => {
    const b = e.target.closest('button');
    if (b && b.classList.contains('more')) {
      el.classList.add('all');
      const n = el.querySelector('.hbx button:not(.st)');
      if (n) n.focus({ preventScroll: true });
      return;
    }
    if (b && rows[b.dataset.i].go) rows[b.dataset.i].go();
  };
  el._table = () => ({ cols: [o.xn || 'Name', o.vn || 'Rax'], rows: rows.map(r => [r.n, r.v]) });
  return el;
}

/* Shares of a whole. Up to 6 slices, the rest together; each name and share is written beside it. */
export function donut(rows, o = {}) {
  const all = rows.filter(r => r.v > 0).sort((a, b) => b.v - a.v),
    T = all.reduce((a, r) => a + r.v, 0),
    l = all.length > 6 ? [...all.slice(0, 5), { n: 'Everything else', v: all.slice(5).reduce((a, r) => a + r.v, 0), c: 'var(--fld)' }] : all,
    R = 62,
    C = 2 * Math.PI * R;
  let a = 0;
  const el = h(
    `<div class="dn"><svg viewBox="0 0 160 160" role="img" aria-label="${esc(o.label || 'Shares')}. ${esc(l.map(r => `${r.n} ${((r.v / T) * 100).toFixed(0)}%`).join(', '))}"><g transform="rotate(-90 80 80)">${l
      .map((r, i) => {
        const f = r.v / T,
          s = `<circle cx="80" cy="80" r="${R}" fill="none" stroke="${r.c}" stroke-width="22" stroke-dasharray="${Math.max(0.5, f * C - (l.length > 1 ? 2.5 : 0)).toFixed(2)} ${C}" stroke-dashoffset="${(-a * C).toFixed(2)}" data-i="${i}"/>`;
        a += f;
        return s;
      })
      .join(
        '',
      )}</g><text x="80" y="78" text-anchor="middle" class="dt1">${K(T)}</text><text x="80" y="95" text-anchor="middle" class="dt2">${esc(o.unit || 'rax')}</text></svg><ul>${l.map((r, i) => `<li><button type="button" data-i="${i}"${r.go ? '' : ' class="st"'}>${swatch(r.c)}<b>${esc(r.n)}</b><span>${((r.v / T) * 100).toFixed(r.v / T < 0.1 ? 1 : 0)}%</span><em>${K(r.v)}</em></button></li>`).join('')}</ul></div>`,
  );
  el.addEventListener('pointermove', e => {
    const c = e.target.closest('circle');
    if (!c) return hideTip();
    const r = l[c.dataset.i];
    showTip(`<b>${esc(r.n)}</b><span>${N(r.v)}<em>${((r.v / T) * 100).toFixed(1)}%</em></span>`, e.clientX, e.clientY);
  });
  el.addEventListener('pointerleave', hideTip);
  el.onclick = e => {
    const b = e.target.closest('[data-i]');
    if (b && l[b.dataset.i].go) l[b.dataset.i].go();
  };
  el._table = () => ({ cols: ['Name', 'Rax', 'Share %'], rows: all.map(r => [r.n, r.v, ((r.v / T) * 100).toFixed(1)]) });
  return el;
}

/* A calendar: one square a day, weeks across. v: Map day -> number. */
export function calendar(a, b, v, o = {}) {
  const days = [...v]
      .filter(([d, x]) => d >= a && d <= b && x > 0)
      .map(x => x[1])
      .sort((x, y) => x - y),
    q = p => days[Math.min(days.length - 1, Math.floor(days.length * p))] || 1,
    cut = [q(0), q(0.4), q(0.7), q(0.92)],
    lv = x => (!x ? 0 : x >= cut[3] && days.length > 4 ? 4 : x >= cut[2] ? 3 : x >= cut[1] ? 2 : 1),
    s0 = a - ((o.wday(a) + 6) % 7),
    W = Math.ceil((b - s0 + 1) / 7),
    D = o.iso;
  const el = h(
      `<div class="cal" tabindex="0" role="group" aria-label="${esc(o.label || 'Calendar')}"><div class="cg" style="--w:${W}"></div><div class="ck"><span>Less</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>More</span></div></div>`,
    ),
    g = el.querySelector('.cg');
  let html = '<b style="grid-area:2/1">Mon</b><b style="grid-area:4/1">Wed</b><b style="grid-area:6/1">Fri</b>',
    pm = '',
    pw = -9;
  for (let w = 0; w < W; w++) {
    const m = D(Math.max(a, s0 + w * 7)).slice(0, 7);
    if (m !== pm && w - pw >= 3) {
      html += `<b class="mo" style="grid-area:1/${w + 2}">${new Date(m + '-15').toLocaleString('en-US', { month: 'short' })}</b>`;
      pm = m;
      pw = w;
    }
  }
  for (let d = a; d <= b; d++) {
    const k = d - s0;
    html += `<i class="l${lv(v.get(d))}" data-d="${d}" style="grid-area:${(k % 7) + 2}/${Math.floor(k / 7) + 2}"></i>`;
  }
  g.innerHTML = html;
  const mv = e => {
    const c = e.target.closest('i[data-d]');
    if (!c) return hideTip();
    const d = +c.dataset.d;
    showTip(
      `<b>${new Date(D(d) + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</b>${o.tip ? o.tip(d) : `<span>${o.unit || ''}<em>${N(v.get(d) || 0)}</em></span>`}`,
      e.clientX,
      e.clientY,
    );
  };
  g.addEventListener('pointermove', mv);
  g.addEventListener('pointerdown', e => {
    hold(e, g, hideTip);
    mv(e);
  });
  g.addEventListener('pointerleave', e => e.pointerType !== 'touch' && hideTip());
  g.onclick = e => {
    const c = e.target.closest('i[data-d]');
    if (c && o.go && v.get(+c.dataset.d)) o.go(+c.dataset.d);
  };
  el._table = () => ({
    cols: ['Date', o.unit || 'Count'],
    rows: [...v]
      .filter(([d]) => d >= a && d <= b)
      .sort((x, y) => y[0] - x[0])
      .map(([d, x]) => [D(d), x]),
  });
  requestAnimationFrame(() => {
    el.scrollLeft = 1e6;
  });
  return el;
}

/* Hours of the day against days of the week. m[weekday][hour] = number. */
const busiest = (m, W, unit) => {
  let d = 0,
    hr = 0;
  m.forEach((r, i) => r.forEach((v, j) => v > m[d][hr] && ((d = i), (hr = j))));
  return `${esc(unit)} by day and hour. Busiest: ${W[d]} at ${hr % 12 || 12}${hr < 12 ? 'am' : 'pm'}, ${N(m[d][hr])}. Every figure is in the table view.`;
};
export function week(m, o = {}) {
  const mx = Math.max(1, ...m.flat()),
    W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    el = h(
      `<div class="wk" role="img" aria-label="${busiest(m, W, o.unit || 'Trades')}"><span></span>${Array.from({ length: 24 }, (_, i) => `<b>${i % 6 ? '' : i === 0 ? '12a' : i === 12 ? '12p' : (i % 12) + (i < 12 ? 'a' : 'p')}</b>`).join('')}${[1, 2, 3, 4, 5, 6, 0].map(d => `<b class="d">${W[d]}</b>${m[d].map((v, i) => `<i data-d="${d}" data-h="${i}" style="--o:${v ? (0.45 + 0.55 * Math.sqrt(v / mx)).toFixed(2) : 0}"></i>`).join('')}`).join('')}</div>`,
    ),
    mv = e => {
      const c = e.target.closest('i');
      if (!c) return hideTip();
      const hr = +c.dataset.h;
      showTip(
        `<b>${W[c.dataset.d]}, ${hr % 12 || 12}${hr < 12 ? 'am' : 'pm'}</b><span>${o.unit || 'Trades'}<em>${N(m[c.dataset.d][hr])}</em></span>`,
        e.clientX,
        e.clientY,
      );
    };
  el.addEventListener('pointermove', mv);
  el.addEventListener('pointerdown', e => {
    hold(e, el, hideTip);
    mv(e);
  });
  el.addEventListener('pointerleave', e => e.pointerType !== 'touch' && hideTip());
  el._table = () => ({
    cols: ['Day and hour', o.unit || 'Trades'],
    rows: m
      .flatMap((r, d) => r.map((v, i) => [`${W[d]} ${i}:00`, v]))
      .filter(r => r[1])
      .sort((a, b) => b[1] - a[1]),
  });
  return el;
}

/* Money in against money out: one dot a pass. Above the line = it paid for itself. */
export function scatter(pts, o = {}) {
  const el = h('<div class="ch"><div class="pl"></div></div>'),
    pl = el.querySelector('.pl');
  live(el, w => {
    const H = heightOf(el, o.h || 340),
      P = pts.filter(p => p.x > 0 && p.y > 0);
    pl.innerHTML = '';
    if (!P.length) {
      pl.innerHTML = '<p class="nil">Nothing to plot yet.</p>';
      return;
    }
    /* A handful of tiny amounts must not squeeze everything else into a corner: the scale starts where the lowest 2% ends, and
       anything below sits on the edge. */
    const lg = Math.log10,
      low = k => {
        const v = P.map(p => p[k]).sort((m, n) => m - n);
        return Math.max(0, Math.floor(lg(Math.max(1, v[Math.floor(v.length * 0.02)]))));
      },
      x0 = low('x'),
      x1 = Math.max(x0 + 1, Math.ceil(lg(Math.max(...P.map(p => p.x))))),
      y0 = low('y'),
      y1 = Math.max(y0 + 1, Math.ceil(lg(Math.max(...P.map(p => p.y))))),
      L = 46,
      px = v => L + Math.max(0, (lg(v) - x0) / (x1 - x0 || 1)) * (w - L - 14),
      py = v => 10 + (1 - Math.max(0, (lg(v) - y0) / (y1 - y0 || 1))) * (H - 52),
      g = mk(
        'svg',
        {
          width: w,
          height: H,
          role: 'img',
          'aria-label': `${o.label || 'Scatter'}. ${N(P.filter(p => p.y >= p.x).length)} of ${N(P.length)} are on or above the break-even line. Every figure is in the table view.`,
        },
        pl,
      );
    for (let e = x0; e <= x1; e++) {
      const X = px(10 ** e);
      mk('line', { x1: X, x2: X, y1: 10, y2: H - 42, class: 'gl' }, g);
      mk('text', { x: X, y: H - 26, class: 'at', 'text-anchor': e === x1 ? 'end' : 'middle' }, g).textContent = K(10 ** e);
    }
    for (let e = y0; e <= y1; e++) {
      const Y = py(10 ** e);
      mk('line', { x1: L, x2: w, y1: Y, y2: Y, class: 'gl' }, g);
      mk('text', { x: L - 7, y: Y + 4, class: 'at', 'text-anchor': 'end' }, g).textContent = K(10 ** e);
    }
    mk('text', { x: w - 14, y: H - 8, class: 'at', 'text-anchor': 'end' }, g).textContent = o.xn || 'Invested';
    mk('text', { x: 0, y: H - 8, class: 'at' }, g).textContent = '↑ ' + (o.yn || 'Earned');
    const a = Math.max(x0, y0),
      b = Math.min(x1, y1);
    if (b > a) mk('line', { x1: px(10 ** a), y1: py(10 ** a), x2: px(10 ** b), y2: py(10 ** b), class: 'even' }, g);
    const C = P.map(p => {
      const c = mk('circle', { cx: px(p.x), cy: py(p.y), r: P.length > 600 ? 3 : 4.5, fill: p.y >= p.x ? 'var(--up)' : 'var(--dn)', class: 'pt' }, g);
      return [px(p.x), py(p.y), c, p];
    });
    let hot = null,
      open = false;
    const near = e => {
      const [x, y] = spot(e, g, w);
      let m = null,
        md = 900;
      for (const c of C) {
        const d = (c[0] - x) ** 2 + (c[1] - y) ** 2;
        if (d < md) {
          md = d;
          m = c;
        }
      }
      return m;
    };
    const mv = e => {
      const c = near(e);
      if (hot && hot !== c) hot[2].classList.remove('on');
      hot = c;
      if (!c) return hideTip();
      c[2].classList.add('on');
      showTip(
        `<b>${esc(c[3].n)}</b><span>${o.xn || 'Invested'}<em>${N(c[3].x)}</em></span><span>${o.yn || 'Earned'}<em>${N(c[3].y)}</em></span>${o.go ? `<small>${AGAIN.replace('for the records', 'to open it')}</small>` : ''}`,
        e.clientX,
        e.clientY,
      );
    };
    g.style.touchAction = 'pan-y';
    g.addEventListener('pointermove', mv);
    const end = () => {
      if (hot) hot[2].classList.remove('on');
      hot = null;
      hideTip();
    };
    g.addEventListener('pointerdown', e => {
      const was = hot;
      hold(e, g, end);
      mv(e);
      open = e.pointerType === 'mouse' || was === hot;
    });
    g.addEventListener('click', () => {
      if (hot && o.go && open) o.go(hot[3]);
    });
    g.addEventListener('pointercancel', end);
    g.addEventListener('pointerleave', e => e.pointerType !== 'touch' && end());
  });
  el._table = () => ({ cols: ['Pass', o.xn || 'Invested', o.yn || 'Earned'], rows: pts.map(p => [p.n, p.x, p.y]) });
  return el;
}
