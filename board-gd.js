/* Rax Academy: Game data explorer, loaded on demand by board.html (split out 2026-12-17 to make the board open faster).
   Shares board.html's globals ($, me, toast, CB_SEASON_SPAN, seasonLabel, CB_SPORT_LABEL...). */


// Always present, whatever the sport - these are the figures every sport has.
const CB_CORE_COLS = [
  ['player','Player','l'], ['sport','Sport','l'], ['team','Team','l'], ['season','Season'], ['games','G'],
  ['rax','Rax'], ['raxPerGame','Rax/G'], ['bestRax','Best'],
  ['owners','Owners'], ['ownersChange','7d'],
  ['rating','Rating'], ['ratingPerGame','Rtg/G']
];

// Sport-specific box score columns. Only sports whose data has actually been
// looked at are listed; anything else shows the core columns until its first
// season lands and the real shape can be checked.
const CB_BASKETBALL = [
  ['min','MIN'], ['pts','PTS'], ['reb','REB'], ['ast','AST'],
  ['stl','STL'], ['blk','BLK'], ['tov','TO'], ['fantasyPts','FP']
];
const CB_SPORT_STATS = { ncaam: CB_BASKETBALL, nba: CB_BASKETBALL, wnba: CB_BASKETBALL };
const cbStats = sp => CB_SPORT_STATS[sp] || [];

/* Every game: who, when, what it earned, then the sport's own box line.
   The line is not fixed any more - each sport files its numbers under its
   own labels, which the log now keeps as they come, so the columns after
   W/L are built from whatever the rows on screen actually carry. */
const CB_GAME_COLS = [
  ['day','Date','l'], ['player','Player','l'], ['sport','Sport','l'],
  ['team','Team','l'], ['rax','Rax'], ['rating','Rating'],
  ['opponent','Opp','l'], ['homeAway','H/A','l'], ['result','W/L','l']
];

/* Where a sport's own labels should sit, and what to call them on screen.
   Anything a row carries that is not listed still shows, after these, under
   the label Real gives it - so a sport nobody has mapped yet is readable
   rather than blank. */
const CB_STAT_ORDER = {
  nhl: [['toi','TOI'], ['pts','P'], ['goal','G'], ['ast','A'], ['+/-','+/-'], ['pim','PIM'],
        ['sog','SOG'], ['hits','HITS'], ['blks','BLK'], ['gva','GVA'], ['tka','TKA'],
        ['fo','FO'], ['pp toi','PP/TOI'], ['sh toi','SH/TOI']],
  nfl: [['cmp','CMP'], ['pyds','PYDS'], ['ptd','PTD'], ['int','INT'],
        ['car','CAR'], ['ruyds','RUYDS'], ['rutd','RUTD'],
        ['rec','REC'], ['reyds','REYDS'], ['retd','RETD'], ['tgt','TGT'], ['yac','YAC'],
        ['lng','LNG'], ['yds','YDS'], ['td','TD'], ['fl','FL'],
        ['tkl','TKL'], ['sack','SACK'], ['ff','FF']],
  nba: [['min','MIN'], ['pts','PTS'], ['reb','REB'], ['ast','AST'],
        ['stl','STL'], ['blk','BLK'], ['to','TO'], ['+/-','+/-'],
        ['fg','FG'], ['3fg','3FG'], ['fts','FT']],
  mlb: [['ab','AB'], ['r','R'], ['h','H'], ['rbi','RBI'], ['hr','HR'], ['bb','BB'],
        ['k','K'], ['sb','SB'], ['avg','AVG'],
        ['ip','IP'], ['er','ER'], ['era','ERA']]
};
CB_STAT_ORDER.ncaam = CB_STAT_ORDER.nba;
CB_STAT_ORDER.wnba = CB_STAT_ORDER.nba;
CB_STAT_ORDER.ncaaf = CB_STAT_ORDER.nfl;

// What each heading means. The core half never changes; the rest is added
// for whichever sports are on screen.
const CB_KEY_CORE = [
  ['Season', 'Which season the row is for — a player picked across several seasons gets a row each'],
  ['Conf', 'Conference, for college sports'],
  ['G', 'Games played'],
  ['Rax', 'Total rax earned — whole numbers, as the app pays them'],
  ['Rax/G', 'Rax per game'],
  ['Best', 'Most rax earned in a single game'],
  ['Owners', 'People holding this card, from the most recent daily snapshot'],
  ['7d', 'Change in owners over the past week — blank until a week of snapshots exists'],
  ['Rating', 'Total performance rating, the score the app shows on a card'],
  ['Rtg/G', 'Rating per game']
];
const CB_KEY_SPORT = {
  ncaam: [['MIN','Minutes per game'], ['PTS','Points per game'], ['REB','Rebounds per game'],
          ['AST','Assists per game'], ['STL','Steals per game'], ['BLK','Blocks per game'],
          ['TO','Turnovers per game'], ['FP','Fantasy points per game']]
};
CB_KEY_SPORT.nba = CB_KEY_SPORT.ncaam;
CB_KEY_SPORT.wnba = CB_KEY_SPORT.ncaam;
/* Hockey, football and baseball file their box scores under their own
   labels, which the log now keeps. These are what those headings mean. */
CB_KEY_SPORT.nhl = [
  ['TOI','Time on ice'], ['P','Points — goals plus assists'], ['G','Goals'], ['A','Assists'],
  ['+/-','Plus-minus'], ['PIM','Penalty minutes'], ['SOG','Shots on goal'], ['HITS','Hits'],
  ['BLK','Shots blocked'], ['GVA','Giveaways'], ['TKA','Takeaways'],
  ['FO','Faceoffs won / taken'], ['PP/TOI','Time on ice on the power play'],
  ['SH/TOI','Time on ice short-handed'], ['FP','Fantasy points']
];
CB_KEY_SPORT.nfl = [
  ['CMP','Completions / attempts'], ['PYDS','Passing yards'], ['PTD','Passing touchdowns'],
  ['INT','Interceptions'], ['CAR','Carries'], ['RUYDS','Rushing yards'],
  ['RUTD','Rushing touchdowns'], ['REC','Receptions'], ['REYDS','Receiving yards'],
  ['RETD','Receiving touchdowns'], ['TGT','Targets'], ['YAC','Yards after catch'],
  ['LNG','Longest play'], ['YDS','Yards'], ['TD','Touchdowns'], ['FL','Fumbles lost'],
  ['TKL','Tackles'], ['SACK','Sacks'], ['FF','Forced fumbles'], ['FP','Fantasy points']
];
CB_KEY_SPORT.ncaaf = CB_KEY_SPORT.nfl;
CB_KEY_SPORT.mlb = [
  ['AB','At bats'], ['R','Runs'], ['H','Hits'], ['RBI','Runs batted in'], ['HR','Home runs'],
  ['BB','Walks'], ['K','Strikeouts'], ['SB','Stolen bases'], ['AVG','Batting average'],
  ['IP','Innings pitched'], ['ER','Earned runs'], ['ERA','Earned run average'],
  ['FP','Fantasy points']
];

const CB_KEY_GAMES = [
  ['Date','Day the game was played'], ['Opp','Opponent'], ['H/A','Home or away'],
  ['W/L','Result'], ['Rax','Rax earned for that game'], ['Rating','Rating for that game'],
  ['+/-','Plus-minus'], ['FG','Field goals made / attempted'], ['3FG','Three-pointers made / attempted'],
  ['FT','Free throws made / attempted'], ['TS%','True shooting percentage'],
  ['FP','Fantasy points'], ['Cmts','Comments on that game in the app']
];

// Golf has no opponent, no home or away, and no win or loss, so those filters
// are hidden for it. Conferences only mean anything for the college sports.
const CB_NO_MATCHUP = ['golf', 'tennis', 'ufc'];
const CB_COLLEGE = ['ncaam', 'ncaaf'];
// Sports whose "conference" column is really a league, and what to call it.
const CB_GROUP_LABEL = { ncaam:'conference', ncaaf:'conference', soccer:'league' };
const CB_HAS_GROUP = ['ncaam', 'ncaaf', 'soccer'];
// Postseason is called different things by different sports.
const CB_POST_LABEL = { soccer: 'World Cup' };

// Card levels. Only the multiplier changes what a card is worth on this
// screen - the rating is carried for reference and nothing is computed from it.
// ---- PGA tournament names, by the Sunday the event finished -------------
// Typed in by hand rather than read from Real. Everything in the first block
// was confirmed against real event data; the majors below come from the tour
// schedule. Anything not listed here shows as its date, so adding a line is
// all it takes to name another event - and correcting a wrong one is a one
// line edit.
const GOLF_EVENTS = {
  // 2024, confirmed
  '2024-01-07':'The Sentry',
  '2024-01-14':'Sony Open in Hawaii',
  '2024-07-07':'John Deere Classic',
  '2024-07-14':'Genesis Scottish Open',
  '2024-07-21':'The Open Championship',
  '2024-07-28':'3M Open',
  '2024-08-11':'Wyndham Championship',
  '2024-08-18':'FedEx St. Jude Championship',
  '2024-08-25':'BMW Championship',
  '2024-09-01':'TOUR Championship',
  '2024-09-15':'Procore Championship',
  '2024-10-06':'Sanderson Farms Championship',
  '2024-10-13':'Black Desert Championship',
  '2024-11-10':'World Wide Technology Championship',
  '2024-11-17':'Butterfield Bermuda Championship',
  '2024-11-24':'The RSM Classic',
  '2024-12-08':'Hero World Challenge',

  // The majors, from the schedule
  '2022-04-10':'Masters Tournament',
  '2022-05-22':'PGA Championship',
  '2022-06-19':'U.S. Open',
  '2022-07-17':'The Open Championship',
  '2023-04-09':'Masters Tournament',
  '2023-05-21':'PGA Championship',
  '2023-06-18':'U.S. Open',
  '2023-07-23':'The Open Championship',
  '2024-04-14':'Masters Tournament',
  '2024-05-19':'PGA Championship',
  '2024-06-16':'U.S. Open',
  '2025-04-13':'Masters Tournament',
  '2025-05-18':'PGA Championship',
  '2025-06-15':'U.S. Open',
  '2025-07-20':'The Open Championship',
  '2026-04-12':'Masters Tournament',
  '2026-05-17':'PGA Championship',
  '2026-06-21':'U.S. Open',
  '2026-07-19':'The Open Championship'
};

// The four majors, for the rule that 2022's are left out of the all time view.
const GOLF_MAJORS = new Set(['Masters Tournament', 'PGA Championship',
                             'U.S. Open', 'The Open Championship']);
const GOLF_SKIP_MAJOR_SEASON = 2022;

const CB_LEVELS = [
  ['Common', 2, 10], ['Uncommon', 3, 20], ['Rare', 4, 50], ['Epic', 10, 100],
  ['Legendary 1', 25, 380], ['Legendary 2', 28, 520], ['Legendary 3', 32, 720],
  ['Legendary 4', 35, 1000], ['Legendary 5', 40, 1180],
  ['Mystic 1', 75, 1380], ['Mystic 2', 79, 1560], ['Mystic 3', 83, 1760],
  ['Mystic 4', 87, 1980], ['Mystic 5', 91, 2220], ['Mystic 6', 95, 2480],
  ['Mystic 7', 98, 2760], ['Mystic 8', 101, 3000], ['Mystic 9', 103, 3180],
  ['Mystic 10', 105, 3250],
  ['Iconic 1', 150, 3380], ['Iconic 2', 153, 3820], ['Iconic 3', 156, 4320],
  ['Iconic 4', 159, 4920], ['Iconic 5', 163, 5620], ['Iconic 6', 167, 6420],
  ['Iconic 7', 171, 7320], ['Iconic 8', 175, 8320], ['Iconic 9', 180, 9420],
  ['Iconic 10', 185, 10620], ['Iconic 11', 190, 12000], ['Iconic 12', 196, 13600],
  ['Iconic 13', 202, 15400], ['Iconic 14', 208, 17500], ['Iconic 15', 214, 19900],
  ['Iconic 16', 220, 22700], ['Iconic 17', 226, 26000], ['Iconic 18', 233, 29000],
  ['Iconic 19', 240, 34500], ['Iconic 20', 250, 40000]
];
// How much of a loadout's rax may be lost to the daily cap before the builder
// stops adding players. Zero means it will only add a card that costs nothing;
// the Players tab lets this be raised.
const LK_WASTE_DEFAULT = 0;
function wasteCap(all){
  const v = Number(all && all.cap);
  return Number.isFinite(v) && v >= 0 && v <= 90 ? v / 100 : LK_WASTE_DEFAULT;
}
const LOADOUT_KEY  = 'rateboard_loadout_v1';    // the single-loadout version
const LOADOUTS_KEY = 'rateboard_loadouts_v2';

// Several named loadouts, each with its own claims-per-day setting. Anything
// left behind by the single-loadout version is carried over on first read.
function loadoutsRead(){
  let d = null;
  try { d = JSON.parse(localStorage.getItem(LOADOUTS_KEY) || 'null'); } catch(e){}
  if(d && d.sets && Object.keys(d.sets).length){
    if(!d.sets[d.active]) d.active = Object.keys(d.sets)[0];
    return d;
  }
  let old = [];
  try { old = JSON.parse(localStorage.getItem(LOADOUT_KEY) || '[]') || []; } catch(e){}
  return { active: 'Loadout 1', sets: { 'Loadout 1': { claims: 3, cards: old } } };
}
function loadoutsWrite(d){
  try { localStorage.setItem(LOADOUTS_KEY, JSON.stringify(d)); } catch(e){}
}
function loadoutCur(d){
  if(!d.sets[d.active]) d.sets[d.active] = { claims: 3, cards: [] };
  const set = d.sets[d.active];
  if(!Array.isArray(set.cards)) set.cards = [];
  if(set.claims !== 2 && set.claims !== 3) set.claims = 3;
  return set;
}

// How Real's daily claims actually work: two per sport per day, and then one
// more that is a single claim across every sport put together. So three NFL
// and three FC on the same day is two NFL, two FC, and the best one left over
// from either - five claims, not six. The year is not part of a day, so cards
// from different seasons that played on the same day of the year compete.
function scoreDay(list, claims){ const r = OTDCalc.scoreDay(list, claims); return { earned: r.earned, missed: r.total - r.earned }; }   // otdcalc.js

