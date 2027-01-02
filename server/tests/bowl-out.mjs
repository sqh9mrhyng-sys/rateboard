import { bowlOut } from '../../functions/api/swaps.js'; let bad = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) bad++; };
const m = bowlOut('ncaaf', '2027-01-02'), v = Object.values(m); ok('opt-outs out, unlikely doubtful', v.filter(x => x.status === 'Doubtful').length === 4 && v.filter(x => x.status === 'Out').length > 80 && v.some(x => x.note === 'Transfer portal'));
ok('only that day, only CFB', !Object.keys(bowlOut('ncaaf', '2027-01-14')).length && !Object.keys(bowlOut('nfl', '2027-01-02')).length); process.exit(bad ? 1 : 0);
