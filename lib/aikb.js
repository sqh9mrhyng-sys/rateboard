/* Knowledge for the site's AI helper (Dennis, 2026-12-18): built from the site's own pages, read
   from disk and rebuilt every 10 minutes, so answers follow the pages as they change. Only page
   text and the help lines in page scripts - no member data. Private pages are left out. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['admin', 'supportbar', 'testers', 'send', 'fantasy', 'ai', 'googleb3019f54ae9f3f2a', '404', 'offline']);
let CACHE = null;

const ent = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&lsquo;/g, "'")
  .replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;/g, '-').replace(/&ndash;/g, '-').replace(/&hellip;/g, '...').replace(/&middot;/g, '·').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n));

function pageText(src) {
  let s = src.replace(/<(script|style|svg|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  s = s.replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section|button|option|summary|details)>/gi, '\n').replace(/<[^>]+>/g, ' ');
  s = ent(s).split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n');
  return s;
}
// Sentences the page's script shows people (notes, errors, explanations) - plain text, no code.
function scriptLines(src) {
  const out = new Set(), js = [...src.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join('\n');
  for (const m of js.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*?)\1/g)) {
    let t = m[2].replace(/\$\{[^}]*\}/g, '…').replace(/<[^>]+>/g, ' ').replace(/\\n/g, ' ').replace(/\\(['"`])/g, '$1');
    t = ent(t).replace(/\s+/g, ' ').trim();
    if (t.length < 40 || t.split(' ').length < 7) continue;
    if (/[{};=]|=>|\bfunction\b|\bconst\b|https?:|\/api\/|querySelector|getElementById|localStorage|\.(js|css|png)\b/.test(t)) continue;
    if ((t.match(/[a-z]/gi) || []).length / t.length < 0.6) continue;
    out.add(t);
  }
  return [...out].slice(0, 60).join('\n');
}
function navPages() {
  try { const s = fs.readFileSync(path.join(ROOT, 'nav.js'), 'utf8'), b = s.slice(s.indexOf('var PAGES = ['), s.indexOf('];', s.indexOf('var PAGES = [')));
    return [...b.matchAll(/\['([^']+)',\s*'([^']+)'(?:,\s*(null|'[a-z]+'))?/g)].filter(m => !/owner|admin/.test(m[3] || '')).map(m => `${m[1]} - ${m[2]}${m[3] === "'pred'" ? ' (only members given Predictions access)' : ''}`).join('\n'); }
  catch (e) { return ''; }
}

export function siteKnowledge(news = []) {
  if (CACHE && Date.now() - CACHE.at < 10 * 60e3) return CACHE.text;
  const parts = [];
  parts.push('# Pages in the site menu (path - name)\n' + navPages());
  if (news.length) parts.push("# What's new on the site (newest first)\n" + news.slice(0, 60).map(([d, t]) => `${d}: ${t}`).join('\n'));
  const files = [];
  try { for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.html')) files.push(f); } catch (e) {}
  try { for (const f of fs.readdirSync(path.join(ROOT, 'learn'))) if (f.endsWith('.html')) files.push('learn/' + f); } catch (e) {}
  for (const f of files.sort()) {
    const name = f.replace(/\.html$/, '');
    if (SKIP.has(name)) continue;
    let src = ''; try { src = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { continue; }
    if (/<meta[^>]+noindex/i.test(src) && !/^learn\//.test(f) && !['terms', 'privacy'].includes(name)) { /* still useful, keep */ }
    const t = pageText(src).slice(0, 9000), j = scriptLines(src).slice(0, 5000);
    const url = '/' + (name === 'index' ? '' : name);
    parts.push(`# Page ${url}\n${t}${j ? '\n## Help text this page shows\n' + j : ''}`);
  }
  const text = parts.join('\n\n');
  CACHE = { at: Date.now(), text };
  return text;
}