function claimDays(cards, claims){
  const byDay = new Map();
  cards.forEach((c, i) => {
    for(const g of (c.games || [])){
      const raw = String(g[0] || '');
      const day = raw.length > 5 ? raw.slice(5, 10) : raw;
      const rax = Math.round((Number(g[1]) || 0) * (Number(c.mult) || 1));
      if(!day || !rax) continue;
      if(!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push({ i, sport: c.sport, season: c.season, name: c.name,
                            level: c.level, mult: c.mult, rax });
    }
  });

  const out = new Map();
  for(const [day, list] of byDay){
    const bySport = new Map();
    for(const r of list){
      if(!bySport.has(r.sport)) bySport.set(r.sport, []);
      bySport.get(r.sport).push(r);
    }
    const rows = [], spare = [];
    for(const rs of bySport.values()){
      rs.sort((a, b) => b.rax - a.rax);
      rs.forEach((r, n) => {
        if(n < 2) rows.push(Object.assign({ counts: true, slot: 'sport' }, r));
        else spare.push(r);
      });
    }
    spare.sort((a, b) => b.rax - a.rax);
    spare.forEach((r, n) => {
      rows.push(Object.assign({ counts: claims >= 3 && n === 0, slot: 'extra' }, r));
    });

    let earned = 0, missed = 0;
    for(const r of rows){ if(r.counts) earned += r.rax; else missed += r.rax; }
    rows.sort((a, b) => (b.counts - a.counts) || (b.rax - a.rax));
    out.set(day, { earned, missed, rows });
  }
  return out;
}

// Adds whichever candidate gains the most claimable rax next, and stops before
// the waste goes past the ceiling. Everyone is compared at one card level, so
// the answer is about which players to hold rather than which to upgrade.
function optimiseLoadout(pool, claims, opts){
  const cap = (opts && opts.maxWaste != null ? opts.maxWaste : 0.10);
  const maxCards = (opts && opts.maxCards) || 20;
  const anchor = (opts && opts.anchor) || null;

  const days = new Map();         // day -> [{sport, rax}] already chosen
  const base = new Map();         // day -> its current {earned, missed}
  let claimed = 0, missed = 0;
  const chosen = [];

  const spread = cand => {
    const byDay = new Map();
    for(const [day, rax] of cand.games){
      if(!rax) continue;
      if(!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push({ sport: cand.sport, rax });
    }
    return byDay;
  };

  const gain = cand => {
    let dC = 0, dM = 0;
    for(const [day, extra] of spread(cand)){
      const was = base.get(day) || { earned: 0, missed: 0 };
      const now = scoreDay((days.get(day) || []).concat(extra), claims);
      dC += now.earned - was.earned;
      dM += now.missed - was.missed;
    }
    return { dC, dM };
  };

  const take = cand => {
    for(const [day, extra] of spread(cand)){
      const merged = (days.get(day) || []).concat(extra);
      days.set(day, merged);
      const now = scoreDay(merged, claims);
      const was = base.get(day) || { earned: 0, missed: 0 };
      claimed += now.earned - was.earned;
      missed  += now.missed - was.missed;
      base.set(day, now);
    }
    chosen.push(cand);
  };

  const left = pool.slice();
  if(anchor){
    const at = left.findIndex(c => c.key === anchor);
    if(at >= 0) take(left.splice(at, 1)[0]);
  }

  while(chosen.length < maxCards && left.length){
    let best = -1, bestGain = 0;
    for(let i = 0; i < left.length; i++){
      const d = gain(left[i]);
      if(d.dC <= bestGain) continue;
      const tot = claimed + d.dC + missed + d.dM;
      if(tot > 0 && (missed + d.dM) / tot > cap) continue;   // would break the ceiling
      best = i; bestGain = d.dC;
    }
    if(best < 0) break;
    take(left.splice(best, 1)[0]);
  }

  return { chosen, claimed, missed,
           waste: claimed + missed > 0 ? missed / (claimed + missed) : 0 };
}

async function cbbPanel(){
  const st = { mode: cbView === 'otd' && new URLSearchParams(location.search).get('m') === 'games' ? 'games' : 'players', sort:'rax', dir:'desc', offset:0, limit:100,
               q:'', team:'', conference:'', position:'', seasonType:'', homeAway:'', result:'',
               from:'', to:'', minGames:'', playedOnly:'', exact:false,
               minOwners:'', maxOwners:'', minRax:'', maxRax:'',
               pairs:[], extra:[] };
  let available = [];

  const only = packOnly(), OT = cbView === 'otd';   // OT (2026-12-22): OTD's By player / Every game, with their own bar and table; Game data is as it was
  // Pack data has its own page, so Game data never opens on its hidden tab (2026-12-17: it opened on By player for
  // accounts with pack data - Golf comes first now).
  const tabsOk = dataTabs().filter(t => cbView === 'otd' ? CB_OTD_TABS.includes(t) : !CB_OTD_TABS.includes(t)).filter(t => t !== 'pack' || only);
  if(!tabsOk.includes(st.mode)) st.mode = tabsOk[0] || 'pack';
  const cbFilters = `
    <div class="dtbar">
      <select class="field" id="cb-conf"><option value="">Any conference</option></select>
      <select class="field" id="cb-team"><option value="">Any team</option></select>
      <select class="field" id="cb-pos" title="Position in that game - SP is a pitcher's starts"><option value="">Any position</option></select>
      <select class="field" id="cb-type">
        <option value="">Reg + post</option>
        <option value="regularseason">Regular only</option>
        <option value="postseason">Postseason only</option>
      </select>
      <select class="field" id="cb-ha"><option value="">Home + away</option>
        <option value="home">Home</option><option value="away">Away</option></select>
      <select class="field" id="cb-res"><option value="">W + L</option>
        <option value="W">Wins</option><option value="L">Losses</option></select>
    </div>
    <div class="dtbar">
      <input class="field" id="cb-from" placeholder="From MM-DD" autocomplete="off" style="flex:0 1 120px">
      <input class="field" id="cb-to" placeholder="To MM-DD" autocomplete="off" style="flex:0 1 120px">
      <button class="btn-ghost" id="cb-exact" aria-pressed="false">Exact dates</button>
      <input class="field" id="cb-mg" placeholder="Min games" inputmode="numeric" style="flex:0 1 110px">
      <button class="btn-ghost" id="cb-played" aria-pressed="false">Played only</button>
    </div>
    <div class="dtbar">
      <input class="field" id="cb-mino" placeholder="Min owners" inputmode="numeric" style="flex:0 1 120px">
      <input class="field" id="cb-maxo" placeholder="Max owners" inputmode="numeric" style="flex:0 1 120px">
      <input class="field" id="cb-minr" placeholder="Min rax" inputmode="numeric" style="flex:0 1 110px">
      <input class="field" id="cb-maxr" placeholder="Max rax" inputmode="numeric" style="flex:0 1 110px">
    </div>
`;
  const box = pageShell(only ? 'Pack data' : cbView === 'otd' ? 'OTD' : 'Game data', `
    ${OT ? `<div class="ot-bar" id="ot-bar">
      <button class="ot-b" id="ot-se" aria-expanded="false" aria-controls="cb-seasons"><span>Seasons</span><b id="ot-sel">Loading</b></button>
      <input class="ot-f" id="cb-q" type="search" placeholder="Search a player" aria-label="Search a player" autocomplete="off">
      <select class="ot-f" id="cb-vm" aria-label="Simple or custom"><option value="simple">Simple</option><option value="custom">Custom</option></select>
      <button class="ot-b" id="cb-rar" aria-expanded="false">Rarities</button>
      <button class="ot-b" id="ot-fl" aria-expanded="false">Filters <span id="cb-fn"></span></button>
      <button class="ot-b" id="cb-cols" aria-expanded="false">Columns</button>
      <button class="ot-b" id="cb-clear">Clear</button>
      <button class="ot-b pri hide" id="cb-refresh">Show results</button>
      <div class="ot-pop hide" id="cb-seasons"></div>
      <div class="ot-pop hide" id="cb-rarbar"></div>
      <div class="ot-pop hide cb-filt" id="cb-colbar"></div>
      <div class="ot-pop hide" id="cb-more">${cbFilters}</div>
    </div>
    <div class="ot-line"><span id="cb-count" role="status">Loading&hellip;</span><span class="note" id="cb-scope"></span></div>` : `<div class="seg seg-tabs" role="group" aria-label="View">
      <button data-cm="players" aria-pressed="${st.mode === 'players' ? 'true' : 'false'}">By player</button>
      <button data-cm="games" aria-pressed="${st.mode === 'games' ? 'true' : 'false'}">Every game</button>
      <!-- OTD breakdown tab removed (Dennis, 2026-11-25): it's its own page now, under OTD in the menu (/otd). -->
      <button data-cm="pack" class="hide" aria-pressed="${st.mode === 'pack' ? 'true' : 'false'}">Pack data &#8599;</button>
      <button data-cm="golf" aria-pressed="${st.mode === 'golf' ? 'true' : 'false'}">Golf</button>
      <button data-cm="shift" aria-pressed="${st.mode === 'shift' ? 'true' : 'false'}">Rax shift</button>
      <button data-cm="hist" aria-pressed="false">Historical</button>
    </div>
    <div id="cb-seasons"><span class="note">Loading seasons&hellip;</span></div>
    <div class="note" id="cb-scope" style="margin:6px 0"></div>
    <!-- Cleaner layout (2026-11-10): search and the buttons on one line, every
         other filter folded away under "Filters" with a count of those on. -->
    <div class="dtbar cb-filt">
      <input class="field grow" id="cb-q" placeholder="Player name" autocomplete="off">
      <button class="btn-ghost" id="cb-cols">Columns</button>
      <button class="btn-ghost" id="cb-clear">Clear</button>
      <button class="btn" id="cb-refresh" disabled>Up to date</button>
    </div>
    <details class="cb-filt cb-more" id="cb-more"><summary>Filters <span id="cb-fn"></span></summary>${cbFilters}</details>
    <div class="dtbar hide cb-filt" id="cb-colbar"></div>`}
    <div id="cb-golf" class="hide">
      <div class="dtbar">
        <select class="field" id="gf-season"></select>
        <input class="field" id="gf-q" autocomplete="off" spellcheck="false"
               placeholder="Search a tournament or course" style="max-width:260px">
        <span class="note" id="gf-note"></span>
      </div>
      <div id="gf-list"></div>
      <div id="gf-detail"></div>
    </div>
    <div id="cb-pack" class="hide">
      <div id="pk-seasons"><span class="note">Loading seasons&hellip;</span></div>
      <div class="dtbar">
        <input class="field" id="pk-q" autocomplete="off" spellcheck="false"
               placeholder="Search a player" style="max-width:240px">
        <input class="field" id="pk-min" inputmode="numeric" value="10"
               placeholder="Min plays" style="flex:0 1 110px">
        <button class="btn-ghost" id="pk-top" aria-pressed="false">Show Mystic &amp; Iconic</button>
        <button class="btn-ghost" id="pk-truth" aria-pressed="false">True Avg x3</button>
        <button class="btn-ghost" id="pk-refresh">Refresh</button>
        <span class="note" id="pk-note"></span>
      </div>
      <div id="pk-detail"></div>
      <div class="dtbar" id="pk-pager" style="margin-top:8px"></div>
      <p class="note" id="pk-caveat"></p>
      <div class="dtwrap"><table class="dt">
        <thead id="pk-head"></thead><tbody id="pk-body"></tbody></table></div>
    </div>
    <div id="cb-shift" class="hide">
      <p class="note" id="sh-intro"></p>
      <div class="seg seg-2up" role="group" aria-label="Rax shift view" style="margin-bottom:10px">
        <button data-shv="players" aria-pressed="true">By player</button>
        <button data-shv="games" aria-pressed="false">Every game</button>
      </div>
      <div id="sh-seasons"><span class="note">Loading seasons&hellip;</span></div>
      <p class="note" id="sh-scope"></p>
      <div class="dtbar">
        <input class="field" id="sh-q" autocomplete="off" spellcheck="false"
               placeholder="Search a player" style="max-width:220px">
        <input class="field" id="sh-mg" inputmode="numeric" value="20"
               placeholder="Min games" style="flex:0 1 110px">
        <button class="btn-ghost hide" id="sh-all">&larr; All players</button>
        <button class="btn-ghost" id="sh-refresh">Refresh</button>
        <span class="note" id="sh-note"></span>
      </div>
      <p class="note" id="sh-count"></p>
      <div class="dtwrap"><table class="dt">
        <thead id="sh-head"></thead><tbody id="sh-body"></tbody></table></div>
      <div class="dtfoot">
        <span class="note" id="sh-page"></span>
        <span class="hitacts" style="gap:8px">
          <button class="btn-ghost" id="sh-prev">Previous</button>
          <button class="btn-ghost" id="sh-next">Next</button>
          <button class="btn" id="sh-dl">Download this view</button>
        </span>
      </div>
      <details style="margin-top:6px">
        <summary class="note" style="cursor:pointer">How this is worked out</summary>
        <div class="note" id="sh-key" style="margin-top:8px"></div>
      </details>
    </div>
    <div id="cb-hist" class="hide">
      <p class="note" id="hs-intro"></p>
      <div class="seg seg-2up" role="group" aria-label="Historical sport" style="margin-bottom:6px">
        <button data-hss="nfl" aria-pressed="true">NFL</button>
        <button data-hss="nba" aria-pressed="false">NBA</button>
      </div>
      <div class="seg seg-2up" role="group" aria-label="Historical view" style="margin-bottom:10px">
        <button data-hsv="players" aria-pressed="true">By player</button>
        <button data-hsv="games" aria-pressed="false">Every game</button>
      </div>
      <div id="hs-seasons"><span class="note">Loading seasons&hellip;</span></div>
      <p class="note" id="hs-scope"></p>
      <div class="dtbar">
        <input class="field" id="hs-q" autocomplete="off" spellcheck="false"
               placeholder="Search a player" style="max-width:220px">
        <input class="field" id="hs-mg" inputmode="numeric" value="4"
               placeholder="Min games" style="flex:0 1 110px">
        <button class="btn-ghost hide" id="hs-all">&larr; All players</button>
        <button class="btn-ghost" id="hs-refresh">Refresh</button>
        <span class="note" id="hs-note"></span>
      </div>
      <p class="note" id="hs-count"></p>
      <div class="dtwrap"><table class="dt">
        <thead id="hs-head"></thead><tbody id="hs-body"></tbody></table></div>
      <div class="dtfoot">
        <span class="note" id="hs-page"></span>
        <span class="hitacts" style="gap:8px">
          <button class="btn-ghost" id="hs-prev">Previous</button>
          <button class="btn-ghost" id="hs-next">Next</button>
          <button class="btn" id="hs-dl">Download this view</button>
        </span>
      </div>
      <details style="margin-top:6px">
        <summary class="note" style="cursor:pointer">Where these numbers come from</summary>
        <div class="note" id="hs-key" style="margin-top:8px"></div>
      </details>
    </div>
    ${OT ? '' : '<p class="note" id="cb-count">Loading&hellip;</p>'}
    ${OT ? '<div class="ot-g">' : ''}<div class="dtwrap" id="cb-table"><table class="dt"><thead id="cb-head"></thead><tbody id="cb-body"></tbody></table></div>${OT ? '<aside id="ot-side" aria-label="The player picked" aria-live="polite"></aside></div>' : ''}
    <div class="dtfoot" id="cb-foot">
      <span class="note" id="cb-page"></span>
      <span class="hitacts" style="gap:8px">
        ${OT ? '<button class="ot-b" id="ot-more">Show 100 more</button>' : ''}<button class="btn-ghost${OT ? ' hide' : ''}" id="cb-prev">Previous</button>
        <button class="btn-ghost${OT ? ' hide' : ''}" id="cb-next">Next</button>
        <button class="${OT ? 'ot-b' : 'btn'}" id="cb-dl">Download this view</button>
      </span>
    </div>
    <details id="cb-key" style="margin-top:6px">
      <summary class="note" style="cursor:pointer">What the columns mean</summary>
      <div class="note" id="cb-key-body" style="margin-top:8px"></div>
    </details>`);
  box.querySelector('.modal').classList.add('wide');
  // The same six tabs in the same place as on /otd (2026-12-22).
  if(OT) box.querySelector('.panel-hd').insertAdjacentHTML('beforeend', `<div class="otabs" id="og-top" role="group" aria-label="OTD views"><a href="/otd?tab=b">Breakdown</a><a href="/otd?tab=l">Loadouts</a><a href="/otd?tab=o">Optimized</a><a href="/otd?tab=p">Prebuilt</a><i aria-hidden="true"></i>`
    + `<button data-cm="players" aria-pressed="${st.mode === 'players'}">By player</button><button data-cm="games" aria-pressed="${st.mode === 'games'}">Every game</button></div>`);
  // How many of the folded-away filters are on, shown on the "Filters" line.
  const cbFiltCount = () => {
    let n = 0;
    for (const id of ['cb-conf','cb-team','cb-pos','cb-type','cb-ha','cb-res','cb-from','cb-to','cb-mg','cb-mino','cb-maxo','cb-minr','cb-maxr']) {
      const el = box.querySelector('#' + id); if (el && el.value && !el.classList.contains('hide') && el.style.display !== 'none') n++; }
    for (const id of ['cb-exact','cb-played']) { const el = box.querySelector('#' + id); if (el && el.getAttribute('aria-pressed') === 'true') n++; }
    const f = box.querySelector('#cb-fn'); if (f) f.textContent = n ? n + ' on' : '';
  };
  ['input','change','click'].forEach(ev => box.addEventListener(ev, () => setTimeout(cbFiltCount, 0)));
  setTimeout(cbFiltCount, 300);

  const $b = sel => box.querySelector(sel);
  const sportsOn = () => [...new Set(st.pairs.map(p => p.split('|')[0]))];

  // With one sport, its own stats show. With several, only the ones they all
  // share stay on — the rest can be put back from the Columns button.
  function consensusStats(){
    const sps = sportsOn();
    if(!sps.length) return [];
    let keep = cbStats(sps[0]).map(c => c[0]);
    for(const sp of sps.slice(1)){
      const theirs = cbStats(sp).map(c => c[0]);
      keep = keep.filter(k => theirs.includes(k));
    }
    return keep;
  }
  function allStats(){
    const seen = new Map();
    for(const sp of sportsOn()) for(const c of cbStats(sp)) seen.set(c[0], c);
    return [...seen.values()];
  }
  /* The stat columns for whatever is on screen. A sport's own labels come
     first in the order its line reads best, then anything else the rows
     carry, so a sport nobody has mapped is still legible. Worked out from
     the page rather than declared, because the labels differ by sport and,
     in football, by position. */
  let gameStatCols = [];
  const gameStatText = new Set();
  function statsOf(r){
    if(r.__s) return r.__s;
    let o = {};
    try { o = r.stats ? JSON.parse(r.stats) : {}; } catch(e){ o = {}; }
    r.__s = o;
    return o;
  }
  function buildGameStatCols(rows){
    gameStatText.clear();
    const seen = new Map();
    for(const r of rows){
      const o = statsOf(r);
      for(const k in o){
        if(!seen.has(k)) seen.set(k, k.toUpperCase());
        if(typeof o[k] === 'string') gameStatText.add(k);
      }
    }
    const sps = [...new Set(rows.map(r => r.sport))];
    const out = [], used = new Set();
    for(const sp of sps) for(const [k, label] of (CB_STAT_ORDER[sp] || [])){
      if(seen.has(k) && !used.has(k)){ used.add(k); out.push(['stat:' + k, label]); }
    }
    for(const [k, label] of seen) if(!used.has(k)) out.push(['stat:' + k, label]);
    out.push(['fantasyPts', 'FP']);
    out.push(['comments', 'Cmts']);   // comments on that game in the app, every sport
    gameStatCols = out;
  }

  /* Every column can be switched off (Dennis, 2026-11-12), per view, remembered
     on this device. The player column always stays. */
  const CB_HIDE_KEY = 'cb_hidecols_v1';
  let hideCols = {}; try { hideCols = JSON.parse(localStorage.getItem(CB_HIDE_KEY) || '{}') || {}; } catch (e) {}
  const hiddenNow = () => new Set(hideCols[st.mode === 'games' ? 'games' : 'players'] || []);
  /* Simple / Custom (Dennis, 2026-11-25): Simple is rank, player, sport, season, games and rax - no filters or
     column settings. Custom is everything as before. Remembered on this device. */
  const VM_KEY = 'cb_otd_vm_v1';
  let VM = (() => { try { return localStorage.getItem(VM_KEY) === 'custom' ? 'custom' : 'simple'; } catch (e) { return 'simple'; } })();
  const simpleOn = () => cbView === 'otd' && VM === 'simple';
  const CB_SIMPLE_COLS = [['player','Player','l'], ['sport','Sport','l'], ['season','Season'], ['games','G'], ['rax','Rax']];
  // Every game on Simple (Dennis, 2026-11-25): rank, date, player (with his Game link), sport, rax, rating, comments.
  const CB_SIMPLE_GAME_COLS = [['day','Date','l'], ['player','Player','l'], ['sport','Sport','l'], ['rax','Rax'], ['rating','Rating'], ['comments','Cmts']];
  /* Rarities (Dennis, 2026-11-25): each rarity picked adds a column after Rax - what a pass at that rarity's first
     level would have earned: rax x its multiplier, held to that level's all-time cap on a finished season. */
  const CB_RAR = [['Common', 2, 1000, 1.2, 1500], ['Uncommon', 3, 1500, 1.4, 3000], ['Rare', 4, 2000, 1.6, 6000], ['Epic', 10, 5000, 2, 12000],
    ['Legendary', 25, 12500, 5, 24000], ['Mystic', 75, 37500, 10, 48000], ['Iconic', 150, Infinity, 20, Infinity]];   // [name, mult, cap, UFC mult, UFC cap]
  const CB_LIVE = new Set(['nba:2027', 'ncaam:2027', 'nfl:2026', 'ncaaf:2026', 'nhl:2026']);
  const RAR_KEY = 'cb_otd_rar_v1';
  let RAR = new Set((() => { try { return JSON.parse(localStorage.getItem(RAR_KEY) || '[]') || []; } catch (e) { return []; } })());
  const rarEarn = (r, name) => { const x = CB_RAR.find(q => q[0] === name), v = Number(r.rax); if(!x || !Number.isFinite(v)) return null;
    const ufc = r.sport === 'ufc', e = v * (ufc ? x[3] : x[1]), cap = ufc ? x[4] : x[2];
    return st.mode === 'players' && !CB_LIVE.has(`${r.sport}:${r.season}`) && e > cap ? { v: cap, capped: true } : { v: e }; };
  function withRar(c){ if(cbView !== 'otd' || !RAR.size) return c; const i = c.findIndex(x => x[0] === 'rax'); if(i < 0) return c;
    return c.slice(0, i + 1).concat(CB_RAR.filter(x => RAR.has(x[0])).map(x => ['rar:' + x[0], x[0]]), c.slice(i + 1)); }
  function cols(){ if(simpleOn()) return withRar((st.mode === 'games' ? CB_SIMPLE_GAME_COLS : CB_SIMPLE_COLS).slice()); const h = hiddenNow(); return withRar(baseCols().filter(c => c[0] === 'player' || !h.has(c[0]))); }
  function applyVM(){ const sv = simpleOn(); for(const id of OT ? ['#cb-cols', '#ot-fl'] : ['#cb-cols', '#cb-more', '#cb-colbar']){ const el = $b(id); if(el) el.classList.toggle('vmhide', sv); }
    const v = $b('#cb-vm'); if(v) v.value = VM; }
  function drawRar(){ const b = $b('#cb-rarbar'); if(!b) return;
    b.innerHTML = '<div class="colgrp"><span class="colh">Add a column for a pass at <span class="note">the rax at that level, held to its all-time cap, before any claim limits</span></span>' + CB_RAR.map(([n]) => `<button class="colt" data-rar="${n}" aria-pressed="${RAR.has(n)}">${n}</button>`).join('')
      + (RAR.size ? '<button class="colt colreset" data-rarclear="1">None</button>' : '') + '</div>';
    $b('#cb-rar').textContent = RAR.size ? `Rarities (${RAR.size})` : 'Rarities'; }
  function baseCols(){
    if(st.mode === 'games') return CB_GAME_COLS.concat(gameStatCols);
    const on = consensusStats().concat(st.extra.filter(k => !consensusStats().includes(k)));
    const byKey = new Map(allStats().map(c => [c[0], c]));
    let core = CB_CORE_COLS.slice();
    if(sportsOn().some(sp => CB_HAS_GROUP.includes(sp))){
      const at = core.findIndex(c => c[0] === 'season');
      const soccerOnly = sportsOn().every(sp => sp === 'soccer');
      core.splice(at, 0, ['conference', soccerOnly ? 'League' : 'Conf', 'l']);
    }
    return core.concat(on.map(k => byKey.get(k)).filter(Boolean));
  }

  function qs(extra){
    const p = new URLSearchParams({ gamelog:'query', mode: st.mode, sort: st.sort, dir: st.dir,
      seasons: st.pairs.map(x => x.replace('|', ':')).join(','),
      limit: st.limit, offset: st.offset });
    const first = (st.pairs[0] || 'ncaam|2026').split('|');
    p.set('sport', first[0]); p.set('season', first[1]);
    for(const k of ['q','team','conference','position','seasonType','homeAway','result','minGames','playedOnly',
                    'minOwners','maxOwners','minRax','maxRax']){
      if(simpleOn() && k !== 'q') continue;   // Simple has no filters: any set in Custom wait there
      if(st[k]) p.set(k, st[k]);
    }
    // Month-day by default, so one window covers every season at once; exact
    // dates are there when a single run of days is what you want.
    if(st.from && !simpleOn()) p.set(st.exact ? 'from' : 'fromMD', st.from);
    if(st.to && !simpleOn())   p.set(st.exact ? 'to'   : 'toMD',   st.to);
    for(const k in (extra||{})) p.set(k, extra[k]);
    return '/api/rax?' + p.toString();
  }

  // One block per sport, opened to reveal its seasons, so a 40-season list
  // doesn't arrive as one wall of chips. Whatever is on stays highlighted and
  // is spelled out underneath, so it's never a guess which data is in view.
  function drawSeasons(){
    if(OT) return otSeasons();
    const bySport = new Map();
    for(const r of available){
      if(!bySport.has(r.sport)) bySport.set(r.sport, []);
      bySport.get(r.sport).push(r.season);
    }
    const open = new Set([...$b('#cb-seasons').querySelectorAll('details[open]')].map(d => d.dataset.sp));
    const html = [...bySport.entries()].map(([sp, seasons]) => {
      const on = seasons.filter(se => st.pairs.includes(`${sp}|${se}`));
      const isOpen = open.size ? open.has(sp) : (on.length > 0 || bySport.size === 1);
      return `<details class="sgrp" data-sp="${esc(sp)}"${isOpen ? ' open' : ''}>`
        + `<summary>${esc(CB_SPORT_LABEL[sp] || sp)}`
        + `<span class="note">${seasons.length} season${seasons.length === 1 ? '' : 's'}</span>`
        + (on.length ? `<span class="tick">${on.length} selected</span>` : '')
        + '</summary><div class="seasons">'
        + `<button class="btn-ghost sall" data-sall="${esc(sp)}">${on.length === seasons.length ? 'Deselect all' : 'Select all'}</button>`
        + seasons.map(se => {
            const key = `${sp}|${se}`;
            return `<button class="btn-ghost" data-pair="${esc(key)}" `
              + `aria-pressed="${st.pairs.includes(key) ? 'true' : 'false'}">`
              + `${esc(seasonLabel(sp, se))}</button>`;
          }).join('')
        + '</div></details>';
    }).join('');
    $b('#cb-seasons').innerHTML = html || '<span class="note">Nothing collected yet.</span>';

    const sps = sportsOn();
    const names = st.pairs.map(k => {
      const [sp, se] = k.split('|');
      return sportSeason(sp, se);
    });
    // Many seasons: a count, with the list one tap away, instead of a paragraph of names.
    const tail = (st.pairs.length > 1 && st.mode === 'players' ? ' Each player gets a row per season.' : '')
      + (sps.length > 1 ? ' Only columns every sport shares are shown.' : '');
    $b('#cb-scope').innerHTML = !st.pairs.length ? 'Pick at least one season.'
      : st.pairs.length <= 3 ? esc(`Showing ${names.join(', ')}.` + tail)
      : `<details class="cb-scl"><summary>Showing <b>${st.pairs.length} seasons</b> across ${sps.length} sport${sps.length === 1 ? '' : 's'}.${esc(tail)}</summary><div style="margin-top:4px">${esc(names.join(' · '))}</div></details>`;
  }

  /* Sports and seasons in one small panel (2026-12-22): it used to be a list that filled the first screen. A line for each
     sport, every season beside it. */
  function otSeasons(){
    const by = new Map(); for(const r of available){ if(!by.has(r.sport)) by.set(r.sport, []); by.get(r.sport).push(r.season); }
    const n = st.pairs.length, names = st.pairs.map(k => sportSeason(...k.split('|'))), sps = sportsOn();
    $b('#ot-sel').textContent = !n ? 'Pick one' : n === 1 ? names[0] : sps.length === 1 ? `${CB_SPORT_LABEL[sps[0]] || sps[0]}, ${n} seasons` : `${n} seasons, ${sps.length} sports`;
    const f = document.activeElement && document.activeElement.closest && document.activeElement.closest('#cb-seasons button'), key = f && (f.dataset.pair || f.dataset.sall);
    $b('#cb-seasons').innerHTML = `<div class="ot-ph"><b>Sports and seasons</b><span class="note">${n ? `${n} picked` : 'Pick at least one'}</span><button class="ot-b" data-snone="1"${n ? '' : ' disabled'}>Clear</button><button class="ot-b pri" data-sdone="1"${n ? '' : ' disabled'}>Show results</button></div>`
      + ([...by].map(([sp, L]) => { const on = L.filter(se => st.pairs.includes(`${sp}|${se}`)).length; return `<div class="ot-sp"><b>${esc(CB_SPORT_LABEL[sp] || sp)}</b><div><button class="ot-c all" data-sall="${esc(sp)}" aria-pressed="${on === L.length}">All</button>${L.map(se => { const k = `${sp}|${se}`; return `<button class="ot-c" data-pair="${esc(k)}" aria-pressed="${st.pairs.includes(k)}">${esc(seasonLabel(sp, se))}</button>`; }).join('')}</div></div>`; }).join('') || '<p class="note">Nothing collected yet.</p>');
    if(key){ const b = $b(`#cb-seasons [data-pair="${key}"], #cb-seasons [data-sall="${key}"]`); if(b) b.focus({ preventScroll: true }); }
    otScope();
  }
  // What these numbers are, said once above the table.
  function otScope(){ const names = st.pairs.map(k => sportSeason(...k.split('|'))), el = $b('#cb-scope'); if(!el) return;
    el.textContent = !st.pairs.length ? '' : (st.mode === 'games' ? 'Base rax each game really earned, before any pass level.' : 'Base rax earned in real games, before any pass level. Open a player for what the pass could claim.') + (RAR.size ? ' Rarity columns are before the claim limits.' : '') + (names.length > 1 && names.length <= 4 ? ` ${names.join(', ')}.` : '') + (names.length > 1 && st.mode === 'players' ? ' One row for each season.' : ''); el.title = names.join(', '); }

  // Golf has no opponent or result; conferences are a college thing. Anything
  // irrelevant to every selected sport is taken off the bar rather than left
  // there returning nothing.
  function applyFilterVisibility(){
    const sps = sportsOn();
    const anyMatchup = sps.some(sp => !CB_NO_MATCHUP.includes(sp));
    const anyCollege = sps.some(sp => CB_HAS_GROUP.includes(sp));
    const words = [...new Set(sps.map(sp => CB_GROUP_LABEL[sp]).filter(Boolean))];
    const oneWord = words.length === 1 ? words[0] : 'conference / league';
    $b('#cb-conf').options[0].textContent = `Any ${oneWord}`;
    $b('#cb-ha').classList.toggle('hide', !anyMatchup);
    $b('#cb-res').classList.toggle('hide', !anyMatchup);
    $b('#cb-conf').classList.toggle('hide', !anyCollege);
    if(!anyMatchup){ st.homeAway = ''; st.result = ''; $b('#cb-ha').value = ''; $b('#cb-res').value = ''; }
    if(!anyCollege){ st.conference = ''; $b('#cb-conf').value = ''; }

    const post = sps.map(sp => CB_POST_LABEL[sp]).filter(Boolean);
    const label = post.length === sps.filter(sp => CB_POST_LABEL[sp] || true).length && post.length
      ? post[0] : 'Postseason';
    const sel = $b('#cb-type');
    sel.options[0].textContent = `Reg + ${label.toLowerCase()}`;
    sel.options[2].textContent = `${label} only`;
  }

  function drawCols(){
    const h = hiddenNow(), base = baseCols();
    const cons = consensusStats();
    const opts = st.mode === 'games' ? [] : allStats().filter(c => !cons.includes(c[0]) && !st.extra.includes(c[0]));
    const off = base.filter(c => c[0] !== 'player' && h.has(c[0])).length;
    $b('#cb-cols').textContent = off ? `Columns · ${off} off` : 'Columns';
    $b('#cb-colbar').innerHTML = `<div class="colgrp"><span class="colh">Shown <span class="note">- tap to hide</span></span>`
      + base.map(([k, label]) => `<button class="colt" data-hcol="${esc(k)}" aria-pressed="${k === 'player' || !h.has(k) ? 'true' : 'false'}"${k === 'player' ? ' disabled' : ''}>${esc(label)}</button>`).join('')
      + (off ? '<button class="colt colreset" data-hcolreset="1">Show all</button>' : '') + '</div>'
      + (opts.length ? `<div class="colgrp"><span class="colh">More stats <span class="note">- tap to add</span></span>`
        + opts.map(([k, label]) => `<button class="colt" data-col="${esc(k)}" aria-pressed="false">+ ${esc(label)}</button>`).join('') + '</div>' : '');
  }

  function drawKey(){
    const sps = sportsOn();
    let rows = CB_KEY_CORE.slice();
    if(st.mode === 'games') rows = CB_KEY_GAMES.slice();
    const extra = [];
    for(const sp of sps) for(const kv of (CB_KEY_SPORT[sp] || [])){
      if(!extra.some(x => x[0] === kv[0]) && !rows.some(x => x[0] === kv[0])) extra.push(kv);
    }
    const shown = cols().map(c => c[1]);
    const all = rows.concat(extra).filter(kv => shown.includes(kv[0]));
    const missing = sps.filter(sp => !CB_KEY_SPORT[sp]);
    $b('#cb-key-body').innerHTML =
      all.map(([k, v]) => `<div><b>${esc(k)}</b>: ${esc(v)}</div>`).join('')
      + (missing.length
          ? `<div style="margin-top:8px;opacity:.75">No column guide yet for ${
              esc(missing.map(s => CB_SPORT_LABEL[s] || s).join(', '))
             } — its data has not been collected and checked, so only the shared columns are shown.</div>`
          : '');
  }

  function drawHead(){
    if(OT){ const mk = '<th class="l c-x"><span class="sr">Open</span></th>';
      $b('#cb-head').innerHTML = `<tr>${mk}<th class="l c-n">#</th>` + cols().map(([k, label, align]) => { const so = !/^(stat|rar):/.test(k), on = st.sort === k, tt = k === 'rax' ? ' title="Base rax from real games"' : k.startsWith('rar:') ? ` title="What a ${esc(label)} pass of this ${st.mode === 'games' ? 'game' : 'season'} would pay, cap included, before claim limits"` : '';
        return `<th class="${align === 'l' ? 'l ' : ''}c-${String(k).replace(/[^a-z0-9]/gi, '')}${on ? ' on' : ''}" scope="col"${on ? ` aria-sort="${st.dir === 'desc' ? 'descending' : 'ascending'}"` : ''}${tt}>${so ? `<button data-sc="${k}">${esc(label)}</button>` : `<span>${esc(label)}</span>`}</th>`; }).join('') + '</tr>'; return; }
    $b('#cb-head').innerHTML = '<tr><th class="l" style="width:1%">#</th>' + cols().map(([k,label,align]) => {
      // The stat columns come out of the rows themselves, so the database
      // cannot sort on them and they are left unclickable rather than
      // pretending to.
      const sortable = !String(k).startsWith('stat:') && !String(k).startsWith('rar:');
      return `<th class="${align === 'l' ? 'l' : ''}${st.sort === k ? ' on' : ''}"`
        + `${sortable ? ` data-sc="${k}"` : ' style="cursor:default"'}>`
        + `${esc(label)}${st.sort === k ? (st.dir === 'desc' ? ' ↓' : ' ↑') : ''}</th>`;
    }).join('') + '</tr>';
  }

  // One row's cells. The column list is worked out once per table and handed
  // in, because building it per row meant rebuilding the whole stat set a
  // hundred times for a single page.
  function rowHtml(r, i, cs){
    return `<tr class="${OT || st.mode === 'players' ? 'clickable' : ''}" data-pn="${esc(r.player || '')}"${OT ? ` data-i="${i}"` : ''}>`
      + (OT ? `<td class="l c-x"><button class="ot-x" aria-expanded="false" aria-label="Open ${esc(r.player || '')}">&#9656;</button></td>` : '')
      + `<td class="l dim c-n">${((OT ? 0 : st.offset) + i + 1).toLocaleString()}</td>`
      + cs.map(([k,,align]) => {
          let v = r[k];
          if(String(k).startsWith('stat:')){
            const key = k.slice(5);
            const o = statsOf(r);
            v = o[key];
            // Anything that amounted to nothing was dropped on the way in,
            // so a missing count reads as a zero and a missing clock as a
            // dash rather than as "0".
            if(v == null) v = gameStatText.has(key) ? '' : 0;
          }
          /* The year is there by default and drops out when the table is
             sorted by date, where every row around it shares one anyway. */
          if(k === 'day' && v){
            const [Y, M, D] = String(v).split('-');
            v = st.sort === 'day' ? `${M}/${D}` : `${M}/${D}/${String(Y).slice(2)}`;
          }
          /* The name is the link to that player on Real, still reading as
             the name. Wrapped so the cell writer treats it as markup. */
          if(k === 'player' && v){
            const url = realPlayerUrl(r.sport, r.playerId, r.season);
            const pos = (st.mode === 'games' && r.position)
              ? ` <span class="note">${esc(r.position)}</span>` : '';
            v = (url
                  ? `<a class="plink" href="${esc(url)}" target="_blank" rel="noopener">${esc(v)}</a>`
                  : `<span>${esc(v)}</span>`) + pos;
            // Games view: a second link, to that game on Real.
            const gurl = st.mode === 'games' && r.gameId ? realGameUrl(r.sport, r.gameId) : null;
            if(gurl) v += ` <a class="plink glink" href="${esc(gurl)}" target="_blank" rel="noopener" title="Open this game on Real">Game ↗</a>`;
            // And his performance card from that game, once the performance pull has it (2026-11-09).
            if(st.mode === 'games' && r.boxId && REAL_SPORT[r.sport]) v += ` <a class="plink glink" href="${esc('https://www.realapp.com/' + hashidsEncode('routing', 11, [14, REAL_SPORT[r.sport][1], 0, Number(r.boxId)]))}" target="_blank" rel="noopener" title="His performance card from this game">Perf ↗</a>`;
          }
          if(String(k).startsWith('rar:')){ const e = rarEarn(r, k.slice(4)); v = e ? Math.round(e.v).toLocaleString() + (e.capped ? ' <span class="note" title="All-time cap at this rarity">cap</span>' : '') : null; if(v && e.capped) v = `<span>${v}</span>`; }
          if(k === 'season' && v) v = seasonLabel(r.sport, v);
          if(k === 'sport' && v) v = CB_SPORT_LABEL[v] || String(v).toUpperCase();
          if(k === 'rating' && v != null && v !== '') v = Number(v).toFixed(2);
          if(k === 'conference' && v === '-') v = '';
          if(k === 'owners' && v != null && v !== '') v = Number(v).toLocaleString();
          if(k === 'ownersChange' && v != null && v !== '')
            v = (Number(v) > 0 ? '+' : '') + Number(v).toLocaleString();
          if(OT && k === 'rax' && v != null && v !== '') v = Number(v).toLocaleString();
          // On a phone the sport and season go under the name, so the table fits without sliding.
          if(OT && k === 'player' && v && simpleOn()) v += `<small class="ot-sub">${esc(CB_SPORT_LABEL[r.sport] || r.sport)}${r.season && st.mode === 'players' ? ' ' + esc(seasonLabel(r.sport, r.season)) : ''}</small>`;
          if(v == null || v === '') v = OT ? '<span class="dim">-</span>' : '<span class="dim">—</span>';
          return `<td class="${align === 'l' ? 'l' : ''}${OT ? ` c-${String(k).replace(/[^a-z0-9]/gi, '')}` : ''}">${typeof v === 'string' && v.startsWith('<') ? v : esc(String(v))}</td>`;
        }).join('') + '</tr>';
  }

  // Picking seasons and filters only stages the change - nothing is fetched
  // until Refresh is pressed. Half a dozen settings can be set up in a row
  // without each one firing its own query at the database. Sorting, paging
  // and drilling into a player still act at once: those are asking to see
  // something now, not building up a question.
  let dirty = false;
  function paintRefresh(){
    const b = $b('#cb-refresh');
    if(!b) return;
    if(OT){ b.classList.toggle('hide', !dirty); return; }
    b.disabled = !dirty;
    b.textContent = dirty ? 'Refresh' : 'Up to date';
    b.classList.toggle('btn-ghost', !dirty);
  }
  function queue(){ dirty = true; paintRefresh(); if(OT) settle(); }
  /* OTD (2026-12-22): seasons saved as plain files cost the database nothing, so those answers come by themselves; the rest
     wait for Show results, Enter, or closing the panel they were picked in. */
  let setT = 0; function settle(){ clearTimeout(setT); setT = setTimeout(async () => { if(dirty && st.pairs.length && staticOk() && (await glStaticSet()) && st.pairs.every(p => glStatic.has(p)) && dirty) load(); }, 280); }
  const staticOk = () => st.mode === 'players' && (simpleOn() || !(st.seasonType || st.homeAway || st.result || st.playedOnly || st.from || st.to || st.position));

  // Changing a setting used to fire a query and then sit on the old one until
  // it came back, so flicking through seasons stacked up several heavy
  // requests and painted them in whatever order they finished. Each load now
  // cancels the one before it and only the newest is allowed to draw.
  let loadSeq = 0, loadAbort = null, paintTimer = 0;
  const RENDER_CHUNK = 20;

  /* Finished seasons' "by player" tables ship with the site as plain files
     (data/gl), which Cloudflare serves free and without touching the
     database. When every season picked is one of those and no game-by-game
     filter is on, the table is filtered, sorted and paged right here. */
  let glStatic = null;
  const glFiles = new Map();
  async function glStaticSet(){
    if(glStatic) return glStatic;
    try { const j = await (await fetch('/data/gl/index.json')).json(); glStatic = new Set((j.seasons || []).map(x => String(x).replace(':', '|'))); }
    catch(e){ glStatic = new Set(); }
    return glStatic;
  }
  function glFile(pair){
    if(!glFiles.has(pair)){
      const [sp, se] = pair.split('|');
      glFiles.set(pair, fetch(`/data/gl/p-${sp}-${se}.json`).then(r => { if(!r.ok) throw new Error('missing'); return r.json(); })
        .then(j => j.rows.map(a => Object.fromEntries(j.cols.map((c, i) => [c, a[i]]))))
        .catch(e => { glFiles.delete(pair); throw e; }));
    }
    return glFiles.get(pair);
  }
  async function staticQuery(){
    if(st.mode !== 'players') return null;
    // Position is game by game (SP only on the days he starts), so the saved per-season totals can't answer it.
    if(!staticOk()) return null;
    const set = await glStaticSet();
    if(!st.pairs.length || !st.pairs.every(p => set.has(p))) return null;
    let all = [];
    for(const p of st.pairs) all = all.concat(await glFile(p));
    const q = String(st.q || '').toLowerCase();
    const n = v => /^\d+$/.test(String(v || '')) ? Number(v) : null;
    const F = OT && simpleOn() ? {} : st;   // Simple has no filters: any set in Custom wait there, the same as in qs()
    const mg = n(F.minGames) || 0, minO = n(F.minOwners), maxO = n(F.maxOwners), minR = n(F.minRax), maxR = n(F.maxRax);
    const rows = all.filter(r => (!q || String(r.player || '').toLowerCase().includes(q))
      && (!F.team || r.team === F.team) && (!F.conference || r.conference === F.conference)
      && (Number(r.games) || 0) >= mg
      && (minO == null || (r.owners != null && r.owners >= minO)) && (maxO == null || (r.owners != null && r.owners <= maxO))
      && (minR == null || (r.rax != null && r.rax >= minR)) && (maxR == null || (r.rax != null && r.rax <= maxR)));
    const k = st.sort || 'rax', sgn = st.dir === 'asc' ? 1 : -1;
    const txt = ['player', 'team', 'sport', 'conference'].includes(k);
    rows.sort((a, b) => {
      const av = a[k], bv = b[k];
      if(txt) return sgn * String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv));
      const an = av == null ? -Infinity : Number(av), bn = bv == null ? -Infinity : Number(bv);
      return an === bn ? 0 : sgn * (an - bn);
    });
    return { rows: rows.slice(st.offset, st.offset + st.limit), total: rows.length, saved: true };
  }

  async function load(more){
    if(OT) return otLoad(more === true);
    if(!st.pairs.length){
      $b('#cb-count').textContent = 'Pick at least one season.';
      $b('#cb-body').innerHTML = ''; $b('#cb-head').innerHTML = '';
      dirty = false; paintRefresh();
      return;
    }
    const seq = ++loadSeq;
    dirty = false; paintRefresh();
    if(loadAbort) loadAbort.abort();
    loadAbort = new AbortController();
    if(paintTimer){ cancelAnimationFrame(paintTimer); paintTimer = 0; }
    $b('#cb-count').textContent = 'Loading…';
    let d = null;
    try { d = await staticQuery(); } catch(e){ d = null; }
    if(seq !== loadSeq) return;
    if(!d) try { d = await (await fetch(qs(), { signal: loadAbort.signal })).json(); }
    catch(e){
      if(e && e.name === 'AbortError') return;      // a newer setting took over
      if(seq === loadSeq) $b('#cb-count').textContent = 'Could not reach the server.';
      return;
    }
    if(seq !== loadSeq) return;
    if(d.error){ $b('#cb-count').textContent = d.error; $b('#cb-body').innerHTML = ''; return; }

    const rows = d.rows || [];
    // The stat columns are read off these rows, so they have to be worked
    // out before the head is drawn.
    if(st.mode === 'games') buildGameStatCols(rows); else gameStatCols = [];
    drawHead(); drawKey();
    const cs = cols();
    const body = $b('#cb-body');
    body.innerHTML = '';
    if(!rows.length){
      body.innerHTML = `<tr><td class="l" colspan="${cs.length + 1}">Nothing matches those filters.</td></tr>`;
    } else {
      // Painted in slices, so a full page of rows never blocks the tab long
      // enough for the browser to offer to kill it.
      let i = 0;
      const step = () => {
        if(seq !== loadSeq) return;
        const slice = [];
        for(const end = Math.min(i + RENDER_CHUNK, rows.length); i < end; i++)
          slice.push(rowHtml(rows[i], i, cs));
        body.insertAdjacentHTML('beforeend', slice.join(''));
        paintTimer = i < rows.length ? requestAnimationFrame(step) : 0;
      };
      step();
    }

    const total = d.total == null ? rows.length : d.total;
    $b('#cb-count').textContent = st.mode === 'players'
      ? `${total.toLocaleString()} player${total === 1 ? '' : 's'}`
      : `${total.toLocaleString()} game${total === 1 ? '' : 's'}`;
    const upto = Math.min(st.offset + rows.length, total);
    $b('#cb-page').textContent = total ? `Showing ${(st.offset+1).toLocaleString()}–${upto.toLocaleString()}` : '';
    $b('#cb-prev').disabled = st.offset <= 0;
    $b('#cb-next').disabled = st.offset + st.limit >= total;
  }

  /* OTD's table (2026-12-22). Rows add up under each other with Show more instead of pages; what's on screen stays, dimmed, until
     the new answer is in; answers already read are kept, so going back to a tab asks the server nothing. */
  let ROWS = [], TOTAL = 0, MORE = false; const RES = new Map();
  const ask = async (url, sig) => { if(RES.has(url)) return RES.get(url); const d = await staticQuery().catch(() => null) || await (await fetch(url, { signal: sig })).json(); if(!d.error){ RES.set(url, d); if(RES.size > 24) RES.delete(RES.keys().next().value); } return d; };
  async function otLoad(more, want){
    const seq = ++loadSeq, body = $b('#cb-body'), wrap = $b('#cb-table'), foot = $b('#cb-foot'); if(loadAbort) loadAbort.abort(); loadAbort = new AbortController(); if(paintTimer){ cancelAnimationFrame(paintTimer); paintTimer = 0; }
    clearTimeout(setT); dirty = false; paintRefresh(); otScope();
    const say = (t, sub, btn) => { ROWS = []; TOTAL = 0; $b('#cb-head').innerHTML = ''; wrap.classList.remove('busy'); wrap.classList.add('fit'); box.querySelector('.ot-g').classList.remove('side'); foot.classList.add('hide'); body.innerHTML = `<tr class="ot-say"><td><b>${esc(t)}</b><span class="note">${esc(sub)}</span>${btn}</td></tr>`; $b('#cb-count').textContent = ''; };
    if(!st.pairs.length) return say('Pick a season to start', 'Every sport and season collected is under Seasons.', '<button class="ot-b pri" data-spick="1">Pick seasons</button>');
    const keep = { offset: st.offset, limit: st.limit }; if(more) st.offset = ROWS.length; else { st.offset = 0; if(want) st.limit = Math.min(500, Math.max(100, want)); }
    if(!ROWS.length && !more){ drawHead(); const n = cols().length + 2; body.innerHTML = Array(14).fill(`<tr class="ot-sk">${Array(n).fill('<td><i></i></td>').join('')}</tr>`).join(''); fit(); } else if(!more) wrap.classList.add('busy');
    if(more) $b('#ot-more').textContent = 'Loading…'; else if(!ROWS.length) $b('#cb-count').textContent = 'Loading…';
    let d = null, err = ''; const url = qs(); try { d = await ask(url, loadAbort.signal); } catch(e){ if(e && e.name === 'AbortError') return; err = 'Could not reach the site.'; }
    if(seq !== loadSeq) return; st.offset = keep.offset; st.limit = 100; wrap.classList.remove('busy');
    if(!d || d.error || !Array.isArray(d.rows)){ if(more){ $b('#ot-more').textContent = "Didn't load, try again"; return; } return say("The results didn't load", err || (d && d.error) || 'Something went wrong on the way.', '<button class="ot-b pri" data-sretry="1">Try again</button>'); }
    const from = more ? ROWS.length : 0; ROWS = more ? ROWS.concat(d.rows) : d.rows.slice(); TOTAL = d.total == null ? null : d.total; MORE = TOTAL == null ? d.rows.length >= 100 : ROWS.length < TOTAL;   // several seasons of games come without a count
    if(!ROWS.length) return say('Nothing matches', st.q ? `No ${st.mode === 'games' ? 'games' : 'players'} for "${st.q}" in the seasons picked.` : 'No results in the seasons and filters picked.', '<button class="ot-b" data-sclear="1">Clear search and filters</button>');
    if(st.mode === 'games' && !more) buildGameStatCols(ROWS); else if(st.mode !== 'games') gameStatCols = [];
    paintRows(from, seq);
  }
  function paintRows(from, seq = ++loadSeq){ const body = $b('#cb-body'); if(!from){ drawHead(); drawKey(); drawCols(); body.innerHTML = ''; } const cs = cols(); let i = from; if(paintTimer){ cancelAnimationFrame(paintTimer); paintTimer = 0; }
    const step = () => { if(seq !== loadSeq) return; const a = [], first = i === from; for(const end = Math.min(i + (WANT ? 500 : first ? 60 : 40), ROWS.length); i < end; i++) a.push(rowHtml(ROWS[i], i, cs)); body.insertAdjacentHTML('beforeend', a.join('')); if(first) fit(); if(i < ROWS.length) paintTimer = requestAnimationFrame(step); else { paintTimer = 0; landed(); } if(first && sideOn()){ const t = [...body.querySelectorAll('tr.clickable')].find(x => gKey(ROWS[Number(x.dataset.i)]) === PICK) || body.querySelector('tr.clickable'); if(t && !from) otOpen(t); } };
    step(); const w = st.mode === 'players' ? 'player' : 'game', left = TOTAL - ROWS.length;
const T = TOTAL == null ? ROWS.length : TOTAL, over = TOTAL == null && MORE;
    $b('#cb-count').textContent = `${over ? 'More than ' : ''}${T.toLocaleString()} ${w}${T === 1 ? '' : 's'}`; $b('#cb-foot').classList.remove('hide'); $b('#cb-page').textContent = `Showing ${ROWS.length.toLocaleString()}${TOTAL == null ? '' : ` of ${T.toLocaleString()}`}`; const m = $b('#ot-more'); m.classList.toggle('hide', !MORE); m.textContent = `Show ${TOTAL == null ? 100 : Math.min(100, left)} more`; }
  // A table that fits scrolls with the page and its heading sticks under the bar; a wider one slides inside its own box.
  const sideOn = () => simpleOn() && innerWidth >= 1200;
  function fit(){ const w = $b('#cb-table'); if(!w || !w.clientWidth) return; box.querySelector('.ot-g').classList.toggle('side', sideOn()); w.classList.toggle('smp', simpleOn()); w.classList.toggle('gms', st.mode === 'games'); w.classList.add('fit'); const t = w.querySelector('table'); w.classList.toggle('fit', t.scrollWidth <= w.clientWidth + 1); const n = document.querySelector('.rbnav-top'), b = $b('#ot-bar'); box.style.setProperty('--navh', (n ? n.offsetHeight : 0) + 'px'); if(b) box.style.setProperty('--barh', (getComputedStyle(b).position === 'sticky' ? b.offsetHeight : 0) + 'px'); }
  /* One player opened: when his rax came, his best days, and what a pass of his could claim on its own over the next 12 months
     (otdcalc.js, the same rules as everywhere). */
  let PICK = '';
  const gKey = r => `${r.sport}:${Number(r.season)}:${Number(r.playerId)}`;
  // On a wide screen Simple has room to spare, so the player opens at the side and the list stays put; anywhere else, under his row.
  async function otOpen(tr, quiet){ const r = ROWS[Number(tr.dataset.i)], b = tr.querySelector('.ot-x'), nx = tr.nextElementSibling; if(!r) return;
    if(sideOn()){ box.querySelectorAll('.ot-x[aria-expanded="true"]').forEach(x => { x.setAttribute('aria-expanded', 'false'); x.closest('tr').classList.remove('open'); }); b.setAttribute('aria-expanded', 'true'); tr.classList.add('open'); PICK = gKey(r); const el = $b('#ot-side'), t = setTimeout(() => { if(PICK === gKey(r)) el.innerHTML = otHead(r) + '<div class="ot-d"><span class="note" role="status">Loading the games…</span></div>'; }, el.children.length ? 160 : 0); const h = await otDetail(r); clearTimeout(t); if(PICK === gKey(r)){ el.innerHTML = otHead(r) + `<div class="ot-d">${h}</div>`; el._r = r; } return; }
    if(nx && nx.classList.contains('ot-xr')){ nx.remove(); b.setAttribute('aria-expanded', 'false'); tr.classList.remove('open'); return; }
    b.setAttribute('aria-expanded', 'true'); tr.classList.add('open'); const x = document.createElement('tr'); x.className = 'ot-xr'; x.innerHTML = `<td colspan="${tr.children.length}"><div class="ot-d" style="width:${Math.min($b('#cb-table').clientWidth, tr.offsetWidth)}px"><span class="note" role="status">Loading the games…</span></div></td>`; tr.after(x);
    const h = await otDetail(r); if(x.isConnected) x.querySelector('.ot-d').innerHTML = h; }
  const otHead = r => { const u = realPlayerUrl(r.sport, r.playerId, r.season), n = esc(r.player || 'Player ' + r.playerId); return `<div class="ot-sh"><b>${u ? `<a class="plink" href="${esc(u)}" target="_blank" rel="noopener">${n} <span aria-hidden="true">↗</span></a>` : n}</b><span class="note">${esc(sportSeason(r.sport, r.season))}${r.team ? `, ${esc(r.team)}` : ''}</span></div>`; };
  async function otDetail(r){ const key = gKey(r); await OTDCalc.load([key], { tries: 3 }); const s = OTDCalc.status(key), G = OTDCalc.games(key);
    const go = `<button class="ot-b" data-allg="${esc(r.player || '')}">See every game</button>`;
    if(s === 'failed' || s === 'loading') return `<p><b>His games didn't load.</b></p><button class="ot-b pri" data-xretry="1">Try again</button>`;
    if(!G.length) return `<p class="note">${s === 'zero' ? 'He played, but no game earned rax, so a pass has nothing to claim.' : "No dated games on file for this season, so what a pass could claim can't be worked out."}</p>${go}`;
    const M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), mo = Array(12).fill(0); for(const g of G) mo[Number(g[0].slice(0, 2)) - 1] += g[1]; const mx = Math.max(1, ...mo), dt = d => `${M[Number(d.slice(0, 2)) - 1]} ${Number(d.slice(3))}`, best = G.slice().sort((a, c) => c[1] - a[1]).slice(0, 5), live = CB_LIVE.has(`${r.sport}:${r.season}`), ufc = r.sport === 'ufc';
    const pays = CB_RAR.slice().reverse().map(L => { const m = ufc ? L[3] : L[1], cap = live ? Infinity : ufc ? L[4] : L[2], y = OTDCalc.year([{ sport: r.sport, mult: m, capLeft: cap, games: G }], { claims: 3 }); return { n: L[0], m, t: y.total, capped: cap !== Infinity && y.total >= cap - 0.5 }; });
    return `<div class="ot-dg"><div><h4>Real games <span class="note">base rax by month</span></h4><div class="ot-mo">${mo.map((v, k) => `<span title="${M[k]}: ${v.toLocaleString()} base rax"><u><i style="height:${v ? Math.max(4, Math.round(v / mx * 100)) : 0}%"></i></u><em>${M[k][0]}</em></span>`).join('')}</div></div>
      <div><h4>Best days <span class="note">base rax</span></h4><dl>${best.map(g => `<dt>${dt(g[0])}</dt><dd>${g[1].toLocaleString()}</dd>`).join('')}</dl></div>
      <div><h4>Claimable by one pass <span class="note">next 12 months, on its own</span></h4><dl class="two">${pays.map(p => `<dt>${p.n}${/^(Leg|Mys|Ico)/.test(p.n) ? ' 1' : ''}, ${p.m}x</dt><dd>${Math.round(p.t).toLocaleString()}${p.capped ? '<span class="note"> cap</span>' : ''}</dd>`).join('')}</dl></div></div>
      <div class="ot-da">${go}<span class="note">${G.length} day${G.length === 1 ? '' : 's'} with rax. Beside other passes, some of these can be lost to the claim limits.${live ? ' This season is still being played.' : ''}</span></div>`; }

  /* Where each tab was left (2026-12-22): its seasons, search, filters, order, how many rows and how far down. Kept for this
     browser tab only, and used when you come back from the other OTD views, refresh, or press Back. */
  const OKEY = 'otd_gl_v1', MEM = {}, SHARED = ['q','team','conference','position','seasonType','homeAway','result','from','to','minGames','playedOnly','exact','minOwners','maxOwners','minRax','maxRax','pairs','extra']; let WANT = 0;
  const toY = y => scrollTo({ top: y || 0, behavior: 'instant' }), remember = () => { MEM[st.mode] = { sort: st.sort, dir: st.dir, n: ROWS.length, y: scrollY }; };
  const landed = () => { if(WANT){ const y = WANT; WANT = 0; toY(y); } };
  function otSave(){ if(!OT || !box.isConnected || curPage !== 'cbb' || cbView !== 'otd') return; remember(); try { sessionStorage.setItem(OKEY, JSON.stringify({ st: Object.fromEntries(SHARED.map(k => [k, st[k]])), mem: MEM })); } catch(e){} }
  function otRestore(){ let u = null; try { u = JSON.parse(sessionStorage.getItem(OKEY) || 'null'); } catch(e){} const nt = (performance.getEntriesByType('navigation')[0] || {}).type; let same = false; try { const r = new URL(document.referrer); same = r.origin === location.origin && /^\/(otd|board)$/.test(r.pathname.replace(/\.html$/, '')); } catch(e){}
    if(!u || !u.st || !(nt === 'reload' || nt === 'back_forward' || same)) return 0;
    for(const k of SHARED) if(u.st[k] !== undefined) st[k] = u.st[k]; st.pairs = (st.pairs || []).filter(p => available.some(r => `${r.sport}|${r.season}` === p)); if(!st.pairs.length && available.length) st.pairs = [`${available[0].sport}|${available[0].season}`];
    Object.assign(MEM, u.mem); const m = MEM[st.mode]; if(m){ st.sort = m.sort || 'rax'; st.dir = m.dir || 'desc'; WANT = m.y || 0; }
    for(const [id, k] of [['q','q'],['from','from'],['to','to'],['mg','minGames'],['mino','minOwners'],['maxo','maxOwners'],['minr','minRax'],['maxr','maxRax'],['type','seasonType'],['ha','homeAway'],['res','result']]){ const el = $b('#cb-' + id); if(el) el.value = st[k] || ''; }
    $b('#cb-played').setAttribute('aria-pressed', String(!!st.playedOnly)); $b('#cb-exact').setAttribute('aria-pressed', String(!!st.exact)); return m ? m.n : 0; }
  function otMode(m, pop){ if(st.mode === m) return; remember(); st.mode = m; const k = MEM[m] || {}; st.sort = k.sort || 'rax'; st.dir = k.dir || 'desc'; WANT = k.y || 0; ROWS = []; pops();
    box.querySelectorAll('[data-cm]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cm === m))); if(!pop) try { history.pushState(null, '', `/board?m=${m}#otd`); } catch(e){} tabSeen(); drawCols(); applyFilterVisibility(); if(!WANT) toY(0); otLoad(false, k.n); }
  if(OT){ window.RB_OTD_POP = () => { if(!box.isConnected || curPage !== 'cbb' || cbView !== 'otd') return; otMode(new URLSearchParams(location.search).get('m') === 'games' ? 'games' : 'players', true); };
    if(!window.RB_OTD_POPS){ window.RB_OTD_POPS = true; addEventListener('popstate', () => { if(location.hash === '#otd' && window.RB_OTD_POP) window.RB_OTD_POP(); }); }
    window.RB_OTD_SAVE = otSave; if(!window.RB_OTD_SAVES){ window.RB_OTD_SAVES = true; addEventListener('pagehide', () => window.RB_OTD_SAVE && window.RB_OTD_SAVE()); }
    if('scrollRestoration' in history) history.scrollRestoration = 'manual';
    addEventListener('scroll', () => { const h = box.isConnected && box.querySelector('.panel-hd'), n = document.querySelector('.rbnav-top'); if(h) h.classList.toggle('stuck', scrollY > 4 && h.getBoundingClientRect().top <= (n ? n.offsetHeight : 0) + 1); }, { passive: true });
    for(const ev of ['wheel', 'touchmove']) addEventListener(ev, () => { WANT = 0; }, { passive: true }); let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if(box.isConnected && ROWS.length) fit(); }, 120); }); }
  const tabSeen = () => { const w = $b('#og-top'), b = w && w.querySelector('[aria-pressed="true"]'), end = () => w.classList.toggle('end', w.scrollLeft + w.clientWidth >= w.scrollWidth - 4); if(!b) return; if(!w._e){ w._e = 1; w.addEventListener('scroll', end, { passive: true }); } w.scrollLeft = b.offsetLeft - w.offsetLeft - (w.clientWidth - b.offsetWidth) / 2; end(); };
  // The four panels under the bar: one open at a time, closed by Escape or a click anywhere else.
  const POPS = [['#ot-se', '#cb-seasons'], ['#cb-rar', '#cb-rarbar'], ['#ot-fl', '#cb-more'], ['#cb-cols', '#cb-colbar']];
  function pops(open){ let was = false; for(const [b, p] of POPS){ const el = $b(p), bt = $b(b); if(!el || !bt) continue; const on = b === open && el.classList.contains('hide'); if(!el.classList.contains('hide')) was = true; el.classList.toggle('hide', !on); bt.setAttribute('aria-expanded', String(on)); if(on && innerWidth > 700){ el.style.left = Math.max(0, Math.min(bt.offsetLeft, $b('#ot-bar').clientWidth - el.offsetWidth)) + 'px'; } } if(was && !open && dirty && st.pairs.length) otLoad(); }
  if(OT){ document.addEventListener('pointerdown', e => { if(box.isConnected && $b('#ot-bar') && !e.target.closest('#ot-bar') && $b('.ot-pop:not(.hide)')) pops(); });
    box.addEventListener('keydown', e => { if(e.key !== 'Escape') return; const o = POPS.find(([, p]) => $b(p) && !$b(p).classList.contains('hide')); if(o){ e.stopPropagation(); pops(); $b(o[0]).focus(); } }); }

  async function loadTeams(){
    const sel = $b('#cb-team'), cf = $b('#cb-conf'), ps = $b('#cb-pos');
    sel.innerHTML = '<option value="">Any team</option>';
    ps.innerHTML = '<option value="">Any position</option>';
    cf.innerHTML = '<option value="">Any conference</option>';
    if(!st.pairs.length) return;
    try {
      const f = await (await fetch(qs({ gamelog:'facets' }))).json();
      if(f && f.teams) sel.insertAdjacentHTML('beforeend',
        f.teams.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join(''));
      // Positions as the games list them, commonest first; a pick that this sport doesn't have is let go.
      if(f && f.positions && f.positions.length){
        ps.insertAdjacentHTML('beforeend', f.positions.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join(''));
        if(st.position && f.positions.includes(st.position)) ps.value = st.position;
        else if(st.position){ st.position = ''; }
      }
      if(f && f.conferences && f.conferences.length) cf.insertAdjacentHTML('beforeend',
        f.conferences.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join(''));
      else if(CB_HAS_GROUP.some(sp => sportsOn().includes(sp)))
        cf.insertAdjacentHTML('beforeend', '<option value="" disabled>Still being filled in…</option>');
    } catch(e){}
  }


  // --- Players tab -------------------------------------------------------
  // Its own query builder: the filter bar belongs to the other two views and
  // is hidden here, so none of it should silently narrow a player search.
  function lkQs(extra){
    const p = new URLSearchParams({ gamelog:'query', sort:'rax', dir:'desc', limit:40, offset:0 });
    const first = (st.pairs[0] || 'ncaam|2026').split('|');
    p.set('sport', first[0]); p.set('season', first[1]);
    p.set('seasons', st.pairs.map(x => x.replace('|', ':')).join(','));
    for(const k in (extra||{})) p.set(k, extra[k]);
    return '/api/rax?' + p.toString();
  }

  let pkTyping;
  let lkTyping, lkGames = [], lkP = null, lkLevel = -1;
  const lkMult = () => lkLevel >= 0 && CB_LEVELS[lkLevel] ? CB_LEVELS[lkLevel][1] : 1;
  const lkIsPost = g => /post|playoff|world/i.test(String(g.seasonType || ''));

  async function lkSearch(){
    const q = $b('#lk-q').value.trim();
    $b('#lk-detail').innerHTML = '';
    lkP = null;
    if(!st.pairs.length){
      $b('#lk-note').textContent = 'Pick at least one season above first.';
      $b('#lk-results').innerHTML = ''; return;
    }
    if(q.length < 2){
      $b('#lk-note').textContent = 'Type at least two letters of a name.';
      $b('#lk-results').innerHTML = ''; return;
    }
    $b('#lk-note').textContent = 'Searching…';
    let d;
    try { d = await (await fetch(lkQs({ mode:'players', q }))).json(); }
    catch(e){ $b('#lk-note').textContent = 'Could not reach the server.'; return; }
    if(d.error){ $b('#lk-note').textContent = d.error; return; }
    const rows = d.rows || [];
    $b('#lk-note').textContent = rows.length
      ? `${rows.length} match${rows.length === 1 ? '' : 'es'} — pick one.`
      : 'No player by that name in the selected seasons.';
    $b('#lk-results').innerHTML = rows.map(r =>
      `<div class="lkrow" data-lk="${esc(r.sport)}|${esc(String(r.season))}|${esc(r.player || '')}">`
      + `<span>${esc(r.player || '')} <span class="note">${esc(sportSeason(r.sport, r.season))}`
      + `${r.team ? ' · ' + esc(r.team) : ''}</span></span>`
      + `<span>${Number(r.rax || 0).toLocaleString()} rax</span></div>`).join('');
  }

  async function lkOpen(sport, season, name){
    lkLevel = -1;
    $b('#lk-detail').innerHTML = '<p class="note" style="margin-top:12px">Loading…</p>';
    const one = { sport, season, seasons:`${sport}:${season}`, q:name };
    try {
      const [pr, gr] = await Promise.all([
        fetch(lkQs(Object.assign({ mode:'players', limit:10 }, one))).then(r => r.json()),
        fetch(lkQs(Object.assign({ mode:'games', sort:'day', dir:'asc', limit:500 }, one))).then(r => r.json())
      ]);
      const rows = pr.rows || [];
      lkP = rows.find(r => r.player === name) || rows[0] || null;
      lkGames = (gr.rows || []).filter(r => r.player === name);
    } catch(e){
      $b('#lk-detail').innerHTML = '<p class="note" style="margin-top:12px">Could not load that player.</p>';
      return;
    }
    if(!lkP){ $b('#lk-detail').innerHTML = '<p class="note" style="margin-top:12px">No data for that player.</p>'; return; }
    lkP.sport = sport; lkP.season = season; lkP.player = name;
    lkP.playerId = lkP.playerId || null;
    lkDetail();
  }

  function lkDetail(){
    if(!lkP) return;
    const mult = lkMult();
    const gs = lkGames;
    const played = gs.filter(g => Number(g.rax) > 0);
    const reg = gs.filter(g => !lkIsPost(g)), post = gs.filter(lkIsPost);
    const sum = a => a.reduce((t, g) => t + (Number(g.rax) || 0), 0);
    const per = a => a.length ? sum(a) / a.length : null;
    const M = n => n == null ? '—' : Math.round(n * mult).toLocaleString();
    const A = n => n == null ? '—' : (n * mult).toLocaleString(undefined, { maximumFractionDigits:1 });
    const postLabel = CB_POST_LABEL[lkP.sport] || 'Postseason';
    const lvl = lkLevel >= 0 ? CB_LEVELS[lkLevel] : null;

    $b('#lk-detail').innerHTML = `<div class="lkcard">
      <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
        <b style="font-size:19px">${esc(lkP.player)}</b>
        <span class="note">${esc(sportSeason(lkP.sport, lkP.season))}${
          lkP.team ? ' · ' + esc(lkP.team) : ''}</span>
      </div>
      <div class="dtbar" style="margin-top:8px">
        <button class="btn-ghost" id="lk-plus" aria-pressed="${lkLevel >= 0 ? 'true' : 'false'}"
                style="font-size:16px;padding:4px 12px">+</button>
        <span class="note">${lvl ? `${esc(lvl[0])} — ${lvl[1]}x, ${lvl[2].toLocaleString()} rating`
                                 : 'Base rax. Pick a card level to apply its multiplier.'}</span>
      </div>
      <div class="dtbar ${lkLevel >= 0 ? '' : 'hide'}" id="lk-rarity" style="margin-top:8px">
        <select class="field grow" id="lk-lvl">
          <option value="-1">No multiplier (base rax)</option>
          ${CB_LEVELS.map((L, i) =>
            `<option value="${i}"${i === lkLevel ? ' selected' : ''}>${esc(L[0])} — ${L[1]}x</option>`).join('')}
        </select>
        <button class="btn" id="lk-add">Add to loadout</button>
      </div>
      <div class="lkstats">
        <div class="lkstat">Total rax<b>${M(sum(gs))}</b></div>
        <div class="lkstat">Rax per game<b>${A(per(gs))}</b></div>
        <div class="lkstat">Regular season per game<b>${A(per(reg))}</b></div>
        <div class="lkstat">${esc(postLabel)} per game<b>${A(per(post))}</b></div>
        <div class="lkstat">Owners<b>${lkP.owners == null ? '—' : Number(lkP.owners).toLocaleString()}</b></div>
        <div class="lkstat">Games<b>${gs.length.toLocaleString()}</b></div>
      </div>
      <p class="note">${played.length.toLocaleString()} of ${gs.length.toLocaleString()} games earned rax${
        mult > 1 ? ` · every rax figure below is multiplied by ${mult}x` : ''}</p>
      <div class="dtwrap" style="margin-top:8px"><table class="dt">
        <thead><tr><th class="l">Date</th><th class="l">Opponent</th><th>Rax</th></tr></thead>
        <tbody>${gs.length ? gs.map(g =>
          `<tr><td class="l">${esc(String(g.day || '').slice(0, 10))}${
             lkIsPost(g) ? ` <span class="note">${esc(postLabel)}</span>` : ''}</td>`
          + `<td class="l">${g.opponent ? esc(g.opponent) : '<span class="dim">—</span>'}</td>`
          + `<td>${g.rax == null ? '<span class="dim">—</span>' : M(Number(g.rax))}</td></tr>`).join('')
          : '<tr><td class="l" colspan="3">No games stored for this player.</td></tr>'}</tbody>
      </table></div>
    </div>`;
  }

  // --- loadouts ----------------------------------------------------------
  let lkCal = false, lkMonth = '', lkDay = '', lkNaming = '';
  let lkOptClaims = 3, lkOptAnchor = '', lkOptMax = 20, lkOptNote = '';

  const MONTHS = ['January','February','March','April','May','June','July',
                  'August','September','October','November','December'];

  // 29 for February so a leap day never goes missing.
  const MONTH_LEN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const monthLabel = mm => MONTHS[Number(mm) - 1] || mm;
  const dayLabel = md => `${monthLabel(md.slice(0, 2))} ${Number(md.slice(3))}`;

  function lkCalendar(days){
    const months = [...new Set([...days.keys()].map(d => d.slice(0, 2)))].sort();
    if(!months.length) return '<p class="note" style="margin-top:10px">No dated games in this loadout yet.</p>';
    if(!months.includes(lkMonth)) lkMonth = months[0];

    let mEarned = 0, mMissed = 0;
    for(const [d, v] of days) if(d.slice(0, 2) === lkMonth){ mEarned += v.earned; mMissed += v.missed; }

    const len = MONTH_LEN[Number(lkMonth) - 1] || 31;
    const cells = [];
    for(let d = 1; d <= len; d++){
      const key = `${lkMonth}-${String(d).padStart(2, '0')}`;
      const v = days.get(key);
      cells.push(`<button class="calday${v ? ' has' : ''}${lkDay === key ? ' on' : ''}"`
        + `${v ? ` data-calday="${key}"` : ' disabled'}>`
        + `<span class="dn">${d}</span>`
        + (v ? `<span class="ce">${v.earned.toLocaleString()}</span>` : '')
        + (v && v.missed ? `<span class="cm">-${v.missed.toLocaleString()}</span>` : '')
        + '</button>');
    }

    const sel = days.get(lkDay);
    return `<div style="margin-top:12px">
      <div class="dtbar">
        <select class="field" id="lk-month">${months.map(mm =>
          `<option value="${esc(mm)}"${mm === lkMonth ? ' selected' : ''}>${esc(monthLabel(mm))}</option>`).join('')}</select>
        <span class="note">${mEarned.toLocaleString()} rax in ${esc(monthLabel(lkMonth))}${
          mMissed ? ` · <span style="color:var(--bad)">${mMissed.toLocaleString()} missed</span>` : ''}</span>
      </div>
      <p class="note" style="margin-top:6px">A day is a calendar day, not a date - cards from
        different seasons that played on the same day of the year share the same claims. Two claims
        a sport, then one spare claim across every sport put together.</p>
      <div class="calgrid">${cells.join('')}</div>
      ${sel ? `<div class="lkcard" style="margin-top:12px">
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <b>${esc(dayLabel(lkDay))}</b>
          <span class="note">${sel.earned.toLocaleString()} claimed${
            sel.missed ? ` · <span style="color:var(--bad)">${sel.missed.toLocaleString()} missed</span>` : ''}</span>
        </div>
        ${sel.rows.map(r =>
          `<div class="lkrow${r.counts ? '' : ' lost'}">`
          + `<span><span class="lkname" data-open="${esc(r.sport)}|${esc(String(r.season))}|${esc(r.name)}">`
          + `${esc(r.name)}</span> <span class="note">${esc(sportSeason(r.sport, r.season))}`
          + ` · ${esc(r.level)} ${r.mult}x</span></span>`
          + (r.counts
              ? `<span>${r.rax.toLocaleString()}${
                  r.slot === 'extra' ? ' <span class="note">spare claim</span>' : ''}</span>`
              : `<span class="miss">not claimed - ${r.rax.toLocaleString()} missed</span>`)
          + '</div>').join('')}
      </div>` : '<p class="note" style="margin-top:10px">Pick a day to see everything that earned on it.</p>'}
    </div>`;
  }

  function lkBag(){
    const all = loadoutsRead();
    const set = loadoutCur(all);
    const names = Object.keys(all.sets);
    const cards = set.cards;
    const days = claimDays(cards, set.claims);

    let earned = 0, missed = 0;
    for(const v of days.values()){ earned += v.earned; missed += v.missed; }
    const raw = cards.reduce((t, x) => t + Math.round((Number(x.rax) || 0) * (Number(x.mult) || 1)), 0);

    const capPct = Math.round(wasteCap(all) * 100);
    const presetSports = [...new Set(available.map(r => r.sport))]
      .filter(sp => available.some(r => r.sport === sp && r.season !== CB_CURRENT[sp]))
      .sort((a, b) => (CB_SPORT_LABEL[a] || a).localeCompare(CB_SPORT_LABEL[b] || b));

    const head = `<div class="dtbar">
        ${names.map(n => `<button class="btn-ghost" data-loadout="${esc(n)}"`
          + ` aria-pressed="${n === all.active ? 'true' : 'false'}">${esc(n)}</button>`).join('')}
        <button class="btn-ghost" id="lk-new">+ New</button>
        <button class="btn-ghost" id="lk-rename">Rename</button>
        <button class="btn-ghost" id="lk-delete">Delete</button>
      </div>
      <div class="dtbar" style="margin-top:8px">
        <select class="field" id="lk-preset" style="flex:1 1 240px;min-width:0">
          <option value="">Build a best-of…</option>
          <option value="scope">Best of the seasons picked at the top</option>
          ${presetSports.length ? `<optgroup label="Best of one sport, past seasons only">
            ${presetSports.map(sp =>
              `<option value="sport:${esc(sp)}">Best ${esc(CB_SPORT_LABEL[sp] || sp)}</option>`).join('')}
          </optgroup>` : ''}
          <option value="starter">CBB starter (hand-picked)</option>
        </select>
        <input class="field" id="lk-optanchor" placeholder="Around this player (optional)"
               value="${esc(lkOptAnchor)}" style="flex:1 1 200px;min-width:0">
        <button class="btn" id="lk-optgo">Build</button>
      </div>
      <p class="note" id="lk-optnote" style="margin-top:6px">${esc(lkOptNote)}</p>
      ${lkNaming ? `<div class="dtbar" style="margin-top:8px">
        <input class="field" id="lk-name" style="flex:1 1 180px;min-width:0"
               placeholder="${lkNaming === 'rename' ? 'New name' : 'Loadout name'}"
               value="${lkNaming === 'rename' ? esc(all.active) : ''}" autocomplete="off">
        <button class="btn" id="lk-namesave">Save</button>
        <button class="btn-ghost" id="lk-namecancel">Cancel</button>
      </div>` : ''}
      <div class="dtbar" style="margin-top:8px">
        <span class="note">Daily claims</span>
        <button class="btn-ghost" data-claims="2" aria-pressed="${set.claims === 2 ? 'true' : 'false'}">2 a sport</button>
        <button class="btn-ghost" data-claims="3" aria-pressed="${set.claims === 3 ? 'true' : 'false'}">2 a sport + 1</button>
        <span class="note" style="margin-left:8px">Overlaps may cost</span>
        <input class="field" id="lk-cap" inputmode="numeric" value="${capPct}"
               style="flex:0 1 72px;text-align:right" aria-label="Overlap percentage allowed">
        <span class="note">% of the rax</span>
        <button class="btn-ghost" id="lk-cal" aria-pressed="${lkCal ? 'true' : 'false'}">Calendar</button>
      </div>`;

    if(!cards.length){
      $b('#lk-bag').innerHTML = `<div class="lkcard">${head}
        <p class="note" style="margin-top:10px">This loadout is empty.
        Open a player, pick a card level and add it here.</p></div>`;
      return;
    }

    $b('#lk-bag').innerHTML = `<div class="lkcard">${head}
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:12px">
        <b>${esc(all.active)}</b>
        <span class="note">${cards.length} card${cards.length === 1 ? '' : 's'}</span></div>
      ${cards.map((x, i) => {
        const tot = Math.round((Number(x.rax) || 0) * (Number(x.mult) || 1));
        return `<div class="lkrow">`
          + `<span><span class="lkname" data-open="${esc(x.sport)}|${esc(String(x.season))}|${esc(x.name)}">`
          + `${esc(x.name)}</span> <span class="note">${esc(sportSeason(x.sport, x.season))}`
          + ` · ${Number(x.rax || 0).toLocaleString()} base`
          + `${x.games && x.games.length ? ` · ${x.games.length} dated games` : ' · no dated games'}</span></span>`
          + `<span style="display:flex;align-items:center;gap:8px">`
          + `<select class="field" data-lvl="${i}" style="padding:3px 6px;font-size:12px">`
          + CB_LEVELS.map((L, n) =>
              `<option value="${n}"${L[0] === x.level ? ' selected' : ''}>${esc(L[0])} ${L[1]}x</option>`).join('')
          + `</select>`
          + `<b>${tot.toLocaleString()}</b>`
          + `<button class="btn-ghost" data-bagrm="${i}" style="padding:3px 9px">Remove</button></span>`
          + '</div>';
      }).join('')}
      <div class="lkrow" style="font-weight:600;border-top:1px solid var(--line)">
        <span>Claimable at ${set.claims === 2 ? 'two a sport' : 'two a sport plus one'}</span>
        <span>${earned.toLocaleString()} rax</span></div>
      ${missed ? `<div class="lkrow" style="color:var(--bad)">
        <span>Left on the table</span><span>${missed.toLocaleString()} rax</span></div>` : ''}
      <div class="lkrow note"><span>Every game added up, no daily cap</span>
        <span>${raw.toLocaleString()} rax</span></div>
      ${lkCal ? lkCalendar(days) : ''}
      <div style="margin-top:10px"><button class="btn-ghost" id="lk-clearbag">Clear this loadout</button></div>
    </div>`;
  }


  // --- Golf tournaments --------------------------------------------------
  let gfSeason = '', gfEvents = null, gfOpen = null, gfBoardYear = '';
  // Search and column sort are done here on rows already fetched, so neither
  // one goes back to the server.
  let gfQuery = '', gfKind = 'season', gfSort = 'day', gfDir = 'asc';
  let gfGroupRows = [];
  let gfBoard = null, gfBoardSort = 'finish';

  const gfDefaultSort = kind => kind === 'all'
    ? { sort: 'avgRax', dir: 'desc' } : { sort: 'day', dir: 'asc' };

  // 1, T4, CUT, WD, DQ - everything that is not a number goes to the bottom,
  // in the order a leaderboard prints it.
  function gfFinish(pos){
    const t = String(pos || '').toUpperCase().trim();
    if(!t) return 9e6;
    if(t === 'CUT' || t === 'MDF') return 1e6;
    if(t === 'WD') return 2e6;
    if(t === 'DQ') return 3e6;
    const n = parseInt(t.replace(/^T/, ''), 10);
    return Number.isFinite(n) ? n : 9e6;
  }
  const gfCutCell = pos => {
    const t = String(pos || '').toUpperCase().trim();
    if(t === 'CUT') return '<span style="color:var(--bad)">Missed</span>';
    if(t === 'MDF') return 'Made (MDF)';
    if(t === 'WD' || t === 'DQ') return t;
    return t ? 'Made' : '<span class="dim">—</span>';
  };

  function gfCmp(key, dir){
    const f = dir === 'asc' ? 1 : -1;
    return (a, b) => {
      let x = a[key], y = b[key];
      if(key === 'name'){ x = gfName(a); y = gfName(b); }
      const xs = x == null || x === '', ys = y == null || y === '';
      if(xs && ys) return 0;
      if(xs) return 1;                 // blanks sit at the bottom either way
      if(ys) return -1;
      if(typeof x === 'number' || typeof y === 'number' || (!isNaN(x) && !isNaN(y) && key !== 'day'))
        return (Number(x) - Number(y)) * f;
      return String(x).localeCompare(String(y)) * f;
    };
  }

  const gfHead = (key, label, left) =>
    `<th class="${left ? 'l ' : ''}gfsort${gfSort === key ? ' on' : ''}" data-gs="${key}">`
    + `${label}${gfSort === key ? (gfDir === 'desc' ? ' ↓' : ' ↑') : ''}</th>`;

  const gfKey = r => GOLF_EVENTS[String(r.day || '').slice(0, 10)]
                    || (r && r.name ? String(r.name) : null);
  const gfName = r => gfKey(r) || `Event of ${String(r.day || '').slice(0, 10)}`;

  /* ---- pack data ------------------------------------------------------
     Plays rather than games. One row per player: how many card-minting
     plays we hold for them and how many of those land in each rarity. A
     play's rarity is the highest rarity among its tags, which is how Real
     decides it, and it is worked out server side against the tag table.
     -------------------------------------------------------------------- */
  /* ---- pack economics -------------------------------------------------
     A pack is three cards and its rating is the player's average play
     rating times three, floored at 10: if the three cards fall short, one
     of them is boosted up to make 10. Rating accumulates across packs, and
     each rarity step needs a fixed total. Ladder and prices from Dennis.
     -------------------------------------------------------------------- */
  const PACK_FLOOR = 10;
  const PACK_PRICES = [
    ['self', 'Pack yourself', 200],
    ['swap', 'Swapping', 241],
    ['back160', '160 back', 271],
    ['full', 'Full price', 415]
  ];
  const PACK_LADDER = [
    ['Rare', 10, 80],           ['Epic', 15, 180],
    ['Legendary 1', 25, 380],   ['Legendary 2', 28, 520],   ['Legendary 3', 32, 720],
    ['Legendary 4', 35, 1000],  ['Legendary 5', 40, 1180],
    ['Mystic 1', 75, 1380],     ['Mystic 2', 79, 1560],     ['Mystic 3', 83, 1760],
    ['Mystic 4', 87, 1980],     ['Mystic 5', 91, 2220],     ['Mystic 6', 95, 2480],
    ['Mystic 7', 98, 2760],     ['Mystic 8', 101, 3000],    ['Mystic 9', 103, 3180],
    ['Mystic 10', 105, 3250],
    ['Iconic 1', 150, 3380],    ['Iconic 2', 153, 3820],    ['Iconic 3', 156, 4320],
    ['Iconic 4', 159, 4920],    ['Iconic 5', 163, 5620],    ['Iconic 6', 167, 6420],
    ['Iconic 7', 171, 7320],    ['Iconic 8', 175, 8320],    ['Iconic 9', 180, 9420],
    ['Iconic 10', 185, 10620],  ['Iconic 11', 190, 12000],  ['Iconic 12', 196, 13600],
    ['Iconic 13', 202, 15400],  ['Iconic 14', 208, 17500],  ['Iconic 15', 214, 19900],
    ['Iconic 16', 220, 22700],  ['Iconic 17', 226, 26000],  ['Iconic 18', 233, 29000],
    ['Iconic 19', 240, 34500],  ['Iconic 20', 250, 40000]
  ];
  const packRating = avg => Math.max(PACK_FLOOR, (Number(avg) || 0) * 3);

  /* A pack also yields a booster matching the BEST of its three cards, so
     the expected booster is each tier's multiplier weighted by the chance
     that tier is the highest one drawn. Rare and below share one booster. */
  const BOOST_MULT = [10, 15, 25, 50, 100];   // low, epic, legendary, mystic, iconic
  // chance all three cards come from a pool of `a` out of `n`
  const allFrom = (a, n) => (n < 3) ? 0
    : a < 3 ? 0 : (a * (a - 1) * (a - 2)) / (n * (n - 1) * (n - 2));

  function avgBooster(r){
    const n = Number(r.plays) || 0;
    if(n < 3) return null;
    const ic = Number(r.iconic) || 0, my = Number(r.mystic) || 0;
    const lg = Number(r.legendary) || 0, ep = Number(r.epic) || 0;
    const low = Math.max(0, n - ic - my - lg - ep);
    const upTo = [low, low + ep, low + ep + lg, low + ep + lg + my, n]
      .map(a => a >= n ? 1 : allFrom(a, n));
    let prev = 0, out = 0;
    for(let i = 0; i < upTo.length; i++){
      out += (upTo[i] - prev) * BOOST_MULT[i];
      prev = upTo[i];
    }
    return out;
  }
  const rax = n => Math.round(n).toLocaleString();

  const RAR_NAMES = { 1:'Common', 2:'Uncommon', 3:'Rare', 4:'Epic',
                      5:'Legendary', 6:'Mystic', 7:'Iconic' };
  // A pack is three cards drawn from a player's card plays without
  // replacement, so the chance of at least one of a tier is hypergeometric.
  function packOdds(plays, hits){
    const n = Number(plays) || 0, k = Number(hits) || 0;
    if(k <= 0 || n < 3) return 0;
    if(k > n - 3) return 1;
    return 1 - ((n - k) * (n - k - 1) * (n - k - 2)) / (n * (n - 1) * (n - 2));
  }
  const pct = v => !v ? '0%' : (v * 100 < 1 ? (v * 100).toFixed(2) : (v * 100).toFixed(1)) + '%';

  const PK_BASE = [
    ['player','Player','l'], ['seasonLbl','Season','l'],
    ['earnings','Rax'], ['owners','Owners'], ['plays','Plays'],
    ['legendary','Legendary'], ['legOdds','Leg odds'],
    ['epic','Epic'], ['epicOdds','Epic odds'],
    ['bestRating','Best'], ['avgRating','Avg'], ['avg3','Avg x3'],
    ['boost','Avg booster']
  ];
  const PK_TOP = [
    ['iconic','Iconic'], ['iconOdds','Iconic odds'],
    ['mystic','Mystic'], ['mysOdds','Mystic odds']
  ];
  // The top two tiers are off by default: almost every row is zero, and the
  // columns crowd out the ones that are actually read.
  // The season column only earns its place when more than one is selected.
  const pkCols = () => {
    const base = pkPicks.length > 1 ? PK_BASE : PK_BASE.filter(c => c[0] !== 'seasonLbl');
    const at = pkPicks.length > 1 ? 2 : 1;
    return pkShowTop ? base.slice(0, at).concat(PK_TOP, base.slice(at)) : base;
  };

  let pkRows = null, pkTotals = {}, pkSort = 'plays', pkDir = 'desc', pkQ = '';
  let pkMin = 10, pkShowTop = false, pkPairKey = '', pkOpen = null, pkPrice = 'self';
  let pkTrue = false, pkRar = 'all', pkOpenKey = '';
  // A phone will not thank you for four thousand rows in one table.
  const PK_PAGE = 100;
  let pkPage = 0;

  // FC has no play cards, so it is not offered here. Everything else comes
  // from the same season picker at the top of the panel.
  /* Its own season list, from what has actually been collected rather than
     from the shared picker. That picker spans every sport the board tracks,
     including ones with no play data at all, which is how golf kept leaking
     into this tab. */
  let pkSeasons = null, pkPicks = [];   // several seasons may be on at once

  async function pkInit(){
    if(!pkSeasons){
      try {
        const d = await pkFetch('/api/rax?plays=seasons');
        pkSeasons = (d.seasons || []).filter(x => Number(x.plays) > 0);
      } catch(e){ pkSeasons = []; }
      // Newest first, and whatever holds the most is the sensible default.
      pkSeasons.sort((a, b) => String(a.sport).localeCompare(String(b.sport))
        || Number(b.season) - Number(a.season));
      // Open on whichever season actually holds the most, not whatever sorts
      // first: a season two days into collection shows an empty board and
      // reads as a broken tab.
      if(!pkPicks.length && pkSeasons.length){
        const best = pkSeasons.reduce((a, b) => Number(b.plays) > Number(a.plays) ? b : a);
        pkPicks = [`${best.sport}|${best.season}`];
      }
    }
    pkDrawSeasons();
    if(!pkPicks.length){
      $b('#pk-note').textContent = 'No play data collected yet.';
      return;
    }
    if(pkRows && pkPicks.join(',') === pkPairKey) return pkPaint();
    pkLoad();
  }

  function pkDrawSeasons(){
    const bar = $b('#pk-seasons');
    if(!bar) return;
    if(!pkSeasons || !pkSeasons.length){
      bar.innerHTML = '<span class="note">Nothing collected yet.</span>';
      return;
    }
    // Grouped by sport, the way the main season picker does it, so a long
    // list of years does not run across the width of the panel.
    const bySport = new Map();
    for(const x of pkSeasons){
      if(!bySport.has(x.sport)) bySport.set(x.sport, []);
      bySport.get(x.sport).push(x);
    }
    const open = new Set([...bar.querySelectorAll('details[open]')].map(d => d.dataset.sp));
    bar.innerHTML = [...bySport.entries()].map(([sp, list]) => {
      const on = list.filter(x => pkPicks.includes(`${x.sport}|${x.season}`)).length;
      const isOpen = open.size ? open.has(sp) : (on > 0 || bySport.size === 1);
      return `<details class="sgrp" data-sp="${esc(sp)}"${isOpen ? ' open' : ''}>`
        + `<summary>${esc(CB_SPORT_LABEL[sp] || sp.toUpperCase())}`
        + `<span class="note">${list.length} season${list.length === 1 ? '' : 's'}</span>`
        + (on ? `<span class="tick">${on} selected</span>` : '')
        + '</summary><div class="seasons">'
        + list.map(x => {
            const key = `${x.sport}|${x.season}`;
            return `<button class="btn-ghost" data-pks="${esc(key)}" `
              + `aria-pressed="${pkPicks.includes(key) ? 'true' : 'false'}" `
              + `title="${Number(x.plays).toLocaleString()} plays across ${x.games} games">`
              + `${esc(seasonLabel(x.sport, x.season))} `
              + `<span class="note">${x.games}g</span></button>`;
          }).join('')
        + '</div></details>';
    }).join('');
  }


  /* One request per season, never all of them in one. A season is a full
     scan of the play table on the database's side, so asking for a dozen in
     a single call ran D1 out of CPU and the whole board came back empty.
     Seasons are fetched one at a time and the table fills in as they land,
     so a big selection shows its first rows immediately instead of waiting
     on the slowest one. */
  let pkLoadToken = 0;
  /* Pack data reads, tried up to 3 times (2026-11-06): the database can be
     busy for a few seconds around the busy minutes, and one failed request
     left the whole table empty. */
  /* Finished seasons ship as site files (data/pk, 2026-11-06), like game data:
     no database, so they open at once. Filtered here by the minimum plays. */
  let pkIdx = null; const pkFiles = new Map();
  async function pkStatic(pair){
    try{
      if(!pkIdx) pkIdx = fetch('/data/pk/index.json').then(r => r.ok ? r.json() : { seasons: [] }).catch(() => ({ seasons: [] }));
      const idx = await pkIdx;
      if(!(idx.seasons || []).includes(pair)) return null;
      if(!pkFiles.has(pair)) pkFiles.set(pair, fetch(`/data/pk/${pair.replace(':', '-')}.json`).then(r => r.ok ? r.json() : null).catch(() => null));
      const f = await pkFiles.get(pair);
      if(!f || !Array.isArray(f.rows)){ pkFiles.delete(pair); return null; }
      const min = Number(pkMin) || 0;
      return { rows: f.rows.filter(r => Number(r.plays || 0) >= min), saved: f.at };
    }catch(e){ return null; }
  }
  async function pkFetch(url){
    let last = null;
    for(let t = 0; t < 3; t++){
      try{ const r = await fetch(url); const j = await r.json().catch(() => ({ error: 'bad answer' }));
        if(r.ok && !j.error && !(j.errors && j.errors.length)) return j;
        last = j; }catch(e){ last = { error: String(e.message || e) }; }
      if(t < 2) await new Promise(res => setTimeout(res, 2500 * (t + 1)));
    }
    return last || { error: 'Could not load pack data' };
  }
  async function pkLoad(){
    pkPairKey = pkPicks.join(',');
    const mine = ++pkLoadToken;
    const picks = pkPicks.slice();
    $b('#pk-body').innerHTML = '';
    $b('#pk-detail').innerHTML = '';
    pkOpen = null;
    pkRows = [];
    const failed = [];
    for(let i = 0; i < picks.length; i++){
      if(mine !== pkLoadToken) return;            // a newer load took over
      const pair = picks[i].replace('|', ':');
      $b('#pk-note').textContent = picks.length > 1
        ? `Loading season ${i + 1} of ${picks.length}…` : 'Loading…';
      try {
        const d = (await pkStatic(pair)) || await pkFetch(`/api/rax?plays=board&seasons=${encodeURIComponent(pair)}&min=${pkMin}`);
        if(mine !== pkLoadToken) return;
        if(d.error) throw new Error(d.error);
        if(d.errors && d.errors.length) throw new Error(d.errors[0].error || 'query failed');
        pkRows = pkRows.concat(d.rows || []);
        pkRows.sort((a, b) => Number(b.plays || 0) - Number(a.plays || 0));
        pkPage = 0;
        pkPaint();                                 // show what has arrived
      } catch(e){
        failed.push(pair.replace(':', ' '));
      }
    }
    if(mine !== pkLoadToken) return;
    if(!pkRows.length){
      $b('#pk-note').textContent = failed.length
        ? 'Could not load pack data.' : 'No players for this selection.';
      return;
    }
    pkPaint();
    if(failed.length){
      const n = $b('#pk-note');
      n.textContent = n.textContent + ` · ${failed.join(', ')} could not be loaded`;
    }
  }

  function pkRow(r){
    const n = Number(r.plays) || 0;
    return Object.assign({}, r, {
      legOdds:  packOdds(n, r.legendary),
      epicOdds: packOdds(n, r.epic),
      mysOdds:  packOdds(n, r.mystic),
      iconOdds: packOdds(n, r.iconic),
      // The floor means a sub-10 total is played as 10; the true figure is
      // kept alongside so the table can show either.
      avg3true: r.avgRating == null ? null : Math.round(Number(r.avgRating) * 3 * 100) / 100,
      avg3: r.avgRating == null ? null : Math.round(packRating(r.avgRating) * 100) / 100,
      boost: avgBooster(r),
      seasonLbl: r.season == null ? null
        : (CB_SPORT_LABEL[r.sport] || String(r.sport || '').toUpperCase()) + ' '
          + seasonLabel(r.sport || 'nfl', r.season)
    });
  }

  function pkPaint(){
    if(!pkRows) return;
    const q = pkQ.trim().toLowerCase();
    let rows = (q ? pkRows.filter(r => String(r.player || '').toLowerCase().includes(q))
                  : pkRows).map(pkRow);
    const num = pkSort !== 'player';
    rows.sort((a, b) => {
      const x = num ? Number(a[pkSort] || 0) : String(a.player || '').toLowerCase();
      const y = num ? Number(b[pkSort] || 0) : String(b.player || '').toLowerCase();
      return (x < y ? -1 : x > y ? 1 : 0) * (pkDir === 'desc' ? -1 : 1);
    });
    // Sorting and filtering run over everything; only a page is drawn.
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / PK_PAGE));
    if(pkPage >= pages) pkPage = pages - 1;
    if(pkPage < 0) pkPage = 0;
    rows = rows.slice(pkPage * PK_PAGE, (pkPage + 1) * PK_PAGE);
    const cs = pkCols();
    $b('#pk-head').innerHTML = '<tr>' + cs.map(([k, label, al]) =>
      `<th data-pc="${k}" class="sortable${al === 'l' ? ' l' : ''}"${
        pkSort === k ? ` aria-sort="${pkDir === 'desc' ? 'descending' : 'ascending'}"` : ''
      }>${esc(label)}</th>`).join('') + '</tr>';
    const isOdds = k => /Odds$/.test(k);
    const cellText = (r, k) => {
      if(isOdds(k)) return pct(r[k]);
      if(k === 'boost') return r.boost == null ? '—' : r.boost.toFixed(2) + 'x';
      if(k === 'earnings' || k === 'owners')
        return r[k] == null ? '—' : Number(r[k]).toLocaleString();
      if(k === 'avg3'){
        if(r.avg3 == null) return '—';
        if(pkTrue) return String(r.avg3true);
        // Floored to the pack minimum: marked, because it is not a real total.
        return r.avg3true < PACK_FLOOR
          ? `<span class="floored" title="Actually ${r.avg3true}, boosted to the ${PACK_FLOOR} floor">${PACK_FLOOR}</span>`
          : String(r.avg3);
      }
      return r[k] == null || r[k] === '' ? '—' : esc(String(r[k]));
    };
    $b('#pk-body').innerHTML = rows.map(r =>
      `<tr class="clickable" data-pid="${r.playerId}" `
      + `data-pkk="${esc((r.sport || 'nfl') + '|' + r.season)}">` + cs.map(([k, , al]) =>
        `<td${al === 'l' ? ' class="l"' : ''}>${cellText(r, k)}</td>`).join('')
      + '</tr>').join('');
    const picked = pkSeasons ? pkSeasons.filter(x => pkPicks.includes(`${x.sport}|${x.season}`)) : [];
    const games = picked.reduce((n, x) => n + Number(x.games || 0), 0);
    $b('#pk-note').textContent = total
      ? `${total.toLocaleString()} row${total === 1 ? '' : 's'} with ${pkMin}+ card plays`
        + (q ? ` matching "${pkQ.trim()}"` : '')
        + (pages > 1 ? ` \u00b7 showing ${pkPage * PK_PAGE + 1}\u2013`
            + `${pkPage * PK_PAGE + rows.length}` : '')
      : (q ? `No player matching "${pkQ.trim()}"`
           : `Nothing yet \u2014 only ${games} game${games === 1 ? '' : 's'} collected `
             + `for this season, so no one has ${pkMin}+ card plays. Lower the minimum `
             + `or pick a season with more games.`);
    $b('#pk-pager').innerHTML = pages > 1
      ? `<button class="btn-ghost" data-pkp="prev"${pkPage ? '' : ' disabled'}>Previous</button>`
        + `<span class="note">Page ${pkPage + 1} of ${pages}</span>`
        + `<button class="btn-ghost" data-pkp="next"`
        + `${pkPage >= pages - 1 ? ' disabled' : ''}>Next</button>`
      : '';
    $b('#pk-caveat').textContent = '';
  }

  /* ---- one player ------------------------------------------------------
     Boxes rather than another table: the counts that matter, what kinds of
     play they come from, and the best plays we hold with their tags.
     -------------------------------------------------------------------- */
  function packLadderRows(avg){
    if(avg == null) return '';
    const per = packRating(avg);
    const price = (PACK_PRICES.find(p => p[0] === pkPrice) || PACK_PRICES[0])[2];
    let prevPacks = 0;
    return PACK_LADDER.map(([name, mult, need], i) => {
      const packs = Math.ceil(need / per);
      const stepNeed = need - (i ? PACK_LADDER[i - 1][2] : 0);
      const stepPacks = packs - prevPacks;
      prevPacks = packs;
      return `<tr><td class="l">${esc(name)}</td><td>${mult}x</td>`
        + `<td>${need.toLocaleString()}</td><td>${stepNeed.toLocaleString()}</td>`
        + `<td>${packs.toLocaleString()}</td>`
        + `<td>${rax(packs * price)}</td>`
        + `<td>${rax(stepPacks * price)}</td></tr>`;
    }).join('');
  }

  async function pkOpenPlayer(pid, pairKey){
    const box = $b('#pk-detail');
    const key = pairKey || pkOpenKey || pkPicks[0] || 'nfl|2026';
    if(pkOpen === pid && pkOpenKey === key){ box.innerHTML = ''; pkOpen = null; return; }
    pkOpen = pid; pkOpenKey = key;
    box.innerHTML = '<p class="note">Loading player…</p>';
    const [sport, season] = key.split('|');
    let d;
    try {
      d = await (await fetch(`/api/rax?plays=player&sport=${encodeURIComponent(sport)}`
        + `&season=${encodeURIComponent(season)}&playerId=${encodeURIComponent(pid)}`)).json();
      if(d.error) throw new Error(d.error);
    } catch(e){ box.innerHTML = '<p class="note">Could not load that player.</p>'; return; }
    if(pkOpen !== pid) return;

    const n = Number(d.plays) || 0;
    const rar = d.byRarity || {};
    const cell = (label, val, sub) =>
      `<div class="pkbox"><div class="pkbox-n">${esc(String(val))}</div>`
      + `<div class="pkbox-l">${esc(label)}</div>`
      + (sub ? `<div class="pkbox-s">${esc(sub)}</div>` : '') + '</div>';

    // Rare and below all behave the same for packs, so they share one box.
    const tiers = (pkShowTop ? [7, 6, 5, 4] : [5, 4]);
    const low = (rar[3] || 0) + (rar[2] || 0) + (rar[1] || 0) + (rar[0] || 0);
    const tierBoxes = tiers.map(t =>
      cell(RAR_NAMES[t], rar[t] || 0, pct(packOdds(n, rar[t] || 0)))).join('')
      + cell('Rare or below', low, '');

    const kinds = (d.kinds || []).slice(0, 10).map(k =>
      `<tr><td class="l">${esc(k.type + (k.subType ? ' / ' + k.subType : ''))}</td>`
      + `<td class="l">${esc(k.family)}</td><td>${k.n}</td>`
      + `<td>${k.avgRating == null ? '—' : k.avgRating}</td>`
      + `<td>${k.bestRating == null ? '—' : k.bestRating}</td></tr>`).join('');

    const names = d.tagNames || {};
    // Only the tiers this player actually has, so the chips mean something.
    const haveTiers = [7, 6, 5, 4, 3, 2, 1].filter(t => (rar[t] || 0) > 0);
    if(pkRar !== 'all' && !haveTiers.includes(Number(pkRar))) pkRar = 'all';
    const chips = `<div class="seg" role="group" aria-label="Rarity" id="pk-rar">`
      + `<button data-pr="all" aria-pressed="${pkRar === 'all' ? 'true' : 'false'}">All ${n}</button>`
      + haveTiers.map(t =>
          `<button data-pr="${t}" aria-pressed="${String(pkRar) === String(t) ? 'true' : 'false'}">`
          + `${esc(RAR_NAMES[t])} ${rar[t]}</button>`).join('')
      + '</div>';
    const shown = (d.top || []).filter(r =>
      pkRar === 'all' || String(r.rarity) === String(pkRar));
    const top = shown.slice(0, 60).map(r => {
      const tg = String(r.tags || '').split(',').map(x => names[Number(x)])
        .filter(Boolean).map(x => '#' + String(x).replace(/\s+/g, '')).join(' ');
      return `<tr><td class="l">${esc(r.day || '—')}</td>`
        + `<td class="l">${r.id && REAL_SPORT[sport] ? `<a href="${esc('https://www.realapp.com/' + hashidsEncode('routing', 11, [6, REAL_SPORT[sport][1], 0, Number(r.id)]))}" target="_blank" rel="noopener">${esc(r.label || 'Play')}</a>` : esc(r.label || '—')}</td>`
        + `<td>${r.value == null ? '—' : r.value}</td>`
        + `<td class="l">${esc(RAR_NAMES[r.rarity] || '—')}</td>`
        + `<td class="l">${esc(tg)}</td></tr>`;
    }).join('');

    /* Four collapsible sections. Nothing but the headline numbers is open
       to begin with: opening a player should not bury the table under three
       tables they did not ask for. */
    box.innerHTML = `
      <div class="pkcard">
        <div class="pkhead">
          <b>${esc(d.player || 'Player')}</b>
          <span class="note">${esc([d.team, seasonLabel(sport, season)].filter(Boolean).join(' \u00b7 '))}</span>
          <button class="linkbtn" id="pk-close">Close</button>
        </div>
        <div class="pkgrid">
          ${cell('Card plays', n, '')}
          ${cell('Best', d.bestRating == null ? '\u2014' : d.bestRating, '')}
          ${cell('Avg', d.avgRating == null ? '\u2014' : d.avgRating,
                 d.avgRating == null ? '' : `x3 = ${(d.avgRating * 3).toFixed(2)}`)}
        </div>

        <details class="pksec">
          <summary>Rarity breakdown<span class="note">count and pack odds per tier</span></summary>
          <div class="pkgrid" style="margin-top:10px">${tierBoxes}</div>
        </details>

        <details class="pksec">
          <summary>Packs to each rarity<span class="note">cost to reach every tier</span></summary>
          <div class="dtbar" style="margin:10px 0 6px">
            <select class="field" id="pk-price" style="max-width:190px">
              ${PACK_PRICES.map(([k, label, cost]) =>
                `<option value="${k}"${k === pkPrice ? ' selected' : ''}>${esc(label)} \u2014 ${cost}</option>`).join('')}
            </select>
            <span class="note">${
              d.avgRating == null ? 'No rating yet'
              : `${Number(d.avgRating).toFixed(2)} avg \u00d7 3 = ${(d.avgRating * 3).toFixed(2)}`
                + (d.avgRating * 3 < PACK_FLOOR ? `, floored to ${PACK_FLOOR}` : '')
                + ` rating per pack`}</span>
          </div>
          <div class="dtwrap"><table class="dt"><thead><tr>
            <th class="l">Rarity</th><th>Mult</th><th>Rating</th><th>From prev</th>
            <th>Packs</th><th>Cost</th><th>From prev</th>
          </tr></thead><tbody>${packLadderRows(d.avgRating)}</tbody></table></div>
        </details>

        <details class="pksec">
          <summary>Play kinds<span class="note">what their cards are made of</span></summary>
          <div class="dtwrap" style="margin-top:10px"><table class="dt"><thead><tr>
            <th class="l">Play kind</th><th class="l">Family</th><th>N</th><th>Avg</th><th>Best</th>
          </tr></thead><tbody>${kinds || ''}</tbody></table></div>
        </details>

        <details class="pksec">
          <summary>Best plays held<span class="note">highest rating first</span></summary>
          ${chips}
          <div class="dtwrap"><table class="dt"><thead><tr>
            <th class="l">Date</th><th class="l">Play</th><th>Rating</th>
            <th class="l">Rarity</th><th class="l">Tags</th>
          </tr></thead><tbody>${top || ''}</tbody></table></div>
        </details>
      </div>`;
    box.scrollIntoView({ block: 'nearest' });
  }

  /* ---- tag tracker ----------------------------------------------------
     The dictionary behind every rarity on the board. A tag is not worth one
     fixed amount: the harvested base is whatever the marketplace last showed,
     and a rule can override it per play family, which is why the same tag can
     be Common on a catch and Legendary on a field goal.
     -------------------------------------------------------------------- */
  const TG_FAMS = [['rush','Rush'], ['pass','Pass'], ['td','TD'], ['fg','FG'], ['def','Def']];
  const TG_COLS = [['label','Tag','l'], ['sport','Sport','l'], ['base','Base','l']]
    .concat(TG_FAMS.map(([k, l]) => [k, l, 'l']))
    .concat([['seenTxt','Seen as','l'], ['id','ID']]);
  let tgRows = null, tgSport = 'all', tgSort = 'label', tgDir = 'asc';
  let tgQ = '', tgRar = '', tgWarn = '';

  async function tgInit(){
    if(tgRows) return tgPaint();
    $b('#tg-note').textContent = 'Loading\u2026';
    try {
      const d = await (await fetch('/api/rax?plays=tagboard')).json();
      if(d.error) throw new Error(d.error);
      tgRows = d.rows || [];
      tgWarn = (d.unresolvedRules || []).length
        ? `${d.unresolvedRules.length} rule${d.unresolvedRules.length === 1 ? '' : 's'} `
          + `cannot fire yet \u2014 no tag id has been seen for: `
          + d.unresolvedRules.join(', ')
        : '';
    } catch(e){
      tgRows = [];
      $b('#tg-note').textContent = 'Could not load the tag dictionary.';
      return;
    }
    tgDrawSports();
    tgPaint();
  }

  function tgDrawSports(){
    const bar = $b('#tg-sports');
    if(!bar || !tgRows) return;
    const counts = {};
    for(const r of tgRows) counts[r.sport] = (counts[r.sport] || 0) + 1;
    const sports = Object.keys(counts).sort();
    bar.innerHTML = '<span class="note">Sport</span>'
      + `<button class="btn-ghost" data-tgs="all" aria-pressed="${tgSport === 'all' ? 'true' : 'false'}">`
      + `All <span class="note">${tgRows.length}</span></button>`
      + sports.map(sp =>
          `<button class="btn-ghost" data-tgs="${esc(sp)}" `
          + `aria-pressed="${tgSport === sp ? 'true' : 'false'}">`
          + `${esc(CB_SPORT_LABEL[sp] || sp.toUpperCase())} `
          + `<span class="note">${counts[sp]}</span></button>`).join('');
  }

  // A rarity cell says the tier, and whether a rule or the harvest set it.
  function tgCell(r, k){
    if(k === 'id') return String(r.id);
    if(k === 'sport') return esc((CB_SPORT_LABEL[r.sport] || r.sport).toUpperCase());
    if(k === 'label') return `<b>#${esc(String(r.label || '').replace(/\s+/g, ''))}</b>`;
    if(k === 'seenTxt')
      return r.seen && r.seen.length > 1
        ? `<span class="covpart" title="This tag has been seen at more than one rarity">`
          + `${r.seen.map(x => RAR_NAMES[x] || x).join(', ')}</span>`
        : '<span class="note">' + (r.seen && r.seen.length ? (RAR_NAMES[r.seen[0]] || r.seen[0]) : '\u2014') + '</span>';
    const v = r[k];
    if(v == null) return '<span class="note">unknown</span>';
    const ruled = r.ruled && r[k] !== r.base;
    return `<span class="rar rar${v}${ruled ? ' ruled' : ''}"`
      + (ruled ? ' title="Set by a rule, not the harvested base"' : '')
      + `>${esc(RAR_NAMES[v] || String(v))}</span>`;
  }

  function tgPaint(){
    if(!tgRows) return;
    const q = tgQ.trim().toLowerCase();
    let rows = tgRows.filter(r => {
      if(tgSport !== 'all' && r.sport !== tgSport) return false;
      if(q && !String(r.label || '').toLowerCase().includes(q)) return false;
      if(tgRar === 'none') return r.base == null;
      if(tgRar) return TG_FAMS.some(([f]) => String(r[f]) === tgRar)
                     || String(r.base) === tgRar;
      return true;
    });
    const num = ['base', 'id', 'top'].concat(TG_FAMS.map(x => x[0]));
    rows.sort((a, b) => {
      const k = tgSort;
      const x = num.includes(k) ? (a[k] == null ? -1 : Number(a[k]))
                                : String(a[k] || '').toLowerCase();
      const y = num.includes(k) ? (b[k] == null ? -1 : Number(b[k]))
                                : String(b[k] || '').toLowerCase();
      return (x < y ? -1 : x > y ? 1 : 0) * (tgDir === 'desc' ? -1 : 1);
    });
    $b('#tg-head').innerHTML = '<tr>' + TG_COLS.map(([k, label, al]) =>
      `<th data-tgc="${k}" class="sortable${al === 'l' ? ' l' : ''}"${
        tgSort === k ? ` aria-sort="${tgDir === 'desc' ? 'descending' : 'ascending'}"` : ''
      }>${esc(label)}</th>`).join('') + '</tr>';
    $b('#tg-body').innerHTML = rows.map(r => '<tr>' + TG_COLS.map(([k, , al]) =>
      `<td${al === 'l' ? ' class="l"' : ''}>${tgCell(r, k)}</td>`).join('') + '</tr>').join('');
    const unknown = rows.filter(r => r.base == null).length;
    $b('#tg-note').textContent = `${rows.length} tag${rows.length === 1 ? '' : 's'}`
      + (unknown ? `, ${unknown} with no base rarity yet` : '');
    $b('#tg-warn').textContent = tgWarn;
  }

  async function gfInit(){
    if(gfEvents) return;
    try {
      const d = await (await fetch('/api/rax?golf=seasons&sport=golf')).json();
      const seasons = (d.seasons || []).filter(x => x.events);
      if(!seasons.length){
        $b('#gf-note').textContent = 'No golf events collected yet.';
        return;
      }
      $b('#gf-season').innerHTML = '<option value="all">All time — every season</option>'
        + seasons.map(x => `<option value="${x.season}">${x.season} — ${x.events} events</option>`).join('');
      gfSeason = gfSeason || String(seasons[0].season);
      $b('#gf-season').value = gfSeason;
      await gfLoad();
    } catch(e){ $b('#gf-note').textContent = 'Could not reach the server.'; }
  }

  async function gfLoad(){
    gfOpen = null;
    $b('#gf-detail').innerHTML = '';
    $b('#gf-note').textContent = 'Loading…';
    if(gfSeason === 'all') return gfAllTime();
    let d;
    try { d = await (await fetch(`/api/rax?golf=tournaments&sport=golf&season=${gfSeason}`)).json(); }
    catch(e){ $b('#gf-note').textContent = 'Could not reach the server.'; return; }
    if(d.error){ $b('#gf-note').textContent = d.error; return; }
    gfEvents = d.rows || [];
    gfKind = 'season';
    ({ sort: gfSort, dir: gfDir } = gfDefaultSort('season'));
    gfPaint();
  }

  // The one place either table is drawn. Search and sort happen over rows
  // already in hand, so neither one costs a request.
  function gfPaint(){
    const q = norm(gfQuery);
    if(gfKind === 'all'){
      const rows = gfGroupRows.filter(g => !q || norm(g.name).includes(q)
        || g.seasons.join(' ').includes(q));
      rows.sort(gfCmp(gfSort, gfDir));
      $b('#gf-note').textContent = gfGroupRows.length
        ? `${rows.length} of ${gfGroupRows.length} tournaments shown` : '';
      $b('#gf-list').innerHTML = rows.length ? `<div class="dtwrap" style="margin-top:10px"><table class="dt">
        <thead><tr>${gfHead('name','Tournament',1)}${gfHead('years','Years')}${gfHead('avgField','Avg field')}
          ${gfHead('avgMade','Avg made cut')}${gfHead('avgCut','Avg cut at')}
          ${gfHead('avgRax','Avg rax per player')}${gfHead('avgTotal','Avg total rax')}
          ${gfHead('best','Best')}</tr></thead>
        <tbody>${rows.map(g =>
          `<tr class="clickable" data-gall="${esc(g.name)}">`
          + `<td class="l">${esc(g.name)}<span class="note"> ${g.seasons.join(', ')}</span></td>`
          + `<td>${g.years}</td>`
          + `<td>${g.avgField == null ? '—' : Math.round(g.avgField).toLocaleString()}</td>`
          + `<td>${g.avgMade == null ? '—' : Math.round(g.avgMade).toLocaleString()}</td>`
          + `<td>${g.avgCut == null ? '<span class="dim">—</span>' : gfPar(Math.round(g.avgCut))}</td>`
          + `<td>${g.avgRax == null ? '—' : g.avgRax.toFixed(1)}</td>`
          + `<td>${g.avgTotal == null ? '—' : Math.round(g.avgTotal).toLocaleString()}</td>`
          + `<td>${g.best.toLocaleString()}</td></tr>`).join('')}
        </tbody></table></div>`
        : `<p class="note" style="margin-top:10px">${gfGroupRows.length
            ? 'Nothing matches that.' : 'No named tournaments yet.'}</p>`;
      return;
    }

    const all = gfEvents || [];
    const rows = all.filter(r => !q
      || norm(gfName(r)).includes(q)
      || norm(r.course || '').includes(q)
      || String(r.day || '').includes(q));
    rows.sort(gfCmp(gfSort, gfDir));
    const named = all.filter(r => r.name).length;
    $b('#gf-note').textContent = all.length
      ? `${rows.length} of ${all.length} events shown`
        + (named < all.length ? ` · ${all.length - named} still waiting on a tournament name` : '')
      : '';
    $b('#gf-list').innerHTML = rows.length ? `<div class="dtwrap" style="margin-top:10px"><table class="dt">
      <thead><tr>${gfHead('day','Date',1)}${gfHead('name','Tournament',1)}${gfHead('players','Field')}
        ${gfHead('madeCut','Made cut')}${gfHead('cutLine','Cut at')}${gfHead('totalRax','Total rax')}
        ${gfHead('avgRax','Rax per player')}</tr></thead>
      <tbody>${rows.map(r =>
        `<tr class="clickable" data-gid="${r.gameId}">`
        + `<td class="l">${esc(String(r.day || '').slice(0, 10))}</td>`
        + `<td class="l">${esc(gfName(r))}${r.course ? ` <span class="note">${esc(r.course)}</span>` : ''}</td>`
        + `<td>${Number(r.players || 0).toLocaleString()}</td>`
        + `<td>${r.madeCut ? Number(r.madeCut).toLocaleString() : '<span class="dim">—</span>'}</td>`
        + `<td>${r.cutLine == null ? '<span class="dim">—</span>' : gfPar(r.cutLine)}</td>`
        + `<td>${Number(r.totalRax || 0).toLocaleString()}</td>`
        + `<td>${r.avgRax == null ? '—' : Number(r.avgRax).toFixed(1)}</td></tr>`).join('')}
      </tbody></table></div>`
      : `<p class="note" style="margin-top:10px">${all.length
          ? 'Nothing matches that.' : 'Nothing collected for that season.'}</p>`;
  }


  // Every named event, grouped by tournament across every season. 2022's
  // majors are left out on purpose - that year's fields were not comparable.
  async function gfAllTime(){
    let d;
    try { d = await (await fetch('/api/rax?golf=allevents&sport=golf&v=2')).json(); }
    catch(e){ $b('#gf-note').textContent = 'Could not reach the server.'; return; }
    if(d.error){ $b('#gf-note').textContent = d.error; return; }

    const groups = new Map();
    let unnamed = 0, dropped = 0;
    for(const r of (d.rows || [])){
      const name = gfKey(r);
      if(!name){ unnamed++; continue; }
      if(GOLF_MAJORS.has(name) && Number(r.season) === GOLF_SKIP_MAJOR_SEASON){ dropped++; continue; }
      if(!groups.has(name)) groups.set(name, []);
      groups.get(name).push(r);
    }

    const avg = (rows, pick) => {
      const vals = rows.map(pick).filter(v => v != null && !Number.isNaN(Number(v))).map(Number);
      return vals.length ? vals.reduce((t, v) => t + v, 0) / vals.length : null;
    };
    const rows = [...groups.entries()].map(([name, evs]) => ({
      name, years: evs.length,
      seasons: evs.map(e => e.season).sort(),
      avgField: avg(evs, e => e.players),
      avgCut: avg(evs, e => e.cutLine),
      avgMade: avg(evs, e => e.madeCut),
      avgRax: avg(evs, e => e.avgRax),
      avgTotal: avg(evs, e => e.totalRax),
      best: Math.max(...evs.map(e => Number(e.bestRax) || 0)),
      events: evs
    })).sort((a, b) => (b.avgRax || 0) - (a.avgRax || 0));

    gfEvents = null;
    gfGroupRows = rows;
    window.__gfGroups = rows;
    gfKind = 'all';
    ({ sort: gfSort, dir: gfDir } = gfDefaultSort('all'));
    gfPaint();
    $b('#gf-note').textContent += (dropped ? ` · ${dropped} 2022 major${dropped === 1 ? '' : 's'} left out` : '')
      + (unnamed ? ` · ${unnamed} events not named yet, so they are not grouped` : '');
  }

  // Clicking an all time row opens that tournament year by year.
  function gfGroup(name){
    const g = (window.__gfGroups || []).find(x => x.name === name);
    if(!g) return;
    $b('#gf-detail').innerHTML = `<div class="lkcard">
      <b style="font-size:19px">${esc(g.name)}</b>
      <span class="note"> every collected year</span>
      <div class="lkstats">
        <div class="lkstat">Years<b>${g.years}</b></div>
        <div class="lkstat">Avg field<b>${g.avgField == null ? '—' : Math.round(g.avgField)}</b></div>
        <div class="lkstat">Avg made cut<b>${g.avgMade == null ? '—' : Math.round(g.avgMade)}</b></div>
        <div class="lkstat">Avg cut at<b>${g.avgCut == null ? '—' : gfPar(Math.round(g.avgCut))}</b></div>
        <div class="lkstat">Avg rax per player<b>${g.avgRax == null ? '—' : g.avgRax.toFixed(1)}</b></div>
        <div class="lkstat">Best single rax<b>${g.best.toLocaleString()}</b></div>
      </div>
      <div class="dtwrap" style="margin-top:6px"><table class="dt">
        <thead><tr><th class="l">Year</th><th class="l">Date</th><th>Field</th><th>Made cut</th>
          <th>Cut at</th><th>Total rax</th><th>Rax per player</th></tr></thead>
        <tbody>${g.events.slice().sort((a, b) => b.season - a.season).map(e =>
          `<tr class="clickable" data-gyear="${e.season}" data-gid2="${e.gameId}">`
          + `<td class="l">${e.season}</td><td class="l">${esc(String(e.day || '').slice(0, 10))}</td>`
          + `<td>${Number(e.players || 0).toLocaleString()}</td>`
          + `<td>${e.madeCut ? Number(e.madeCut).toLocaleString() : '<span class="dim">—</span>'}</td>`
          + `<td>${e.cutLine == null ? '<span class="dim">—</span>' : gfPar(e.cutLine)}</td>`
          + `<td>${Number(e.totalRax || 0).toLocaleString()}</td>`
          + `<td>${e.avgRax == null ? '—' : Number(e.avgRax).toFixed(1)}</td></tr>`).join('')}
        </tbody></table></div>
      <p class="note" style="margin-top:6px">Click a year for that week's leaderboard.</p>
    </div>`;
    $b('#gf-detail').scrollIntoView({ behavior:'smooth', block:'start' });
  }

  const gfPar = v => v == null ? '—' : (Number(v) > 0 ? '+' + v : Number(v) === 0 ? 'E' : String(v));

  async function gfShow(gid, year){
    const season = year || gfSeason;
    $b('#gf-detail').innerHTML = '<p class="note" style="margin-top:12px">Loading…</p>';
    let b, hist = { rows: [] };
    try {
      b = await (await fetch(`/api/rax?golf=board&sport=golf&season=${season}&gameId=${gid}`)).json();
      const nm = gfKey(b.event || {});
      if(nm){
        if(!window.__gfAll){
          const a = await (await fetch('/api/rax?golf=allevents&sport=golf&v=2')).json();
          window.__gfAll = a.rows || [];
        }
        hist = { rows: window.__gfAll.filter(r => gfKey(r) === nm &&
                   !(GOLF_MAJORS.has(nm) && Number(r.season) === GOLF_SKIP_MAJOR_SEASON)) };
      }
    } catch(e){
      $b('#gf-detail').innerHTML = '<p class="note" style="margin-top:12px">Could not load that event.</p>';
      return;
    }
    const ev = b.event || {};
    gfOpen = { gid, season };
    const rows = b.rows || [];
    const years = (hist.rows || []);

    $b('#gf-detail').innerHTML = `<div class="lkcard">
      <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
        <b style="font-size:19px">${esc(gfName(ev))}</b>
        <span class="note">${esc(String(ev.day || '').slice(0, 10))}${
          ev.course ? ' · ' + esc(ev.course) : ''}</span>
      </div>
      <div class="lkstats">
        <div class="lkstat">Field<b>${Number(ev.players || 0).toLocaleString()}</b></div>
        <div class="lkstat">Made cut<b>${ev.madeCut ? Number(ev.madeCut).toLocaleString() : '—'}</b></div>
        <div class="lkstat">Missed cut<b>${ev.missedCut ? Number(ev.missedCut).toLocaleString() : '—'}</b></div>
        <div class="lkstat">Cut at<b>${gfPar(ev.cutLine)}</b></div>
        <div class="lkstat">Total rax<b>${Number(ev.totalRax || 0).toLocaleString()}</b></div>
        <div class="lkstat">Rax per player<b>${ev.avgRax == null ? '—' : Number(ev.avgRax).toFixed(1)}</b></div>
      </div>
      ${years.length > 1 ? `<div style="margin-top:6px">
        <b style="font-size:14px">Every year of this tournament</b>
        <div class="dtwrap" style="margin-top:6px"><table class="dt">
          <thead><tr><th class="l">Year</th><th>Field</th><th>Made cut</th><th>Cut at</th>
            <th>Total rax</th><th>Rax per player</th><th>Best</th></tr></thead>
          <tbody>${years.map(y =>
            `<tr class="clickable" data-gyear="${y.season}" data-gid2="${y.gameId}">`
            + `<td class="l">${y.season}${String(y.season) === String(season) ? ' <span class="note">shown</span>' : ''}</td>`
            + `<td>${Number(y.players || 0).toLocaleString()}</td>`
            + `<td>${y.madeCut ? Number(y.madeCut).toLocaleString() : '<span class="dim">—</span>'}</td>`
            + `<td>${y.cutLine == null ? '<span class="dim">—</span>' : gfPar(y.cutLine)}</td>`
            + `<td>${Number(y.totalRax || 0).toLocaleString()}</td>`
            + `<td>${y.avgRax == null ? '—' : Number(y.avgRax).toFixed(1)}</td>`
            + `<td>${Number(y.bestRax || 0).toLocaleString()}</td></tr>`).join('')}
          </tbody></table></div>
        <p class="note" style="margin-top:6px">Click a year to swap the leaderboard below to it.</p>
      </div>` : `<p class="note">${years.length === 1
          ? 'Only one year of this tournament has been collected so far.'
          : 'This event has no name yet, so its other years cannot be matched up.'}</p>`}
      <div style="margin-top:14px">
        <div id="gf-lb"></div>
      </div>
    </div>`;
    gfBoard = { rows, season };
    gfDrawBoard();
  }

  // The leaderboard on its own, so the finish/rax toggle redraws this table
  // and nothing else on the card. Finish order is how the tournament actually
  // ended; rax order is who earned the most from it - they are not the same,
  // because a long shot who makes the cut can out-earn a better finisher.
  function gfDrawBoard(){
    const el = $b('#gf-lb');
    if(!el || !gfBoard) return;
    const { season } = gfBoard;
    const rows = gfBoard.rows.slice().sort(gfBoardSort === 'rax'
      ? (a, b) => (Number(b.rax) || 0) - (Number(a.rax) || 0)
      : (a, b) => gfFinish(a.position) - gfFinish(b.position)
                  || (Number(b.rax) || 0) - (Number(a.rax) || 0));
    const made = gfBoard.rows.filter(r => String(r.position || '').toUpperCase() !== 'CUT').length;
    el.innerHTML = `
      <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
        <b style="font-size:14px">Leaderboard — ${esc(String(season))}</b>
        <div class="seg" role="group" aria-label="Order">
          <button data-gbs="finish" aria-pressed="${gfBoardSort === 'finish'}">Finish</button>
          <button data-gbs="rax"    aria-pressed="${gfBoardSort === 'rax'}">Rax earned</button>
        </div>
        <span class="note">${made.toLocaleString()} made the cut of ${gfBoard.rows.length.toLocaleString()}</span>
      </div>
      <div class="dtwrap" style="margin-top:6px"><table class="dt">
        <thead><tr><th class="l" style="width:1%">#</th><th class="l">Player</th><th class="l">Country</th>
          <th class="l">Finish</th><th class="l">Cut</th><th>To par</th><th>Rax</th><th>Rating</th></tr></thead>
        <tbody>${rows.length ? rows.map((r, i) =>
          `<tr><td class="l dim">${i + 1}</td><td class="l">${esc(r.player || '')}</td>`
          + `<td class="l">${esc(r.team || '')}</td>`
          + `<td class="l">${r.position ? esc(r.position) : '<span class="dim">—</span>'}</td>`
          + `<td class="l">${gfCutCell(r.position)}</td>`
          + `<td>${gfPar(r.toPar)}</td>`
          + `<td>${Number(r.rax || 0).toLocaleString()}</td>`
          + `<td>${r.rating == null ? '—' : Number(r.rating).toFixed(2)}</td></tr>`).join('')
          : '<tr><td class="l" colspan="8">No rows for that event.</td></tr>'}
        </tbody></table></div>`;
  }

  /* ----- Rax shift ---------------------------------------------------------
     NBA and NHL are changing what a game rating pays. This runs the new
     curve over seasons already in the game log and sets it beside what each
     player actually earned, so the size of the change is a number rather
     than a guess. Nothing here needs collecting - the ratings and the rax
     have been in the log since the seasons were logged. */
  const SH = { view:'players', pairs:[], q:'', minGames:'20', sort:'diff', dir:'desc',
               offset:0, limit:100, ready:false, total:0, curve:null, seasons:[],
               playerId:0, who:'' };
  /* Basketball labels a season by the year it ENDS, hockey by the year it
     STARTS - so nba 2026 is 25/26 while nhl 2026 is 26/27. Reading both the
     same way had the hockey seasons off by one everywhere they showed. */
  const SEASON_STARTS = new Set(['nhl', 'nfl', 'ncaaf', 'soccer']);
  const seasonLabelFor = (sp, y) => {
    const n = Number(y);
    return SEASON_STARTS.has(String(sp || '').toLowerCase())
      ? `${String(n).slice(2)}/${String(n + 1).slice(2)}`
      : `${String(n - 1).slice(2)}/${String(n).slice(2)}`;
  };
  const shSeason = (y, sp) => seasonLabelFor(sp || 'nba', y);
  const shNum = (v, d) => v == null ? '&mdash;'
    : Number(v).toLocaleString(undefined, { minimumFractionDigits: d || 0,
                                            maximumFractionDigits: d || 0 });
  const SH_COLS = [
    ['rank',          '#',          'n'],
    ['player',        'Player',     'l'],
    ['sport',         'Sport',      'l'],
    ['season',        'Season',     'l'],
    ['games',         'Games',      'n'],
    ['rax',           'Rax',        'n'],
    ['hypo',          'Hypo rax',   'n'],
    ['raxPerGame',    'Rax/g',      'n'],
    ['diff',          'Difference', 'n'],
    ['bestRax',       'Best',       'n'],
    ['owners',        'Owners',     'n'],
    ['rating',        'Rating',     'n'],
    ['ratingPerGame', 'Rating/g',   'n'],
    ['copy',          '',           'l']
  ];
  const SH_GAME_COLS = [
    ['rank',     '#',          'n'],
    ['player',   'Player',     'l'],
    ['sport',    'Sport',      'l'],
    ['season',   'Season',     'l'],
    ['day',      'Date',       'l'],
    ['opponent', 'Opponent',   'l'],
    ['result',   'Result',     'l'],
    ['rating',   'Rating',     'n'],
    ['rax',      'Rax',        'n'],
    ['hypo',     'Hypo rax',   'n'],
    ['diff',     'Difference', 'n'],
    ['copy',     '',           'l']
  ];
  const shCols = () => SH.view === 'games' ? SH_GAME_COLS : SH_COLS;
  const SH_NOSORT = ['rank', 'sport', 'season', 'opponent', 'result', 'copy'];

  /* One line per row, ready to paste somewhere else. Columns are divided by
     a bar and nothing is padded out: spaces used for alignment collapse the
     moment the text lands anywhere that is not a fixed-width font, which is
     most places a line like this gets pasted. Plain numbers, no thousands
     separators and no percentage - the figures and nothing to tidy up. */
  const shSigned = n => (Number(n) > 0 ? '+' : '') + Number(n);
  const sh2 = n => Number(n).toFixed(2);
  // Short forms for the handful of names that are a mouthful in a chat line.
  const SH_SHORT = {
    'Shai Gilgeous-Alexander': 'SGA',
    'Giannis Antetokounmpo': 'Giannis',
    'Victor Wembanyama': 'Wemby'
  };
  const shName = n => SH_SHORT[String(n || '').trim()] || n;
  function shLine(r){
    const season = shSeason(r.season, r.sport);
    if(SH.view === 'games'){
      const when = String(r.day || '').slice(5).replace('-', '/');
      const vs = r.opponent ? ` vs ${r.opponent}` : '';
      return [shName(r.player), season, when + vs, sh2(r.rating), r.rax, r.hypo, shSigned(r.diff)]
        .join(' | ');
    }
    return [shName(r.player), season, r.games, r.rax, r.hypo,
            `${sh2(r.raxPerGame)} -> ${sh2(r.hypoPerGame)}`, shSigned(r.diff)].join(' | ');
  }

  function shQs(extra){
    const p = new URLSearchParams({ earn:'shift', view: SH.view, sort: SH.sort, dir: SH.dir,
                                    limit: SH.limit, offset: SH.offset });
    if(SH.pairs.length && SH.pairs.length !== SH.seasons.length){
      p.set('seasons', SH.pairs.map(x => x.replace('|', ':')).join(','));
    }
    if(SH.view === 'games' && SH.playerId) p.set('playerId', SH.playerId);
    else if(SH.q) p.set('q', SH.q);
    if(SH.view === 'players' && SH.minGames) p.set('minGames', SH.minGames);
    for(const k in (extra||{})) p.set(k, extra[k]);
    return '/api/rax?' + p.toString();
  }

  /* The same season blocks the other game-data views use, cut to the eight
     NBA and NHL seasons this comparison can speak to. All of them are on to
     begin with; turning some off narrows every column at once. */
  function shDrawSeasons(){
    if(!SH.seasons.length){
      $b('#sh-seasons').innerHTML = '<span class="note">Nothing in the log yet.</span>';
      return;
    }
    const bySport = new Map();
    for(const k of SH.seasons){
      const [sp, se] = k.split('|');
      if(!bySport.has(sp)) bySport.set(sp, []);
      bySport.get(sp).push(Number(se));
    }
    const open = new Set([...$b('#sh-seasons').querySelectorAll('details[open]')].map(d => d.dataset.sp));
    $b('#sh-seasons').innerHTML = [...bySport.entries()].map(([sp, years]) => {
      const on = years.filter(y => SH.pairs.includes(`${sp}|${y}`));
      const isOpen = open.size ? open.has(sp) : true;
      return `<details class="sgrp" data-sp="${esc(sp)}"${isOpen ? ' open' : ''}>`
        + `<summary>${esc(CB_SPORT_LABEL[sp] || sp)}`
        + `<span class="note">${years.length} season${years.length === 1 ? '' : 's'}</span>`
        + (on.length ? `<span class="tick">${on.length} selected</span>` : '')
        + '</summary><div class="seasons">'
        + years.sort((a, b) => b - a).map(y => {
            const key = `${sp}|${y}`;
            return `<button class="btn-ghost" data-shpair="${esc(key)}" `
              + `aria-pressed="${SH.pairs.includes(key) ? 'true' : 'false'}">`
              + `${esc(shSeason(y, sp))}</button>`;
          }).join('')
        + `<button class="btn-ghost" data-shall="${esc(sp)}">`
        + `${on.length === years.length ? 'None' : 'All'}</button>`
        + '</div></details>';
    }).join('');
    const names = SH.pairs.slice().sort().map(k => {
      const [sp, se] = k.split('|');
      return `${CB_SPORT_LABEL[sp] || sp} ${shSeason(se, sp)}`;
    });
    $b('#sh-scope').textContent = !SH.pairs.length
      ? 'Pick at least one season.'
      : SH.pairs.length === SH.seasons.length
        ? 'Showing every NBA and NHL season in the log.'
        : `Showing ${names.join(', ')}`;
  }

  function shDrawHead(){
    $b('#sh-head').innerHTML = '<tr>' + shCols().map(c => {
      const on = SH.sort === c[0];
      const arrow = on ? (SH.dir === 'desc' ? ' ▼' : ' ▲') : '';
      const sortable = !SH_NOSORT.includes(c[0]);
      return `<th class="${c[2] === 'l' ? 'l' : 'num'}${on ? ' on' : ''}"`
        + `${sortable ? ` data-shc="${c[0]}"` : ' style="cursor:default"'}>`
        + esc(c[1]) + arrow + '</th>';
    }).join('') + '</tr>';
  }

  function shCell(r, k){
    if(k === 'copy')     return `<button class="btn-ghost shcopy" data-shcopy="${esc(shLine(r))}">Copy line</button>`;
    if(k === 'season')   return esc(shSeason(r.season, r.sport));
    if(k === 'sport')    return esc(String(r.sport || '').toUpperCase());
    if(k === 'player')   return esc(r.player || '')
      + (r.team ? ` <span class="note">${esc(r.team)}</span>` : '');
    if(k === 'day')      return esc(String(r.day || '').slice(5).replace('-', '/'))
      + (r.seasonType && r.seasonType !== 'regularseason'
          ? ` <span class="note">${esc(r.seasonType === 'postseason' ? 'playoffs' : 'all-star')}</span>` : '');
    if(k === 'opponent') return esc(r.opponent || '');
    if(k === 'result'){
      if(!r.result) return '&mdash;';
      const sc = (r.teamScore != null && r.oppScore != null) ? ` ${r.teamScore}–${r.oppScore}` : '';
      return `<span style="color:var(--${r.result === 'W' ? 'good' : 'bad'})">${esc(r.result)}</span>`
        + `<span class="note">${esc(sc)}</span>`;
    }
    if(k === 'diff'){
      const n = Number(r.diff || 0);
      const cls = n > 0 ? 'good' : n < 0 ? 'bad' : '';
      return `<span${cls ? ` style="color:var(--${cls})"` : ''}>${n > 0 ? '+' : ''}${shNum(n)}`
        + (r.pct != null ? ` <span class="note">${shNum(r.pct, 1)}%</span>` : '') + '</span>';
    }
    if(k === 'raxPerGame')    return shNum(r.raxPerGame, 2)
      + ` <span class="note">&rarr; ${shNum(r.hypoPerGame, 2)}</span>`;
    if(k === 'ratingPerGame') return shNum(r.ratingPerGame, 2);
    if(k === 'rating')        return shNum(r.rating, SH.view === 'games' ? 2 : 1);
    if(k === 'owners')        return r.owners == null ? '&mdash;' : shNum(r.owners);
    return shNum(r[k]);
  }

  async function shLoad(){
    shDrawHead();
    $b('#sh-mg').classList.toggle('hide', SH.view !== 'players');
    $b('#sh-all').classList.toggle('hide', !(SH.view === 'games' && SH.playerId));
    $b('#sh-q').disabled = SH.view === 'games' && !!SH.playerId;
    if(!SH.pairs.length && SH.seasons.length){
      $b('#sh-body').innerHTML = '';
      $b('#sh-count').textContent = 'Pick at least one season.';
      return;
    }
    $b('#sh-count').textContent = 'Working it out…';
    let d;
    try { d = await (await fetch(shQs())).json(); }
    catch(e){ $b('#sh-count').textContent = 'Could not load the comparison.'; return; }
    if(d && d.error){ $b('#sh-count').textContent = d.error; return; }
    SH.total = Number(d.total || 0);
    SH.curve = d.curve || SH.curve;
    if(Array.isArray(d.seasons) && d.seasons.length && !SH.seasons.length){
      SH.seasons = d.seasons.slice();
      if(!SH.pairs.length) SH.pairs = SH.seasons.slice();
      shDrawSeasons();
    }
    const rows = d.rows || [];
    const cols = shCols();
    $b('#sh-body').innerHTML = rows.length ? rows.map(r =>
      `<tr${SH.view === 'players' ? ` class="clickable" data-shpid="${r.playerId}"`
        + ` data-shpair="${esc(r.sport + '|' + r.season)}" data-shwho="${esc(r.player || '')}"` : ''}>`
      + cols.map(c => `<td class="${c[2] === 'l' ? 'l' : 'num'}">${shCell(r, c[0])}</td>`).join('')
      + '</tr>').join('')
      : `<tr><td colspan="${cols.length}" class="note">Nothing matches that.</td></tr>`;

    const from = SH.total ? SH.offset + 1 : 0;
    const to = Math.min(SH.offset + SH.limit, SH.total);
    /* Every game is read a season at a time and only the first slice of each
       is kept, so when that slice fills up the count is a floor, not a total.
       Saying "800 games" there would be a plain lie about a log holding
       hundreds of thousands, so it says what it is instead. */
    const what = SH.view === 'games' ? 'games' : 'player-seasons';
    $b('#sh-count').innerHTML = (d.capped
        ? `The biggest ${rows.length} by ${esc(SH.sort === 'diff' ? 'difference' : SH.sort)}`
          + ` <span class="note">\u2014 page on for more</span>`
        : `${shNum(SH.total)} ${what}`)
      + (SH.view === 'games' && SH.who ? ` &mdash; ${esc(SH.who)}` : '')
      + (SH.view === 'players' ? ' <span class="note">click a row for that season game by game</span>' : '')
      + (Number(d.building) ? ` <span class="note">\u2014 still building ${d.building} season`
          + `${Number(d.building) === 1 ? '' : 's'}, hit Refresh in a moment for the rest</span>` : '');
    $b('#sh-page').textContent = !SH.total ? ''
      : d.capped ? `${from}\u2013${from + rows.length - 1}`
      : `${from}\u2013${to} of ${shNum(SH.total)}`;
    $b('#sh-prev').disabled = SH.offset <= 0;
    $b('#sh-next').disabled = d.capped ? rows.length < SH.limit : to >= SH.total;
    if(SH.curve) $b('#sh-key').innerHTML =
      `<p>Each game's rating is rounded and paid out twice: once under the old rule, once under the new one. `
      + `Playoff and all-star games double, as they do now. Pre-season and off-season games earn nothing and are left out.</p>`
      + `<p><strong>Old</strong> &mdash; NBA paid the rating itself (a 5 paid 5). NHL paid the rating and a fifth on top (a 5 paid 6, a 10 paid 12). `
      + `Both read off the log rather than assumed.</p>`
      + `<p><strong>New</strong> &mdash; NBA ${SH.curve.nba.map((v,i)=>`${i}→${v}`).slice(1).join(', ')}. `
      + `NHL ${SH.curve.nhl.map((v,i)=>`${i}→${v}`).slice(1).join(', ')}.</p>`
      + `<p>One caveat on 25/26: the rax recorded against those games runs about a tenth above what their ratings alone would pay, `
      + `which earlier seasons do not. Whatever the reason, it makes 25/26's difference read a little smaller than the others.</p>`
      + `<p><strong>Rax</strong> is what the player actually earned. <strong>Hypo rax</strong> is the same games under the new curve. `
      + `<strong>Rax/g</strong> shows old then new. <strong>Rating</strong> is the season total, <strong>Rating/g</strong> the average.</p>`;
  }

  function shGo(){ SH.offset = 0; shLoad(); }

  function shSetView(v){
    if(SH.view === v) return;
    SH.view = v;
    SH.offset = 0;
    SH.sort = v === 'games' ? 'diff' : 'diff';
    SH.dir = 'desc';
    /* Coming back from one player's games, the seasons go back to the full
       set - they were narrowed to that player's season by the click, not by
       anything the reader chose. */
    if(v === 'players'){
      if(SH.playerId && SH.seasons.length){ SH.pairs = SH.seasons.slice(); shDrawSeasons(); }
      SH.playerId = 0; SH.who = '';
    }
    box.querySelectorAll('[data-shv]').forEach(x =>
      x.setAttribute('aria-pressed', x.dataset.shv === v ? 'true' : 'false'));
    shLoad();
  }

  function shInit(){
    if(SH.ready) return shLoad();
    SH.ready = true;
    $b('#sh-intro').innerHTML = 'What NBA and NHL seasons already in the log would have paid under the new rating curve.';
    $b('#sh-refresh').addEventListener('click', () => shLoad());
    $b('#sh-prev').addEventListener('click', () => { SH.offset = Math.max(0, SH.offset - SH.limit); shLoad(); });
    $b('#sh-next').addEventListener('click', () => { SH.offset += SH.limit; shLoad(); });
    $b('#sh-dl').addEventListener('click', () => { location.href = shQs({ format:'csv' }); });
    $b('#sh-mg').addEventListener('change', e => {
      SH.minGames = e.target.value.replace(/\D+/g, ''); shGo();
    });
    $b('#sh-all').addEventListener('click', () => {
      SH.playerId = 0; SH.who = ''; SH.q = ''; $b('#sh-q').value = '';
      SH.pairs = SH.seasons.slice(); shDrawSeasons(); shGo();
    });
    let shTyping;
    $b('#sh-q').addEventListener('input', e => {
      clearTimeout(shTyping);
      const v = e.target.value;
      shTyping = setTimeout(() => { SH.q = v; SH.playerId = 0; SH.who = ''; shGo(); }, 300);
    });
    $b('#cb-shift').addEventListener('click', e => {
      const v = e.target.closest('[data-shv]');
      if(v) return shSetView(v.dataset.shv);

      const all = e.target.closest('[data-shall]');
      if(all){
        const sp = all.dataset.shall;
        const mine = SH.seasons.filter(k => k.split('|')[0] === sp);
        const hasAll = mine.every(k => SH.pairs.includes(k));
        SH.pairs = hasAll ? SH.pairs.filter(k => !mine.includes(k))
                          : [...new Set(SH.pairs.concat(mine))];
        shDrawSeasons(); return shGo();
      }

      const chip = e.target.closest('#sh-seasons [data-shpair]');
      if(chip){
        const k = chip.dataset.shpair;
        SH.pairs = SH.pairs.includes(k) ? SH.pairs.filter(x => x !== k) : SH.pairs.concat(k);
        shDrawSeasons(); return shGo();
      }

      const cp = e.target.closest('[data-shcopy]');
      if(cp){
        // Before the row handler, so copying never opens the player as well.
        const was = cp.textContent;
        copyText(cp.dataset.shcopy).then(ok => {
          cp.textContent = ok ? 'Copied' : 'Could not copy';
          setTimeout(() => { cp.textContent = was; }, 1200);
        });
        return;
      }

      /* A row in the season view opens that player's games for that season
         alone - the thing you want the moment a difference looks surprising. */
      const row = e.target.closest('#sh-body tr[data-shpid]');
      if(row){
        SH.playerId = Number(row.dataset.shpid);
        SH.who = row.dataset.shwho || '';
        SH.pairs = [row.dataset.shpair];
        SH.q = ''; $b('#sh-q').value = '';
        shDrawSeasons();
        return shSetView('games');
      }

      const th = e.target.closest('#sh-head [data-shc]');
      if(th){
        const k = th.dataset.shc;
        if(SH.sort === k) SH.dir = SH.dir === 'desc' ? 'asc' : 'desc';
        else { SH.sort = k; SH.dir = (k === 'player' || k === 'day') ? 'asc' : 'desc'; }
        return shGo();
      }
    });
    shLoad();
  }

  /* ----- Historical ---------------------------------------------------------
     NFL seasons from 2000 to 2022. Real serves a real per-game rating for
     every one of them and no rax at all, so the earnings here are worked
     out: five times the rating for the offence and kickers, seven for the
     defence and punters, doubled in the playoffs. The boosted column adds
     the standings multiplier Real brought in during December 2025, which
     these seasons never actually had - a what-if, kept in its own column.

     These seasons are deliberately absent from By player and Every game.
     Having no rax and no owners, they would read as blanks there and quietly
     break any multi-season total. */
  const HS = { sport:'nfl', view:'players', years:[], pick:[], q:'', minGames:'4',
               sort:'estRax', dir:'desc', offset:0, limit:100, ready:false, total:0,
               playerId:0, who:'', byYears:{} };
  const hsYear = y => seasonLabelFor(HS.sport, y);
  const HS_COLS = [
    ['rank',          '#',          'n'],
    ['player',        'Name',       'l'],
    ['team',          'Team',       'l'],
    ['season',        'Year',       'l'],
    ['games',         'Games',      'n'],
    ['rating',        'Rating',     'n'],
    ['estRax',        'Est rax',    'n'],
    ['copy',          '',           'l']
  ];
  const HS_GAME_COLS = [
    ['rank',     '#',        'n'],
    ['player',   'Name',     'l'],
    ['team',     'Team',     'l'],
    ['season',   'Year',     'l'],
    ['day',      'Date',     'l'],
    ['opponent', 'Opponent', 'l'],
    ['result',   'Result',   'l'],
    ['rating',   'Rating',   'n'],
    ['estRax',   'Est rax',  'n'],
    ['copy',     '',         'l']
  ];
  const hsCols = () => HS.view === 'games' ? HS_GAME_COLS : HS_COLS;
  const HS_NOSORT = ['rank', 'team', 'season', 'opponent', 'result', 'copy'];

  function hsLine(r){
    const y = hsYear(r.season);
    if(HS.view === 'games'){
      const when = String(r.day || '').slice(5).replace('-', '/');
      return [shName(r.player), r.team || '', y, when + (r.opponent ? ` vs ${r.opponent}` : ''),
              sh2(r.rating), r.estRax].join(' | ');
    }
    return [shName(r.player), r.team || '', y, r.games, sh2(r.rating), r.estRax].join(' | ');
  }

  function hsQs(extra){
    const p = new URLSearchParams({ hist:'board', sport: HS.sport, view: HS.view,
                                    sort: HS.sort, dir: HS.dir,
                                    limit: HS.limit, offset: HS.offset });
    if(HS.pick.length && HS.pick.length !== HS.years.length) p.set('seasons', HS.pick.join(','));
    if(HS.view === 'games' && HS.playerId) p.set('playerId', HS.playerId);
    else if(HS.q) p.set('q', HS.q);
    if(HS.view === 'players' && HS.minGames) p.set('minGames', HS.minGames);
    for(const k in (extra||{})) p.set(k, extra[k]);
    return '/api/rax?' + p.toString();
  }

  function hsDrawSeasons(){
    if(!HS.years.length){ $b('#hs-seasons').innerHTML = '<span class="note">Nothing collected yet.</span>'; return; }
    const open = !!$b('#hs-seasons').querySelector('details[open]');
    const on = HS.years.filter(y => HS.pick.includes(y));
    $b('#hs-seasons').innerHTML =
      `<details class="sgrp" data-sp="${esc(HS.sport)}"${open || !HS.ready ? ' open' : ''}>`
      + `<summary>${esc(CB_SPORT_LABEL[HS.sport] || HS.sport)}`
      + `<span class="note">${HS.years.length} seasons</span>`
      + (on.length ? `<span class="tick">${on.length} selected</span>` : '')
      + '</summary><div class="seasons">'
      + HS.years.map(y => `<button class="btn-ghost" data-hsy="${y}" `
          + `aria-pressed="${HS.pick.includes(y) ? 'true' : 'false'}">${esc(hsYear(y))}</button>`).join('')
      + `<button class="btn-ghost" data-hsall="1">${on.length === HS.years.length ? 'None' : 'All'}</button>`
      + '</div></details>';
    $b('#hs-scope').textContent = !HS.pick.length
      ? 'Pick at least one season.'
      : HS.pick.length === HS.years.length
        ? `Showing every ${CB_SPORT_LABEL[HS.sport] || HS.sport} season from `
          + `${hsYear(HS.years[HS.years.length - 1])} to ${hsYear(HS.years[0])}.`
        : 'Showing ' + HS.pick.slice().sort((a, b) => b - a).map(hsYear).join(', ');
  }

  function hsDrawHead(){
    $b('#hs-head').innerHTML = '<tr>' + hsCols().map(c => {
      const on = HS.sort === c[0];
      const arrow = on ? (HS.dir === 'desc' ? ' ▼' : ' ▲') : '';
      const sortable = !HS_NOSORT.includes(c[0]);
      return `<th class="${c[2] === 'l' ? 'l' : 'num'}${on ? ' on' : ''}"`
        + `${sortable ? ` data-hsc="${c[0]}"` : ' style="cursor:default"'}>`
        + esc(c[1]) + arrow + '</th>';
    }).join('') + '</tr>';
  }

  function hsCell(r, k){
    if(k === 'copy')     return `<button class="btn-ghost shcopy" data-shcopy="${esc(hsLine(r))}">Copy line</button>`;
    if(k === 'season')   return esc(hsYear(r.season));
    if(k === 'player')   return esc(r.player || '')
      + (r.position ? ` <span class="note">${esc(r.position)}</span>` : '');
    if(k === 'team')     return esc(r.team || '');
    if(k === 'day')      return esc(String(r.day || '').slice(5).replace('-', '/'))
      + (r.seasonType === 'postseason' ? ' <span class="note">playoffs</span>' : '');
    if(k === 'opponent') return esc(r.opponent || '');
    if(k === 'result'){
      if(!r.result) return '&mdash;';
      const sc = (r.teamScore != null && r.oppScore != null) ? ` ${r.teamScore}–${r.oppScore}` : '';
      return `<span style="color:var(--${r.result === 'W' ? 'good' : 'bad'})">${esc(r.result)}</span>`
        + `<span class="note">${esc(sc)}</span>`;
    }
    if(k === 'rating')   return shNum(r.rating, HS.view === 'games' ? 2 : 1);
    return shNum(r[k]);
  }

  async function hsLoad(){
    hsDrawHead();
    $b('#hs-mg').classList.toggle('hide', HS.view !== 'players');
    $b('#hs-all').classList.toggle('hide', !(HS.view === 'games' && HS.playerId));
    $b('#hs-q').disabled = HS.view === 'games' && !!HS.playerId;
    if(HS.years.length && !HS.pick.length){
      $b('#hs-body').innerHTML = ''; $b('#hs-count').textContent = 'Pick at least one season.'; return;
    }
    $b('#hs-count').textContent = 'Working it out…';
    let d;
    try { d = await (await fetch(hsQs())).json(); }
    catch(e){ $b('#hs-count').textContent = 'Could not load the historical board.'; return; }
    if(d && d.error){ $b('#hs-count').textContent = d.error; return; }
    HS.total = Number(d.total || 0);
    if(Array.isArray(d.seasons) && d.seasons.length && !HS.years.length){
      HS.years = d.seasons.slice().sort((a, b) => b - a);
      if(!HS.pick.length) HS.pick = HS.years.slice();
      hsDrawSeasons();
    }
    const rows = d.rows || [];
    const cols = hsCols();
    $b('#hs-body').innerHTML = rows.length ? rows.map(r =>
      `<tr${HS.view === 'players' ? ` class="clickable" data-hspid="${r.playerId}"`
        + ` data-hsyr="${r.season}" data-hswho="${esc(r.player || '')}"` : ''}>`
      + cols.map(c => `<td class="${c[2] === 'l' ? 'l' : 'num'}">${hsCell(r, c[0])}</td>`).join('')
      + '</tr>').join('')
      : `<tr><td colspan="${cols.length}" class="note">Nothing here yet — this season may still be collecting.</td></tr>`;

    const from = HS.total ? HS.offset + 1 : 0;
    const to = Math.min(HS.offset + HS.limit, HS.total);
    $b('#hs-count').innerHTML = (d.capped
        ? `The biggest ${rows.length} by est rax <span class="note">— page on for more</span>`
        : `${shNum(HS.total)} ${HS.view === 'games' ? 'games' : 'player-seasons'}`)
      + (HS.view === 'games' && HS.who ? ` &mdash; ${esc(HS.who)}` : '')
      + (HS.view === 'players' ? ' <span class="note">click a row for that season game by game</span>' : '')
      + (Number(d.building) ? ` <span class="note">— ${d.building} season`
          + `${Number(d.building) === 1 ? '' : 's'} still working out, hit Refresh in a moment</span>` : '');
    $b('#hs-page').textContent = !HS.total ? ''
      : d.capped ? `${from}–${from + rows.length - 1}`
      : `${from}–${to} of ${shNum(HS.total)}`;
    $b('#hs-prev').disabled = HS.offset <= 0;
    $b('#hs-next').disabled = d.capped ? rows.length < HS.limit : to >= HS.total;
    $b('#hs-key').innerHTML = HS.sport === 'nba'
      ? `<p>These seasons carry a real per-game rating from Real and no rax at all, so the earnings here are `
        + `worked out rather than read.</p>`
        + `<p><strong>Est rax</strong> is one rax a rating point, doubled in the playoffs and only then rounded `
        + `— and rounded at .6 rather than .5, so a 3.3 in a playoff game is 6.6 and pays 7, while a 6.5 pays 6. `
        + `Pre-season and off-season pay nothing and are left out of the games and rating totals as well.</p>`
      : `<p>These seasons carry a real per-game rating from Real and no rax at all — cards did not exist yet — `
      + `so the earnings here are worked out rather than read.</p>`
      + `<p><strong>Est rax</strong> is today's rate card run over old games: five times the rating for QB, RB, `
      + `WR, TE and kickers, seven for DB, LB, DL and punters, doubled in the playoffs. Pre-season pays nothing `
      + `and is left out of the games and rating totals as well.</p>`
      + `<p>Worth knowing what that is and is not. It is not what these seasons paid \u2014 every season from 2021 `
      + `to 2024 paid a flat five to everyone, defenders included, and the seven-times defensive rate only arrived `
      + `for 2025. So this is what these games would be worth under the rules as they stand, not a reconstruction `
      + `of what was actually banked.</p>`;
  }

  function hsIntro(){
    $b('#hs-intro').innerHTML = HS.sport === 'nba'
      ? 'NBA back to the 2003-04 season, as far as Real serves a rating. The rax is worked out, '
        + 'because none was ever paid.'
      : 'NFL back to the 2000 season. Real keeps a per-game rating for all of it; '
        + 'the rax is worked out, because none was ever paid.';
  }

  function hsSetSport(sp){
    if(HS.sport === sp) return;
    HS.sport = sp;
    HS.years = HS.byYears[sp] ? HS.byYears[sp].slice() : [];
    HS.pick = HS.years.slice();
    HS.offset = 0; HS.playerId = 0; HS.who = ''; HS.q = '';
    const q = $b('#hs-q'); if(q) q.value = '';
    box.querySelectorAll('[data-hss]').forEach(x =>
      x.setAttribute('aria-pressed', x.dataset.hss === sp ? 'true' : 'false'));
    hsIntro(); hsDrawSeasons(); hsLoad();
  }

  function hsGo(){ HS.offset = 0; hsLoad(); }

  function hsSetView(v){
    if(HS.view === v) return;
    HS.view = v; HS.offset = 0; HS.sort = 'estRax'; HS.dir = 'desc';
    if(v === 'players'){
      if(HS.playerId && HS.years.length){ HS.pick = HS.years.slice(); hsDrawSeasons(); }
      HS.playerId = 0; HS.who = '';
    }
    box.querySelectorAll('[data-hsv]').forEach(x =>
      x.setAttribute('aria-pressed', x.dataset.hsv === v ? 'true' : 'false'));
    hsLoad();
  }

  function hsInit(){
    if(HS.ready) return hsLoad();
    HS.ready = true;
    hsIntro();
    $b('#hs-refresh').addEventListener('click', () => hsLoad());
    $b('#hs-prev').addEventListener('click', () => { HS.offset = Math.max(0, HS.offset - HS.limit); hsLoad(); });
    $b('#hs-next').addEventListener('click', () => { HS.offset += HS.limit; hsLoad(); });
    $b('#hs-dl').addEventListener('click', () => { location.href = hsQs({ format:'csv' }); });
    $b('#hs-mg').addEventListener('change', e => { HS.minGames = e.target.value.replace(/\D+/g, ''); hsGo(); });
    $b('#hs-all').addEventListener('click', () => {
      HS.playerId = 0; HS.who = ''; HS.q = ''; $b('#hs-q').value = '';
      HS.pick = HS.years.slice(); hsDrawSeasons(); hsGo();
    });
    let hsTyping;
    $b('#hs-q').addEventListener('input', e => {
      clearTimeout(hsTyping);
      const v = e.target.value;
      hsTyping = setTimeout(() => { HS.q = v; HS.playerId = 0; HS.who = ''; hsGo(); }, 300);
    });
    $b('#cb-hist').addEventListener('click', e => {
      const cp = e.target.closest('[data-shcopy]');
      if(cp){
        const was = cp.textContent;
        copyText(cp.dataset.shcopy).then(ok => {
          cp.textContent = ok ? 'Copied' : 'Could not copy';
          setTimeout(() => { cp.textContent = was; }, 1200);
        });
        return;
      }
      const sw = e.target.closest('[data-hss]');
      if(sw) return hsSetSport(sw.dataset.hss);
      const v = e.target.closest('[data-hsv]');
      if(v) return hsSetView(v.dataset.hsv);
      const all = e.target.closest('[data-hsall]');
      if(all){
        HS.pick = HS.pick.length === HS.years.length ? [] : HS.years.slice();
        hsDrawSeasons(); return hsGo();
      }
      const chip = e.target.closest('#hs-seasons [data-hsy]');
      if(chip){
        const y = Number(chip.dataset.hsy);
        HS.pick = HS.pick.includes(y) ? HS.pick.filter(x => x !== y) : HS.pick.concat(y);
        hsDrawSeasons(); return hsGo();
      }
      const row = e.target.closest('#hs-body tr[data-hspid]');
      if(row){
        HS.playerId = Number(row.dataset.hspid);
        HS.who = row.dataset.hswho || '';
        HS.pick = [Number(row.dataset.hsyr)];
        HS.q = ''; $b('#hs-q').value = '';
        hsDrawSeasons();
        return hsSetView('games');
      }
      const th = e.target.closest('#hs-head [data-hsc]');
      if(th){
        const k = th.dataset.hsc;
        if(HS.sort === k) HS.dir = HS.dir === 'desc' ? 'asc' : 'desc';
        else { HS.sort = k; HS.dir = (k === 'player' || k === 'day') ? 'asc' : 'desc'; }
        return hsGo();
      }
    });
    hsLoad();
  }

  // The views share one modal, so switching hides everything that
  // belongs to the other side rather than leaving dead controls on screen.
  function applyMode(){
    const gf = st.mode === 'golf';
    const pk = st.mode === 'pack';
    const sh = st.mode === 'shift';
    const hs = st.mode === 'hist';
    const table = !gf && !pk && !sh && !hs;
    $b('#cb-pack').classList.toggle('hide', !pk);
    $b('#cb-golf').classList.toggle('hide', !gf);
    $b('#cb-shift').classList.toggle('hide', !sh);
    $b('#cb-hist').classList.toggle('hide', !hs);
    $b('#cb-table').classList.toggle('hide', !table);
    $b('#cb-count').classList.toggle('hide', !table);
    $b('#cb-key').classList.toggle('hide', !table);
    $b('#cb-foot').classList.toggle('hide', !table);
    box.querySelectorAll('.cb-filt').forEach(x => {
      if(!table) x.classList.add('hide');
      else if(x.id !== 'cb-colbar' && !OT) x.classList.remove('hide');
    });
    /* Pack data and golf each carry their own picker - pack data a list of
       what has actually been collected, golf a tournament list - so the
       shared sport-and-season blocks are put away for both. */
    if(!OT) $b('#cb-seasons').classList.toggle('hide', pk || gf || sh || hs);
    $b('#cb-scope').classList.toggle('hide', pk || gf || sh || hs);
    if(table) drawSeasons();
    box.querySelectorAll('[data-cm]').forEach(x => x.classList.toggle('hide', !tabsOk.includes(x.dataset.cm) || (x.dataset.cm === 'pack' && !packOnly())));   // pack data has its own page
    if(gf) gfInit();
    else if(pk) pkInit();
    else if(sh) shInit();
    else if(hs) hsInit();
    else applyFilterVisibility();
  }

  (async () => {
    try {
      const d = await (await fetch('/api/rax?sport=ncaam&season=2026&gamelog=seasons')).json();
      available = (d && d.seasons) || [];
      if(available.length) st.pairs = [`${available[0].sport}|${available[0].season}`];
      if(OT && !available.length) throw new Error('none');
      const back = OT ? otRestore() : 0;
      drawSeasons(); drawCols(); applyFilterVisibility();
      if(OT){ applyMode(); tabSeen(); if(back) otLoad(false, back); else load(); loadTeams().then(() => { for(const [id, k] of [['team','team'],['conf','conference']]) $b('#cb-' + id).value = st[k] || ''; cbFiltCount(); }); return; }   // the rows don't wait for the filter lists
      await loadTeams();
      if(!['players', 'games'].includes(st.mode)){ applyMode(); return; }
      applyMode();
      load();
    } catch(e){ if(OT){ $b('#ot-sel').textContent = 'None'; $b('#cb-count').textContent = ''; $b('#cb-foot').classList.add('hide'); $b('#cb-body').innerHTML = `<tr class="ot-say"><td><b>The list of seasons didn't load</b><span class="note">Check your connection and try again.</span><button class="ot-b pri" data-sall0="1">Try again</button></td></tr>`; return; }
      $b('#cb-seasons').innerHTML = '<span class="note">Could not load seasons.</span>'; }
  })();

  let typing;
  box.addEventListener('input', e => {
    if(e.target.id === 'lk-name') return;
    if(e.target.id === 'lk-optanchor' || e.target.id === 'lk-cap') return;
    if(e.target.id === 'lk-q'){
      clearTimeout(lkTyping);
      lkTyping = setTimeout(lkSearch, 300);
      return;
    }
    if(e.target.id === 'gf-q'){ gfQuery = e.target.value; return gfPaint(); }
    if(e.target.id === 'pk-q'){ pkQ = e.target.value; pkPage = 0; return pkPaint(); }
    if(e.target.id === 'tg-q'){ tgQ = e.target.value; return tgPaint(); }
    if(e.target.id === 'pk-min'){
      pkMin = Math.max(0, parseInt(e.target.value, 10) || 0);
      clearTimeout(pkTyping);
      pkTyping = setTimeout(() => { pkRows = null; pkLoad(); }, 400);
      return;
    }
    const map = { 'cb-q':'q', 'cb-from':'from', 'cb-to':'to', 'cb-mg':'minGames',
                  'cb-mino':'minOwners', 'cb-maxo':'maxOwners',
                  'cb-minr':'minRax', 'cb-maxr':'maxRax' };
    if(!map[e.target.id]) return;
    st[map[e.target.id]] = e.target.value.trim();
    st.offset = 0;
    queue();
  });

  // Enter in any of those boxes is the same as pressing Refresh.
  box.addEventListener('keydown', e => {
    if(e.key !== 'Enter') return;
    if(!/^cb-(q|from|to|mg|mino|maxo|minr|maxr)$/.test(e.target.id || '')) return;
    e.preventDefault();
    if(dirty || OT) load();
  });

  applyVM(); drawRar();
  box.addEventListener('change', e => {
    if(e.target.id === 'cb-vm'){ VM = e.target.value === 'custom' ? 'custom' : 'simple'; try { localStorage.setItem(VM_KEY, VM); } catch (x) {}
      applyVM(); if(!cols().some(c => c[0] === st.sort)){ st.sort = 'rax'; st.dir = 'desc'; } drawCols(); return load(); }
    if(e.target.id === 'lk-lvl'){ lkLevel = +e.target.value; return lkDetail(); }
    if(e.target.id === 'lk-month'){ lkMonth = e.target.value; lkDay = ''; return lkBag(); }
    if(e.target.id === 'gf-season'){ gfSeason = e.target.value; return gfLoad(); }
    if(e.target.id === 'tg-rar'){ tgRar = e.target.value; return tgPaint(); }
    if(e.target.id === 'pk-price'){
      pkPrice = e.target.value;
      if(pkOpen){ const id = pkOpen, k = pkOpenKey; pkOpen = null; pkOpenPlayer(id, k); }
      return;
    }

    if(e.target.id === 'lk-cap'){
      const all = loadoutsRead();
      const v = Math.max(0, Math.min(90, Math.round(Number(e.target.value) || 0)));
      all.cap = v;
      loadoutsWrite(all);
      return;
    }
    if(e.target.dataset && e.target.dataset.lvl != null){
      const L = CB_LEVELS[+e.target.value];
      if(!L) return;
      const all = loadoutsRead();
      const card = loadoutCur(all).cards[+e.target.dataset.lvl];
      if(!card) return;
      card.level = L[0]; card.mult = L[1];
      loadoutsWrite(all);
      return lkBag();
    }
    const map = { 'cb-team':'team', 'cb-conf':'conference', 'cb-pos':'position', 'cb-type':'seasonType',
                  'cb-ha':'homeAway', 'cb-res':'result' };
    if(!map[e.target.id]) return;
    st[map[e.target.id]] = e.target.value;
    st.offset = 0;
    queue();
  });

  box.addEventListener('click', async e => {
    const lkr = e.target.closest('[data-lk]');
    if(lkr){
      const [sp, se, ...rest] = lkr.dataset.lk.split('|');
      return lkOpen(sp, +se, rest.join('|'));
    }
    if(e.target.closest('#lk-plus')){
      const r = $b('#lk-rarity');
      if(r) r.classList.toggle('hide');
      return;
    }
    if(e.target.closest('#lk-add')){
      if(!lkP) return;
      if(lkLevel < 0) return toast('Pick a card level first.');
      const L = CB_LEVELS[lkLevel];
      const rax = lkGames.reduce((t, g) => t + (Number(g.rax) || 0), 0);
      // Dates and base rax travel with the card, so the calendar can work out
      // which claims a day's cap would actually have let through.
      const games = lkGames
        .filter(g => g.day && Number(g.rax))
        .map(g => [String(g.day).slice(0, 10), Number(g.rax)]);
      const all = loadoutsRead();
      const set = loadoutCur(all);
      const key = `${lkP.sport}|${lkP.season}|${lkP.player}`;
      const at = set.cards.findIndex(c => `${c.sport}|${c.season}|${c.name}` === key);
      const card = { playerId: lkP.playerId, name: lkP.player, sport: lkP.sport,
                     season: lkP.season, level: L[0], mult: L[1], rax, games };
      const already = at >= 0;
      if(already) set.cards[at] = card; else set.cards.push(card);
      loadoutsWrite(all);
      lkBag();
      return toast(already
        ? `${lkP.player} updated to ${L[0]} in ${all.active}.`
        : `${lkP.player} added to ${all.active}.`);
    }

    const open = e.target.closest('[data-open]');
    if(open){
      const [sp, se, ...rest] = open.dataset.open.split('|');
      const name = rest.join('|');
      $b('#lk-q').value = name;
      await lkSearch();
      await lkOpen(sp, +se, name);
      // The loadout sits below the detail, so opening a card from down there
      // would otherwise look like nothing happened.
      const d = $b('#lk-detail');
      if(d) d.scrollIntoView({ behavior:'smooth', block:'start' });
      return;
    }

    const lo = e.target.closest('[data-loadout]');
    if(lo){
      const all = loadoutsRead();
      all.active = lo.dataset.loadout;
      lkDay = ''; lkMonth = ''; lkNaming = '';
      loadoutsWrite(all);
      return lkBag();
    }

    const cl = e.target.closest('[data-claims]');
    if(cl){
      const all = loadoutsRead();
      loadoutCur(all).claims = +cl.dataset.claims;
      loadoutsWrite(all);
      return lkBag();
    }

    const cd = e.target.closest('[data-calday]');
    if(cd){ lkDay = lkDay === cd.dataset.calday ? '' : cd.dataset.calday; return lkBag(); }

    const ga = e.target.closest('[data-gall]');
    if(ga) return gfGroup(ga.dataset.gall);

    const gy = e.target.closest('[data-gyear]');
    if(gy) return gfShow(gy.dataset.gid2, gy.dataset.gyear);

    const gs = e.target.closest('[data-gs]');
    if(gs){
      const k = gs.dataset.gs;
      if(gfSort === k) gfDir = gfDir === 'desc' ? 'asc' : 'desc';
      else { gfSort = k; gfDir = (k === 'day' || k === 'name') ? 'asc' : 'desc'; }
      return gfPaint();
    }

    const gbs = e.target.closest('[data-gbs]');
    if(gbs){ gfBoardSort = gbs.dataset.gbs; return gfDrawBoard(); }

    const gid = e.target.closest('[data-gid]');
    if(gid) return gfShow(gid.dataset.gid, gfSeason);

    if(e.target.closest('#lk-optgo')){
      const what = ($b('#lk-preset') || {}).value || '';
      if(!what) return toast('Pick what to build from the list first.');

      const all0 = loadoutsRead();
      lkOptAnchor = (($b('#lk-optanchor') || {}).value || '').trim();
      lkOptClaims = loadoutCur(all0).claims;

      // The hand-picked set is not a search, so it short-circuits everything.
      if(what === 'starter'){
        const all = loadoutsRead();
        let name = 'CBB starter', n = 2;
        while(all.sets[name]) name = `CBB starter ${n++}`;
        all.sets[name] = { claims: 3, cards: starterCards() };
        all.active = name;
        lkDay = ''; lkMonth = ''; lkNaming = ''; lkCal = true;
        lkOptNote = 'Five hand-picked CBB cards, nothing lost to overlaps at two a sport plus one.';
        loadoutsWrite(all);
        lkBag();
        return toast(`${name} built.`);
      }

      // Either the seasons picked at the top, or every past season of one sport.
      let pairs = [], label = '';
      if(what === 'scope'){
        if(!st.pairs.length) return toast('Pick at least one season at the top first.');
        pairs = st.pairs.map(x => x.split('|'));
        label = [...new Set(pairs.map(([sp, se]) => sportSeason(sp, se)))].join(' + ');
      } else {
        const sp = what.slice(6);
        pairs = available.filter(r => r.sport === sp && r.season !== CB_CURRENT[sp])
                         .map(r => [sp, r.season]);
        if(!pairs.length) return toast('No finished seasons collected for that sport yet.');
        label = `${CB_SPORT_LABEL[sp] || sp}, past seasons`;
      }

      lkOptNote = 'Reading the biggest earners…';
      lkBag();

      let pool;
      try {
        const seasons = pairs.map(([sp, se]) => `${sp}:${se}`).join(',');
        const d = await (await fetch(`/api/rax?gamelog=top&sport=${pairs[0][0]}&season=${pairs[0][1]}`
          + `&seasons=${encodeURIComponent(seasons)}&limit=120`)).json();
        if(d.error) throw new Error(d.error);
        pool = (d.players || []).map(p => ({
          key: `${p.sport}|${p.season}|${p.player}`,
          playerId: p.playerId, name: p.player, sport: p.sport, season: p.season,
          rax: p.rax, games: p.games
        }));
      } catch(err){
        lkOptNote = 'Could not read the player data for that scope.';
        return lkBag();
      }
      if(!pool.length){
        lkOptNote = 'No collected games in those seasons yet.';
        return lkBag();
      }

      let anchorKey = null;
      if(lkOptAnchor){
        const want = lkOptAnchor.toLowerCase();
        const hit = pool.find(c => c.name.toLowerCase().includes(want));
        if(hit) anchorKey = hit.key;
        else {
          lkOptNote = `"${lkOptAnchor}" is not among the top earners in that scope, `
            + 'so the build ignored it. Clear the box or pick a bigger scorer.';
        }
      }

      const cap = wasteCap(all0);
      const r = optimiseLoadout(pool, lkOptClaims, {
        maxWaste: cap, maxCards: lkOptMax, anchor: anchorKey });
      if(!r.chosen.length){
        lkOptNote = cap === 0
          ? 'Nothing fits with no overlaps allowed. Raise the percentage and build again.'
          : 'Nothing could be added inside that overlap ceiling.';
        return lkBag();
      }

      const all = loadoutsRead();
      let name = `Best of ${label}`.slice(0, 40), n = 2;
      while(all.sets[name]) name = `${`Best of ${label}`.slice(0, 36)} ${n++}`;
      all.sets[name] = { claims: lkOptClaims, cards: r.chosen.map(c => ({
        playerId: c.playerId, name: c.name, sport: c.sport, season: c.season,
        level: CB_LEVELS[0][0], mult: CB_LEVELS[0][1],
        rax: c.games.reduce((t, g) => t + g[1], 0), games: c.games })) };
      all.active = name;
      lkDay = ''; lkMonth = ''; lkNaming = ''; lkCal = true;
      lkOptNote = `${r.chosen.length} cards · ${r.claimed.toLocaleString()} base rax claimable at `
        + `${lkOptClaims === 2 ? 'two a sport' : 'two a sport plus one'} · `
        + (r.missed ? `${r.missed.toLocaleString()} lost to overlaps (${(100 * r.waste).toFixed(1)}%)`
                    : 'nothing lost to overlaps')
        + (anchorKey ? ` · built around ${pool.find(c => c.key === anchorKey).name}` : '');
      loadoutsWrite(all);
      lkBag();
      return toast(`${name} built.`);
    }

    if(e.target.closest('#lk-cal')){ lkCal = !lkCal; return lkBag(); }
    if(e.target.closest('#lk-new')){ lkNaming = 'new'; lkBag(); const f = $b('#lk-name'); if(f) f.focus(); return; }
    if(e.target.closest('#lk-rename')){ lkNaming = 'rename'; lkBag(); const f = $b('#lk-name'); if(f) f.focus(); return; }
    if(e.target.closest('#lk-namecancel')){ lkNaming = ''; return lkBag(); }

    if(e.target.closest('#lk-namesave')){
      const raw = ($b('#lk-name').value || '').trim().slice(0, 40);
      if(!raw) return toast('Give the loadout a name.');
      const all = loadoutsRead();
      if(all.sets[raw] && !(lkNaming === 'rename' && raw === all.active)){
        return toast('There is already a loadout by that name.');
      }
      if(lkNaming === 'rename'){
        const keep = {};
        for(const k of Object.keys(all.sets)) keep[k === all.active ? raw : k] = all.sets[k];
        all.sets = keep;
      } else {
        all.sets[raw] = { claims: loadoutCur(all).claims, cards: [] };
      }
      all.active = raw;
      lkNaming = ''; lkDay = ''; lkMonth = '';
      loadoutsWrite(all);
      return lkBag();
    }

    if(e.target.closest('#lk-delete')){
      const all = loadoutsRead();
      const names = Object.keys(all.sets);
      if(names.length < 2) return toast('This is the only loadout - clear it instead.');
      delete all.sets[all.active];
      all.active = Object.keys(all.sets)[0];
      lkDay = ''; lkMonth = ''; lkNaming = '';
      loadoutsWrite(all);
      return lkBag();
    }

    const rm = e.target.closest('[data-bagrm]');
    if(rm){
      const all = loadoutsRead();
      loadoutCur(all).cards.splice(+rm.dataset.bagrm, 1);
      lkDay = '';
      loadoutsWrite(all);
      return lkBag();
    }

    if(e.target.closest('#lk-clearbag')){
      const all = loadoutsRead();
      loadoutCur(all).cards = [];
      lkDay = '';
      loadoutsWrite(all);
      return lkBag();
    }

    const sall = e.target.closest('[data-sall]');
    if(sall){
      const sp = sall.dataset.sall, keys = available.filter(r => r.sport === sp).map(r => `${sp}|${r.season}`), all = keys.every(k => st.pairs.includes(k));
      st.pairs = all ? st.pairs.filter(k => !keys.includes(k)) : st.pairs.concat(keys.filter(k => !st.pairs.includes(k)));
      st.team = ''; st.conference = ''; st.position = ''; st.offset = 0;
      st.extra = st.extra.filter(k => allStats().some(c => c[0] === k));
      drawSeasons(); drawCols(); applyFilterVisibility();
      await loadTeams();
      return queue();
    }
    const rb = e.target.closest('#cb-rar');
    if(rb && OT){ drawRar(); pops('#cb-rar'); return; }
    if(rb){ const bar = $b('#cb-rarbar'); bar.classList.toggle('hide'); rb.setAttribute('aria-expanded', String(!bar.classList.contains('hide'))); drawRar(); return; }
    const rk = e.target.closest('[data-rar]'), rc = e.target.closest('[data-rarclear]');
    if(rk || rc){ if(rc) RAR.clear(); else { const n = rk.dataset.rar; RAR.has(n) ? RAR.delete(n) : RAR.add(n); }
      try { localStorage.setItem(RAR_KEY, JSON.stringify([...RAR])); } catch (x) {}
      drawRar(); if(OT){ otScope(); if(ROWS.length) paintRows(0); return; } return load(); }
    const pair = e.target.closest('[data-pair]');
    if(pair){
      const key = pair.dataset.pair;
      st.pairs = st.pairs.includes(key) ? st.pairs.filter(x => x !== key) : st.pairs.concat([key]);
      st.team = ''; st.conference = ''; st.position = ''; st.offset = 0;
      st.extra = st.extra.filter(k => allStats().some(c => c[0] === k));
      drawSeasons(); drawCols(); applyFilterVisibility();
      await loadTeams();
      return queue();
    }

    const hc = e.target.closest('[data-hcol]'), hr = e.target.closest('[data-hcolreset]');
    if(hc || hr){
      const v = st.mode === 'games' ? 'games' : 'players', set = new Set(hideCols[v] || []);
      if(hr) set.clear(); else { const k = hc.dataset.hcol; if(k === 'player') return; set.has(k) ? set.delete(k) : set.add(k); }
      hideCols[v] = [...set]; try { localStorage.setItem(CB_HIDE_KEY, JSON.stringify(hideCols)); } catch (x) {}
      if(!cols().some(c => c[0] === st.sort)){ st.sort = 'rax'; st.dir = 'desc'; }
      drawCols();
      if(OT && !dirty && ROWS.length) return paintRows(0);   // the rows are here already: only what's shown changes
      return queue();
    }
    const col = e.target.closest('[data-col]');
    if(col){
      const k = col.dataset.col;
      st.extra = st.extra.includes(k) ? st.extra.filter(x => x !== k) : st.extra.concat([k]);
      if(!cols().some(c => c[0] === st.sort)){ st.sort = 'rax'; st.dir = 'desc'; }
      drawCols();
      return queue();
    }

    if(OT && e.target.closest('#cb-cols')) return pops('#cb-cols');
    if(OT){
      if(e.target.closest('#ot-se')) return pops('#ot-se'); if(e.target.closest('#ot-fl')) return pops('#ot-fl');
      if(e.target.closest('[data-sdone]')){ pops(); $b('#ot-se').focus({ preventScroll: true }); return; }
      if(e.target.closest('[data-snone]')){ st.pairs = []; drawSeasons(); drawCols(); return; }
      if(e.target.closest('[data-spick]')) return pops('#ot-se'); if(e.target.closest('[data-sretry]')) return otLoad(); if(e.target.closest('[data-sall0]')) return cbbPanel(); if(e.target.closest('[data-sclear]')) return $b('#cb-clear').click();
      if(e.target.closest('#ot-more')) return otLoad(true);
      const ag = e.target.closest('[data-allg]'); if(ag){ st.q = ag.dataset.allg; $b('#cb-q').value = st.q; MEM.games = { sort: 'day', dir: 'desc' }; if(st.mode === 'games'){ st.sort = 'day'; st.dir = 'desc'; toY(0); return otLoad(); } return otMode('games'); }
      if(e.target.closest('[data-xretry]')){ const x = e.target.closest('.ot-xr'), t = x ? x.previousElementSibling : $b('.ot-x[aria-expanded="true"]').closest('tr'); if(x) x.remove(); return otOpen(t); }
      if(e.target.closest('.ot-xr')) return;
    }
    if(e.target.closest('#cb-cols')){ $b('#cb-colbar').classList.toggle('hide'); return; }

    if(e.target.closest('#cb-exact')){
      st.exact = !st.exact;
      const b = e.target.closest('#cb-exact');
      b.setAttribute('aria-pressed', st.exact ? 'true' : 'false');
      $b('#cb-from').placeholder = st.exact ? 'From YYYY-MM-DD' : 'From MM-DD';
      $b('#cb-to').placeholder   = st.exact ? 'To YYYY-MM-DD'   : 'To MM-DD';
      st.from = ''; st.to = ''; $b('#cb-from').value = ''; $b('#cb-to').value = '';
      st.offset = 0;
      return queue();
    }

    const pc = e.target.closest('[data-pc]');
    if(pc){
      const k = pc.dataset.pc;
      if(pkSort === k) pkDir = pkDir === 'desc' ? 'asc' : 'desc';
      else { pkSort = k; pkDir = k === 'player' ? 'asc' : 'desc'; }
      pkPage = 0;
      return pkPaint();
    }
    const tgs = e.target.closest('[data-tgs]');
    if(tgs){ tgSport = tgs.dataset.tgs; tgDrawSports(); return tgPaint(); }
    const tgc = e.target.closest('[data-tgc]');
    if(tgc){
      const k = tgc.dataset.tgc;
      if(tgSort === k) tgDir = tgDir === 'desc' ? 'asc' : 'desc';
      else { tgSort = k; tgDir = ['label', 'sport'].includes(k) ? 'asc' : 'desc'; }
      return tgPaint();
    }
    if(e.target.closest('#tg-refresh')){ tgRows = null; return tgInit(); }

    const pks = e.target.closest('[data-pks]');
    if(pks){
      const k = pks.dataset.pks;
      pkPicks = pkPicks.includes(k) ? pkPicks.filter(x => x !== k) : pkPicks.concat([k]);
      pkRows = null; pkOpen = null; pkPage = 0;
      $b('#pk-detail').innerHTML = '';
      pkDrawSeasons();
      return pkPicks.length ? pkLoad() : pkInit();
    }
    const pkp = e.target.closest('[data-pkp]');
    if(pkp){
      pkPage += pkp.dataset.pkp === 'next' ? 1 : -1;
      pkPaint();
      $b('#pk-head').scrollIntoView({ block: 'nearest' });
      return;
    }
    if(e.target.closest('#pk-refresh')){ pkSeasons = null; pkRows = null; return pkInit(); }
    if(e.target.closest('#pk-top')){
      pkShowTop = !pkShowTop;
      e.target.closest('#pk-top').setAttribute('aria-pressed', pkShowTop ? 'true' : 'false');
      if(pkOpen){ const id = pkOpen, k = pkOpenKey; pkOpen = null; pkOpenPlayer(id, k); }
      return pkPaint();
    }
    if(e.target.closest('#pk-truth')){
      pkTrue = !pkTrue;
      e.target.closest('#pk-truth').setAttribute('aria-pressed', pkTrue ? 'true' : 'false');
      return pkPaint();
    }
    const pr = e.target.closest('#pk-rar [data-pr]');
    if(pr){
      pkRar = pr.dataset.pr;
      if(pkOpen){ const id = pkOpen, k = pkOpenKey; pkOpen = null; pkOpenPlayer(id, k); }
      return;
    }
    if(e.target.closest('#pk-close')){
      $b('#pk-detail').innerHTML = ''; pkOpen = null; return;
    }
    const prow = e.target.closest('#pk-body tr[data-pid]');
    if(prow) return pkOpenPlayer(Number(prow.dataset.pid), prow.dataset.pkk);

    /* OTD breakdown (Dennis, 2026-11-12): its own page shown in place, below the tabs. */
    const ob = e.target.closest('[data-otdb]');
    if(ob){
      box.classList.add('otdb-on');
      box.querySelectorAll('[data-cm]').forEach(x => x.setAttribute('aria-pressed', 'false')); ob.setAttribute('aria-pressed', 'true');
      let f = box.querySelector('#cb-otdb');
      if(!f){ f = document.createElement('div'); f.id = 'cb-otdb';
        f.innerHTML = '<iframe src="/otd-breakdown" title="OTD breakdown" style="width:100%;border:0;min-height:900px;display:block;background:transparent"></iframe>';
        box.querySelector('.panel-bd').appendChild(f); }
      return;
    }
    const m = e.target.closest('[data-cm]');
    if(m && box.classList.contains('otdb-on')){ box.classList.remove('otdb-on'); box.querySelectorAll('[data-otdb]').forEach(x => x.setAttribute('aria-pressed', 'false'));
      if(st.mode === m.dataset.cm){ m.setAttribute('aria-pressed', 'true'); return; } }
    // Pack data has its own page now (2026-11-09).
    if(m && m.dataset.cm === 'pack'){ location.href = '/packs'; return; }   // its own page, open to everyone (2026-11-09)
    if(m && OT) return st.mode === m.dataset.cm ? toY(0) : otMode(m.dataset.cm);
    if(m){
      if(st.mode === m.dataset.cm) return;
      st.mode = m.dataset.cm;
      st.sort = 'rax'; st.dir = 'desc'; st.offset = 0;
      box.querySelectorAll('[data-cm]').forEach(x =>
        x.setAttribute('aria-pressed', x.dataset.cm === st.mode ? 'true' : 'false'));
      applyMode();
      return ['pack', 'shift', 'hist'].includes(st.mode) ? undefined : load();
    }

    const th = e.target.closest('[data-sc]');
    if(th){
      const k = th.dataset.sc;
      if(st.sort === k) st.dir = st.dir === 'desc' ? 'asc' : 'desc';
      else { st.sort = k; st.dir = ['player','team','day','opponent'].includes(k) ? 'asc' : 'desc'; }
      st.offset = 0;
      return load();
    }

    // The name is a link now; clicking it should leave rather than drill in.
    if(e.target.closest('a')) return;
    const tr = e.target.closest('tr.clickable');
    if(tr && OT) return otOpen(tr);
    if(tr && tr.dataset.pn){
      st.mode = 'games'; st.q = tr.dataset.pn; st.sort = 'day'; st.dir = 'desc'; st.offset = 0;
      $b('#cb-q').value = tr.dataset.pn;
      box.querySelectorAll('[data-cm]').forEach(x =>
        x.setAttribute('aria-pressed', x.dataset.cm === 'games' ? 'true' : 'false'));
      return load();
    }

    if(e.target.closest('#cb-played')){
      st.playedOnly = st.playedOnly ? '' : '1';
      e.target.closest('#cb-played').setAttribute('aria-pressed', st.playedOnly ? 'true' : 'false');
      st.offset = 0;
      return queue();
    }

    if(e.target.closest('#cb-clear')){
      Object.assign(st, { q:'', team:'', conference:'', seasonType:'', homeAway:'', result:'',
                          from:'', to:'', minGames:'', playedOnly:'', offset:0, position:'',
                          minOwners:'', maxOwners:'', minRax:'', maxRax:'' });
      for(const id of ['#cb-q','#cb-from','#cb-to','#cb-mg','#cb-mino','#cb-maxo','#cb-minr','#cb-maxr'])
        $b(id).value = '';
      $b('#cb-team').value = ''; $b('#cb-conf').value = ''; $b('#cb-type').value = '';
      $b('#cb-ha').value = ''; $b('#cb-res').value = ''; $b('#cb-pos').value = '';
      $b('#cb-played').setAttribute('aria-pressed', 'false');
      return load();
    }

    if(e.target.closest('#cb-refresh')){ if(OT) pops(); return load(); }
    if(e.target.closest('#cb-prev')){ st.offset = Math.max(0, st.offset - st.limit); return load(); }
    if(e.target.closest('#cb-next')){ st.offset = st.offset + st.limit; return load(); }
    if(e.target.closest('#cb-dl')){ window.open(qs({ format:'csv' }), '_blank'); }
  });
}


