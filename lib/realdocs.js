/* Real's own help docs for the AI helper (Dennis, 2026-12-18: "read through docs to expand knowledge of
   the bot for questions about real"). docs.realapp.link publishes every page as Markdown with an
   llms.txt index; the server reads them once a day into KV (real_docs_v1), so new or changed pages
   come in on their own. Policies and job posts are left out; the changelog keeps its newest part. */
const BASE = 'https://docs.realapp.link';
const SECTIONS = ['basics', 'interact', 'collect', 'about', 'updates'];
const KEY = 'real_docs_v1';

function clean(md) {
  return String(md || '')
    .replace(/^> For the complete documentation index[^\n]*\n/m, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')                 // images
    .replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, '$1')  // links -> their text
    .replace(/<\/?(figure|figcaption|img|picture|source|div|span|br|p|a)\b[^>]*>/gi, ' ')
    .replace(/\{%[^%]*%\}/g, '')                            // GitBook blocks
    .replace(/&#x20;|&nbsp;/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function get(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'RaxAcademy-help-bot (raxacademy.app)' }, signal: AbortSignal.timeout(10000) });   // never hang the refresh
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r.text();
}

export async function realDocsRefresh(env) {
  const kv = env.RATEBOARD_KV, pages = [];
  for (const sec of SECTIONS) {
    let idx = ''; try { idx = await get(`${BASE}/${sec}/llms.txt`); } catch (e) { continue; }
    for (const m of idx.matchAll(/\[([^\]]+)\]\((https:\/\/docs\.realapp\.link\/[^)\s]+\.md)\)/g)) if (!pages.some(p => p.url === m[2])) pages.push({ title: m[1], url: m[2] });
  }
  const parts = [], list = []; let ok = 0, errs = [];
  for (const p of pages.slice(0, 60)) {
    try {
      let t = clean(await get(p.url));
      if (/\/updates\/changelog\.md$/.test(p.url)) t = t.slice(0, 12000).replace(/\n[^\n]*$/, '') + '\n(older changelog entries left out)';
      else t = t.slice(0, 16000);
      const url = p.url.replace(/\.md$/, ''), path = url.replace(BASE + '/', '');
      parts.push(`===== Real docs page: ${p.title} - ${url} =====\n${t}`);
      // A one-line summary for the index the bot always sees: the page's first sentence of real text.
      const first = (t.split('\n').map(l => l.replace(/^[#>*\s-]+/, '').trim()).find(l => l.length > 30 && !/^\|/.test(l)) || '').slice(0, 160);
      // What the page covers, from its headings and bold terms (so "Yesterday Pack" points at Card Packs).
      const terms = [...new Set([...t.matchAll(/^#{2,4}\s+(.+)$/gm)].map(m => m[1]).concat([...t.matchAll(/\*\*([^*\n]{3,40})\*\*/g)].map(m => m[1]))
        .map(x => x.replace(/[*:#]/g, '').replace(/[^\w\s'&+-]/g, '').trim()).filter(x => x.length > 2))].slice(0, 14).join(', ');
      list.push({ title: p.title, path, url, about: first, terms, text: t }); ok++;
    } catch (e) { if (errs.length < 3) errs.push(String(e.message || e).slice(0, 80)); }
    await new Promise(z => setTimeout(z, 300));   // gentle on their site
  }
  // Keep the last good copy if this read came back thin (their site down, say).
  await kv.put('real_docs_last_try', JSON.stringify({ at: Date.now(), ok, pages: pages.length, errs }), { expirationTtl: 7 * 86400 });
  if (ok < 10) return null;
  let text = parts.join('\n\n'); if (text.length > 150000) text = text.slice(0, 150000);
  const v = { at: Date.now(), pages: ok, chars: text.length, text, list };
  await kv.put(KEY, JSON.stringify(v));
  return v;
}

// Once a day, from the jobs tick.
export async function realDocsTick(env) {
  const kv = env.RATEBOARD_KV;
  try {
    const cur = JSON.parse((await kv.get(KEY)) || 'null');
    if (cur && cur.list && cur.list[0] && cur.list[0].terms !== undefined && Date.now() - cur.at < 24 * 3600e3) return;   // a copy from before the page list: read again now
    const lock = await kv.get('real_docs_lock2'); if (lock) return;   // 5 minutes: a restart mid-read (a deploy) only holds it up briefly
    await kv.put('real_docs_lock2', '1', { expirationTtl: 300 });
    await realDocsRefresh(env);
  } catch (e) {}
}

export async function realDocsText(env) {
  try { const v = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null'); return v && v.text || ''; } catch (e) { return ''; }
}

/* The bot reads Real's docs page by page now (2026-12-18, for cost): it always sees this short index,
   and opens a page with its read_real_docs tool when a question needs the detail. */
export async function realDocsIndex(env) {
  try { const v = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null'); if (!v || !v.list) return '';
    return v.list.map(p => { const ab = String(p.about || ''), tm = String(p.terms || '').split(', ').slice(0, 8).join(', '); return `- ${p.path}: ${p.title}${ab ? ' - ' + (ab.length > 90 ? ab.slice(0, 87) + '...' : ab) : ''}${tm ? ' [' + tm + ']' : ''}`; }).join('\n'); } catch (e) { return ''; }
}
export async function realDocPage(env, path) {
  try { const v = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null'); if (!v || !v.list) return null;
    const want = String(path || '').toLowerCase().replace(/^https?:\/\/docs\.realapp\.link\//, '').replace(/^\/+|\.md$/g, '');
    const p = v.list.find(x => x.path === want) || v.list.find(x => x.path.endsWith('/' + want) || x.title.toLowerCase() === want) || v.list.find(x => x.path.includes(want) || x.title.toLowerCase().includes(want));
    return p ? { title: p.title, url: p.url, text: p.text.slice(0, 14000) } : null; } catch (e) { return null; }
}
