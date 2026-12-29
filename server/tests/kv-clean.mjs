/* Clearing expired saved values never reads the whole file (server/shims.mjs). node server/tests/kv-clean.mjs */
import { KV } from '../shims.mjs'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kv-')), 'k.db'), kv = new KV(f), web = new KV(f); let bad = 0; const ck = (n, ok, x) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, x ?? ''); };
const big = 'x'.repeat(500000), ins = kv.db.prepare('INSERT INTO kv (k, v, exp) VALUES (?, ?, ?)'), now = Date.now();
kv.db.transaction(() => { for (let i = 0; i < 600; i++) ins.run('big' + i, big, i % 3 ? null : now + 9e6); for (let i = 0; i < 130; i++) ins.run('old' + i, 'v', now - 1000); })();
const old = 'DELETE FROM kv WHERE exp IS NOT NULL AND exp < ?', plan = q => kv.db.prepare('EXPLAIN QUERY PLAN ' + q).all(1).map(r => r.detail).join('; ');
ck('the old way read every row', /^SCAN kv/.test(plan(old)), plan(old)); let t = performance.now(); kv.db.prepare('SELECT COUNT(*) AS n FROM kv WHERE exp IS NOT NULL AND exp < ?').get(now); const tOld = performance.now() - t;
ck('no index yet', !kv.hasIndex()); kv.buildIndex(); ck('index built', web.hasIndex());
const np = plan('DELETE FROM kv WHERE rowid IN (SELECT rowid FROM kv INDEXED BY kv_exp WHERE exp IS NOT NULL AND exp < ? LIMIT 40)'); ck('the new way goes through the index', /kv_exp/.test(np) && !/SCAN kv(?! USING)/.test(np), np);
t = performance.now(); const a = [kv.clean(), kv.clean(), kv.clean(), kv.clean(), kv.clean()], tNew = performance.now() - t; ck('40 at a time, then nothing', a.join() === '40,40,40,10,0', a.join()); ck('quicker than one old read', tNew < tOld, `${tNew.toFixed(1)}ms for all five, was ${tOld.toFixed(1)}ms`);
ck('nothing live was removed', kv.db.prepare('SELECT COUNT(*) AS n FROM kv').get().n === 600);
await web.put('a', '1', { expirationTtl: 60 }); await web.put('b', '2', { expirationTtl: -5 }); await web.put('c', '3'); ck('get: live yes, expired no', (await kv.get('a')) === '1' && (await kv.get('b')) === null && (await kv.get('c')) === '3'); ck('listing still works', (await kv.list({ prefix: 'big', limit: 5 })).keys.length === 5);
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
