/* Knowledge for the site's AI helper (Dennis, 2026-12-18): built from the site's own pages, read
   from disk and rebuilt every 10 minutes, so answers follow the pages as they change. Only page
   text and the help lines in page scripts - no member data. Private pages are left out. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['admin', 'admin-tools', 'supportbar', 'numbers', 'requests', 'send', 'fantasy', 'ai', 'googleb3019f54ae9f3f2a', '404', 'offline']);
let CACHE = null;
/* Terms members ask about most, in the site's and Real's own words (2026-12-18: the bot garbled "what is a 160"
   when this was spread over several pages). Keep it in step with the pages. */
const GLOSSARY = `# Terms members use (short definitions - the pages below have the detail)
- Swap: collectors trade packs - you open a pack of a player someone else is building, and they open one of yours; every card counts toward a pass's rating no matter whose pack it came from. Rax Academy matches swap partners on /swaps; a swap usually costs about 241 rax.
- 160: for a pack that didn't find a swap. Selling a 160: the buyer takes all the cards for the minimum, and you send 160 back on a random unowned card. Buying a 160: you offer the minimum on the cards from the seller's pack, and they send you 160 back (shown on the site as "160 back · 271"). On Rax Academy it's step 6 "160s / Niche" on /swaps, using the same hours and limits as swaps.
- Niche: niche players are ones fewer than 30 other active swappers own. Members who opt in may be asked, at some of their swap times, to buy a player they don't own and a pack of him for the member who asked; that member pays full price for the cards.
- Lock to 1st pick (shows "1st pick only" when on): a button on each of the member's own passes on /swaps, under Your passes. A locked pass is only given in a swap that gets them their top pick (the first player on their list), never for their other picks or as a 160. It stays on until tapped again.
- Marking a pack as already opened for someone today: packs given in the site's own swaps are counted automatically. For one opened outside the site, /swaps → Your swaps → Packs today → search the pass and tap it; it isn't given in a new swap for the rest of that swap day and is free again by itself at 7am ET (3am Alaska). A swap already scheduled with it stays. "Maxed out today? Give nothing in" (Your passes) does the same for a whole sport. "Skip today" is different: it stops swaps that get them one of their picks, not packs they give.
- Player pack: a pack of one player's cards on Real; a player only has one when he has 10+ plays in that season's pool (pack_odds says). FC and UFC players have no player packs.
- Real Pro: needed to buy or sell on Bulk; without it marketplace access is very limited.
- OTD passes / old passes: passes from past seasons (they earn through OTD, not live games). "Include OTD passes" or "previous season passes" means past-season passes.
- OTD (On This Day): in Real you can claim rax from passes of past seasons, based on what the player or team earned on the same date in history; the pass must be Common or better (Real's docs: 2 guaranteed claims per sport per day). Rax Academy's OTD page breaks down every player's earnings day by day; "3rd OTD" picks are on /polls.
- Bulk: Real's auctions, where passes are sold. Rax Academy tracks Bulk sales and listings in rax per rating point by rarity (Bulk page, price history under Misc, Bulk alerts).
- Rax per rating point: price divided by the card's or pass's rating - how Bulk prices and Board offers are compared.
- Board: members' standing buy offers, in rax per rating point (/board).
- Booster: raises what a pass earns for one game; on a pass above General its multiplier is added to the pass's own. Boosts/Buys (/boosts) suggests which booster goes on which pass.
- Strikes: missed or broken swaps, abuse, spam or gaming the matching can lead to warnings, strikes, a pause or removal; strikes can be appealed on the Swaps page.
- Seasons: NBA and college basketball (CBB) seasons are named by the year they end (2026-27 is 2027); NFL, college football (CFB), NHL, MLB, WNBA, FC and Golf by the year they start (the 2026-27 NHL season is 2026). "Last season" for the NBA is 2026. Always write seasons in full, e.g. "2026-2027 NBA", not "2027".`;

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
  return [...out].slice(0, 40).join('\n');
}
/* Buttons a page draws in script, with the hint they carry (2026-12-31: asked what "Lock to 1st pick" means, the helper had nothing - the
   label was only in the script). Owner and moderator buttons are left out. */
