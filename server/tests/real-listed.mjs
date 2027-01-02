// A game Real lists in Predictions but missing from the day's schedule is added; games already there are left alone.
import fs from 'node:fs'; import { KV } from '../shims.mjs'; import { addRealListed } from '../../functions/api/swaps.js';
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) { bad++; console.log('  ', JSON.stringify(x)); } };
const f = `/tmp/rl-${process.pid}.db`, kv = new KV(f), env = { RATEBOARD_KV: kv };
await kv.put('pred_recent_v1', JSON.stringify({ 1: { id: 1, sport: 'ncaaf', game: 'TEX @ WAKE', start: '2027-01-02T21:00:00Z' }, 2: { id: 2, sport: 'ncaaf', game: 'OU @ WIS', start: '2027-01-02T17:00:00Z' }, 3: { id: 3, sport: 'ncaaf', game: 'IOWA @ ND', start: null }, 4: { id: 4, sport: 'nba', game: 'GSW @ LAL', start: '2027-01-03T03:30:00Z' }, 5: { id: 5, sport: 'soccer', game: 'ARS @ CHE', start: '2027-01-02T15:00:00Z' } }));
const S = () => ({ at: 1, games: 1, teams: { OU: { opp: 'WIS', oppAb: 'WIS', home: false, at: 'a' }, WIS: { opp: 'OU', oppAb: 'OU', home: true, at: 'a' } } });
const a = await addRealListed(env, 'ncaaf', '2027-01-02', S()); ok('Texas and Wake Forest added, right way round', a.games === 2 && a.teams.TEX.oppAb === 'WAKE' && !a.teams.TEX.home && a.teams.WAKE.home && a.teams.TEX.at === '2027-01-02T21:00:00.000Z', a);
ok('games already there untouched; no start, no game', a.teams.OU.at === 'a' && !a.teams.IOWA && !a.teams.ND); ok('another day: nothing added', (await addRealListed(env, 'ncaaf', '2027-01-03', S())).games === 1);
const n = await addRealListed(env, 'nba', '2027-01-02', { games: 1, teams: { GS: { oppAb: 'LAL' }, LAL: { oppAb: 'GS' } } }); ok('same game under another team code is not doubled (late ET game counts for its ET day)', n.games === 1, n);
ok('a schedule error stays an error, FC untouched', (await addRealListed(env, 'ncaaf', '2027-01-02', { error: 'x' })).error === 'x' && Object.keys((await addRealListed(env, 'soccer', '2027-01-02', { teams: {} })).teams).length === 0);
for (const y of ['', '-wal', '-shm']) fs.rmSync(f + y, { force: true }); console.log(bad ? bad + ' failed' : 'real-listed: all passed'); process.exit(bad ? 1 : 0);
