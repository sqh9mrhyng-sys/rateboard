// What the Ask helper can read: page buttons drawn in script, the two swap answers it missed, and no owner pages or buttons.
import { sitePage, siteIndex, buttonLines } from '../../lib/aikb.js'; let bad = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) bad++; };
const sw = sitePage('/swaps').text, g = siteIndex();
ok('Lock to 1st pick is in the glossary and on the page with its hint', /Lock to 1st pick/.test(g) && /Lock to 1st pick: Only give this pass in a swap for your 1st pick/.test(sw));
ok('marking a pack used: Packs today, free again at 7am ET', /Packs today → search the pass/.test(g) && /Used a pack elsewhere/.test(sw));
ok('other pages too', /Optimize further/.test(sitePage('/otd').text) && /Undo skip/.test(sw));
ok('no owner pages', !sitePage('/admin-tools') && !/\/admin-tools/.test(g));
ok('no owner buttons', !['/board', '/predictions', '/swaps'].some(p => /Delete account|Restore account|Give access|Send now/.test(sitePage(p).text.split('## Buttons')[1] || '')));
ok('a button with a changing label', buttonLines(`<script>x = \`<button class="\${a ? 'b' : ''}" title="Only this one, please">\${on ? 'Turn off' : 'Turn on'}</button>\`</script>`) === 'Turn off / Turn on: Only this one, please');
console.log(bad ? bad + ' failed' : 'ai-kb: all passed', '| fixed reading', g.length, 'chars, /swaps', sw.length); process.exit(bad ? 1 : 0);
