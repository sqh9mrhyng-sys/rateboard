/* A member's look - theme, own colours, clouds, moving or still (2026-12-20): shared UIs and saved UIs. */
export const LOOK_THEMES = ['', 'midnight', 'ocean', 'forest', 'plum', 'crimson', 'slate', 'light', 'custom'];
// A shared look, checked the same way Home's UI panel saves one (kv.js uiPrefs). Null when there's nothing to share.
export function cleanLook(v, plainOk) {
  if (!v || typeof v !== 'object') return null;
  const o = {}, hx = x => /^#?[0-9a-f]{6}$/i.test(String(x || '')) ? '#' + String(x).replace('#', '') : null;
  if (LOOK_THEMES.includes(v.theme)) o.theme = v.theme;
  if (o.theme === 'custom' && v.custom && typeof v.custom === 'object') { o.custom = {}; for (const k of ['bg', 'accent', 'tile']) if (hx(v.custom[k])) o.custom[k] = hx(v.custom[k]); }
  if (v.clouds && typeof v.clouds === 'object') { const cl = (a, lo, hi, d) => { const n = Number(a); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
    const list = (Array.isArray(v.clouds.list) ? v.clouds.list : []).slice(0, 12).map(c => ({ x: cl(c.x, -30, 130, 50), y: cl(c.y, -30, 130, 50), r: cl(c.r, 10, 120, 60), a: cl(c.a, 0, 1, .5),
      c: /^(tile|accent)$/.test(String(c.c)) ? String(c.c) : hx(c.c) || '#a56bff' }));
    o.clouds = { list, tex: cl(v.clouds.tex, 0, 1, .95), speed: cl(v.clouds.speed, .25, 3, 1) }; }
  if (v.still) o.still = true;
  if (plainOk && o.theme == null) o.theme = '';
  return (o.theme || o.clouds || plainOk) ? o : null;
}

// Saved UIs (Dennis, 2026-12-20: "save multiple custom UIs"): up to 12, each a name and a look.
export function cleanSaved(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const x of list.slice(0, 12)) { const look = cleanLook(x && x.look, true); if (!look) continue;
    out.push({ id: String(x.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 12) || Math.random().toString(36).slice(2, 10), name: String(x.name || 'My UI').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30) || 'My UI', look }); }
  return out;
}