const OWNER_BTN = /account$|access|password|dismiss|apply fix|refunded|resolve|decline|restore|reopen|send now|^ban |unban|strikes|hedge/i;
export function buttonLines(src) {
  const js = [...src.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join('\n'), out = new Set();
  for (const m of js.matchAll(/<button\b((?:[^>$]|\$\{[^}]*\}|\$)*)>([\s\S]{0,300}?)<\/button>/g)) {
    const hint = (/title="([^"$]{12,160})"/.exec(m[1]) || [])[1], labs = [...m[2].matchAll(/'([A-Z0-9][^'<>$]{3,40})'/g)].map(x => x[1]);
    const plain = m[2].replace(/\$\{[^}]*\}/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!labs.length && /^[A-Z][\w' ]{5,40}$/.test(plain)) labs.push(plain);
    const l = labs.filter(x => !OWNER_BTN.test(x)); if (l.length) out.add(ent(l.join(' / ') + (hint ? ': ' + hint : '')));
  }
  return [...out].slice(0, 40).join('\n');
}
function navPages() {
  try { const s = fs.readFileSync(path.join(ROOT, 'nav.js'), 'utf8'), b = s.slice(s.indexOf('var PAGES = ['), s.indexOf('];', s.indexOf('var PAGES = [')));
    return [...b.matchAll(/\['([^']+)',\s*'([^']+)'(?:,\s*(null|'[a-z]+'))?/g)].filter(m => !/owner|admin/.test(m[3] || '')).map(m => `${m[1]} - ${m[2]}${m[3] === "'pred'" ? ' (only members given Predictions access)' : ''}`).join('\n'); }
  catch (e) { return ''; }
}

/* For cost (Dennis, 2026-12-18: "the most used prompts will be multi step"): every step of an answer re-reads the
   fixed material, so it's kept small - the glossary, the menu, recent news and an index of pages with what each
   covers. The bot opens a page's full text with its read_site_page tool when a question needs it. */
let PAGES = null;
function headingsOf(src) {
  const t = [...src.matchAll(/<(h1|h2|h3|summary|legend)[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => ent(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()).filter(x => x.length > 2 && x.length < 60 && !/\$\{|admin/i.test(x));
  return [...new Set(t)].slice(0, 14).join(', ');
}
function loadPages() {
  if (PAGES && Date.now() - PAGES.at < 10 * 60e3) return PAGES;
  const files = [], map = new Map(), SEEN = new Set();
  try { for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.html')) files.push(f); } catch (e) {}
  try { for (const f of fs.readdirSync(path.join(ROOT, 'learn'))) if (f.endsWith('.html')) files.push('learn/' + f); } catch (e) {}
  files.sort((a, b) => (b === 'guide.html') - (a === 'guide.html') || a.localeCompare(b));
  for (const f of files) {
    const name = f.replace(/\.html$/, ''); if (SKIP.has(name)) continue;
    let src = ''; try { src = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { continue; }
    const url = '/' + (name === 'index' ? '' : name), title = ent(((/<title>([^<]*)<\/title>/i.exec(src) || [])[1] || name).replace(/\s*-\s*Rax Academy\s*$/, '')).trim();
    const cap = ['privacy', 'terms'].includes(name) ? 4000 : /^learn\//.test(f) ? 5000 : 12000;
    const t = pageText(src).split('\n').filter(l => { if (l.length > 3 && SEEN.has(l)) return false; SEEN.add(l); return true; }).join('\n').slice(0, cap);
    const j = scriptLines(src).slice(0, 4000);
    const bt = buttonLines(src).slice(0, 1500);
    map.set(url, { url, title, covers: headingsOf(src), text: t + (j ? '\n## Help text this page shows\n' + j : '') + (bt ? '\n## Buttons this page shows\n' + bt : '') });
  }
  PAGES = { at: Date.now(), map };
  return PAGES;
}
export function siteIndex(news = []) {
  const P = loadPages(), parts = [GLOSSARY, '# Pages in the site menu (path - name)\n' + navPages()];
  if (news.length) parts.push("# What's new on the site (newest first)\n" + news.slice(0, 12).map(([d, t]) => `${d}: ${String(t).length > 150 ? String(t).slice(0, 147) + '...' : t}`).join('\n'));
  parts.push('# Every page - open one with read_site_page(path) for its full text and help lines\n' + [...P.map.values()].map(p => { const c = String(p.covers || '').split(', ').filter(x => x && x.toLowerCase() !== String(p.title).toLowerCase()).slice(0, 5).join(', '); return `- ${p.url}: ${p.title}${c ? ' [' + c + ']' : ''}`; }).join('\n'));
  return parts.join('\n\n');
}
export function sitePage(want) {
  const P = loadPages(), w = String(want || '').trim().toLowerCase().replace(/^https?:\/\/[^/]+/, '').replace(/\.html$/, '').replace(/#.*$/, '');
  const k = w.startsWith('/') ? w : '/' + w;
  const p = P.map.get(k) || P.map.get(k.replace(/\/$/, '')) || [...P.map.values()].find(x => x.title.toLowerCase().includes(w.replace(/^\//, '')));
  return p ? { url: p.url, title: p.title, text: p.text } : null;
}

export function siteKnowledge(news = []) {
  if (CACHE && Date.now() - CACHE.at < 10 * 60e3) return CACHE.text;
  const parts = [];

  parts.push('# Pages in the site menu (path - name)\n' + navPages());
  if (news.length) parts.push("# What's new on the site (newest first)\n" + news.slice(0, 60).map(([d, t]) => `${d}: ${t}`).join('\n'));
  const files = [], SEEN = new Set();   // a line already given (footers, menus, repeated notes) is left out the next time
  try { for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.html')) files.push(f); } catch (e) {}
  try { for (const f of fs.readdirSync(path.join(ROOT, 'learn'))) if (f.endsWith('.html')) files.push('learn/' + f); } catch (e) {}
  files.sort((a, b) => (b === 'guide.html') - (a === 'guide.html') || a.localeCompare(b));
  for (const f of files) {
    const name = f.replace(/\.html$/, '');
    if (SKIP.has(name)) continue;
    let src = ''; try { src = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { continue; }
    if (/<meta[^>]+noindex/i.test(src) && !/^learn\//.test(f) && !['terms', 'privacy'].includes(name)) { /* still useful, keep */ }
    // Trimmed for cost (Dennis, 2026-12-18): the legal pages and the learn articles' number tables are long and rarely asked about.
    const cap = ['privacy', 'terms'].includes(name) ? 2500 : /^learn\//.test(f) ? 3000 : 9000;
    let t = pageText(src).split('\n').filter(l => { if (l.length > 3 && SEEN.has(l)) return false; SEEN.add(l); return true; }).join('\n').slice(0, cap);
    const j = scriptLines(src).split('\n').filter(l => { if (SEEN.has(l)) return false; SEEN.add(l); return true; }).join('\n').slice(0, 3000);
    const url = '/' + (name === 'index' ? '' : name);
    parts.push(`# Page ${url}\n${t}${j ? '\n## Help text this page shows\n' + j : ''}`);
  }
  const text = parts.join('\n\n');
  CACHE = { at: Date.now(), text };
  return text;
}
