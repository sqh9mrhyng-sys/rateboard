/* Serves /preview (2026-12-22): one shell, drawn with real data by the same screens the browser uses. Kept apart from the
   current site: no ads and noindex (functions/_middleware.js), not in the sitemap, nothing links here. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { pathToFileURL } from 'node:url';
import { makePreviewData } from './previewdata.js';
export async function makePreview(ROOT, src) {
  const views = await import(pathToFileURL(path.join(ROOT, 'preview', 'views.js')).href), data = makePreviewData(src), shell = fs.readFileSync(path.join(ROOT, 'preview', 'index.html'), 'utf8');
  const ver = crypto.createHash('md5').update(['views.js', 'app.js', 'app.css', 'member.js'].map(f => fs.readFileSync(path.join(ROOT, 'preview', f))).join('')).digest('hex').slice(0, 8);
  /* An article or information page, taken from the current page's own file: the text is the same, only the frame differs. */
  const DOC = /^(learn\/[a-z0-9-]{3,60}|guide|about|privacy|terms)$/, IN = /^\/(learn(?:\/[a-z0-9-]+)?|guide|about|privacy|terms|leaders|packs|polls|boosts|otd|movers)(?=$|[?#])/;
  const article = slug => { if (!DOC.test(slug) || slug === 'learn/index') return null; const f = path.join(ROOT, slug + '.html'); if (!fs.existsSync(f)) return null; const s = fs.readFileSync(f, 'utf8');
    let b = s.slice(s.indexOf('<body')); b = b.slice(b.indexOf('>') + 1).replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<div class="rbnav-top[\s\S]*?<\/div>/, '').replace(/<header[\s\S]*?<\/header>/, '').replace(/<footer[\s\S]*?<\/footer>/g, '').replace(/\son\w+="[^"]*"/g, '').replace(/<\/body>[\s\S]*$/, '');
    b = b.replace(/href="(\/[^"]*)"/g, (m, u) => IN.test(u) ? `href="/preview${u.replace(/^\/movers/, '/market')}"` : `href="${u}" data-cur`);
    return { slug, title: (/<title>(.*?)<\/title>/.exec(s) || [, 'Rax Academy'])[1].replace(/ - Rax Academy.*$/, ''), html: b.trim() }; };
  const load = async (view, q) => view === 'article' ? { ok: true, view, now: Date.now(), article: article(String(q.slug || '')) } : view ? data(view, q) : { ok: true, now: Date.now() };
  const J = (o, status = 200, cc = 'no-store') => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cc } });
  return async req => { const u = new URL(req.url);
    const m = /^\/preview\/data\/([a-z]+)$/.exec(u.pathname);
    if (m) { const D = await load(m[1], Object.fromEntries(u.searchParams)); return D ? J(D, 200, 'private, max-age=20') : J({ error: 'Not here.' }, 404); }
    if (!/^\/preview(\/[a-z0-9-]+){0,2}\/?$/.test(u.pathname)) return null;
    const r = views.route(u.pathname, u.search);
    // Slow or not ready: the frame goes out at once and the browser asks for the data itself.
    const D = await Promise.race([load(r.view, r.q).catch(() => null), new Promise(k => setTimeout(() => k(null), 2500))]);
    let html = views.skeleton(), ok = !!D; if (D) try { html = views.render(r, D, { ...r.S, now: D.now }); } catch (e) { ok = false; }
    const miss = r.page === 'missing' || (r.page === 'article' && D && !D.article), nav = r.nav ?? r.page, t = (D && D.article && D.article.title) || views.TITLES[r.page] || 'Rax Academy';
    const put = (s, k, v) => s.replaceAll(`<!--${k}-->`, () => v);
    let h = shell; h = put(h, 'V', ver); h = put(h, 'TITLE', views.esc(r.page === '' ? 'Rax Academy' : t + ' - Rax Academy')); h = put(h, 'NAV', views.nav(nav)); h = put(h, 'MNAV', views.mnav(nav)); h = put(h, 'FOOT', views.footer()); h = put(h, 'VIEW', html); h = put(h, 'BOOT', JSON.stringify({ d: ok ? D : null }).replace(/</g, '\\u003c'));
    return new Response(req.method === 'HEAD' ? null : h, { status: miss ? 404 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } }); };
}
