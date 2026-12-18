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
  const r = await fetch(url, { headers: { 'user-agent': 'RaxAcademy-help-bot (raxacademy.app)' } });
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r.text();
}

export async function realDocsRefresh(env) {
  const kv = env.RATEBOARD_KV, pages = [];
  for (const sec of SECTIONS) {
    let idx = ''; try { idx = await get(`${BASE}/${sec}/llms.txt`); } catch (e) { continue; }
    for (const m of idx.matchAll(/\[([^\]]+)\]\((https:\/\/docs\.realapp\.link\/[^)\s]+\.md)\)/g)) if (!pages.some(p => p.url === m[2])) pages.push({ title: m[1], url: m[2] });
  }
  const parts = []; let ok = 0;
  for (const p of pages.slice(0, 60)) {
    try {
      let t = clean(await get(p.url));
      if (/\/updates\/changelog\.md$/.test(p.url)) t = t.slice(0, 12000).replace(/\n[^\n]*$/, '') + '\n(older changelog entries left out)';
      else t = t.slice(0, 16000);
      parts.push(`===== Real docs page: ${p.title} - ${p.url.replace(/\.md$/, '')} =====\n${t}`); ok++;
    } catch (e) {}
    await new Promise(z => setTimeout(z, 300));   // gentle on their site
  }
  // Keep the last good copy if this read came back thin (their site down, say).
  if (ok < 10) { await kv.put('real_docs_last_try', JSON.stringify({ at: Date.now(), ok, pages: pages.length }), { expirationTtl: 7 * 86400 }); return null; }
  let text = parts.join('\n\n'); if (text.length > 150000) text = text.slice(0, 150000);
  const v = { at: Date.now(), pages: ok, chars: text.length, text };
  await kv.put(KEY, JSON.stringify(v));
  return v;
}

// Once a day, from the jobs tick.
export async function realDocsTick(env) {
  const kv = env.RATEBOARD_KV;
  try {
    const cur = JSON.parse((await kv.get(KEY)) || 'null');
    if (cur && Date.now() - cur.at < 24 * 3600e3) return;
    const lock = await kv.get('real_docs_lock'); if (lock) return;
    await kv.put('real_docs_lock', '1', { expirationTtl: 1800 });
    await realDocsRefresh(env);
  } catch (e) {}
}

export async function realDocsText(env) {
  try { const v = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null'); return v && v.text || ''; } catch (e) { return ''; }
}
