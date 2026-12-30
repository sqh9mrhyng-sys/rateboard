/* My Analytics: starts the small helper processes (rebuild, backup, restore). They get no secrets and low priority. */
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); export const DATA = () => process.env.DATA_DIR || '/opt/rax/data', OUT = () => path.join(DATA(), 'mine');
export const FILES = { core: 'core.json.gz', cards: 'cards.json.gz', daily: 'daily.json.gz' }, SHARED = { ...FILES, core: 'core-share.json.gz' };   // what the view-only link gets (share.js)
/* One at a time across every process: a lock file, ignored once it's 10 minutes old. */
export function helper(kind, ...args) { return new Promise((res) => { const dir = OUT(), lock = path.join(dir, kind + '.lock'); try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); } catch (e) {}
  try { if (Date.now() - fs.statSync(lock).mtimeMs < 600000) return res({ busy: true }); fs.unlinkSync(lock); } catch (e) {} try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); } catch (e) { return res({ busy: true }); }
  let out = '', err = ''; const p = spawn('nice', ['-n', '12', process.execPath, '--max-old-space-size=700', path.join(HERE, kind === 'build' ? 'build.mjs' : 'backup.mjs'), DATA(), ...args], { env: { PATH: process.env.PATH, HOME: '/tmp' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const end = o => { try { fs.unlinkSync(lock); } catch (e) {} res(o); }; const kill = setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, 480000); p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err = (err + d).slice(-2000); });
  p.on('error', e => { clearTimeout(kill); end({ error: String(e.message).slice(0, 200) }); }); p.on('close', c => { clearTimeout(kill); if (c) return end({ error: (err || 'stopped').slice(-400) }); try { end(JSON.parse(out.trim().split('\n').pop())); } catch (e) { end({ ok: 1 }); } }); }); }
