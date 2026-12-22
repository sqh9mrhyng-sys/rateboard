// Realistic-size log: same rows and players per season as the live site's public season counts.
/* Test data for otd-browser.py (2026-12-22): a made-up game log the size of the real one (rows and players per season as on
   /api/rax?gamelog=seasons), pack averages, the search list and two test accounts' passes.
   node server/tests/otd-seed.mjs DATA_DIR   (an empty folder; never the live one) */
import fs from 'node:fs'; import Database from 'better-sqlite3';
const dir=process.argv[2]; if(!dir||fs.existsSync(dir+'/rateboard.db')){console.error('Give an empty folder');process.exit(1);} fs.mkdirSync(dir,{recursive:true}); const d=new Database(dir+'/rateboard.db'); d.pragma('journal_mode=WAL');d.pragma('synchronous=OFF');
const src=fs.readFileSync(new URL('../../functions/api/rax.js', import.meta.url),'utf8'); d.exec(/const GAMELOG_DDL = `([\s\S]*?)`/.exec(src)[1]); d.exec('CREATE INDEX IF NOT EXISTS gamelog_scope ON gamelog (sport, season, playerId)');
d.exec('CREATE TABLE IF NOT EXISTS users (key TEXT PRIMARY KEY, name TEXT, hash TEXT, created INTEGER, banned INTEGER DEFAULT 0, rsName TEXT)');
d.exec('CREATE TABLE IF NOT EXISTS pack_snap (sport TEXT, season INTEGER, body TEXT, at INTEGER, building INTEGER, PRIMARY KEY (sport, season))');
let a=7; const R=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
const S=[["golf",2026,4946,461],["golf",2025,5319,420],["golf",2024,5453,430],["golf",2023,6366,431],["golf",2022,5341,357],["golf",2021,5638,338],["golf",2020,4159,309],["golf",2019,5104,352],["golf",2018,5303,359],["golf",2017,5322,345],["golf",2016,5133,328],["golf",2015,5186,354],["golf",2014,4905,340],["mlb",2026,90127,1934],["mlb",2025,86724,1437],["mlb",2024,85805,1415],["mlb",2023,85174,1419],["mlb",2022,72080,1441],["nba",2027,17675,857],["nba",2026,48141,583],["nba",2025,48620,570],["nba",2024,47829,566],["nba",2023,45835,539],["ncaaf",2026,54861,8306],["ncaaf",2025,74203,7626],["ncaaf",2024,73845,7644],["ncaaf",2023,71363,7134],["ncaam",2027,45442,8125],["ncaam",2026,76885,5286],["ncaam",2025,76446,5212],["ncaam",2024,51108,4358],["nfl",2026,16990,1600],["nfl",2025,21052,1587],["nfl",2024,20467,1586],["nfl",2023,20369,1533],["nhl",2026,23516,910],["nhl",2025,56823,1031],["nhl",2024,56324,1015],["nhl",2023,53931,1017],["wnba",2026,9913,238],["wnba",2025,7606,180],["wnba",2024,6415,154]].map(([sport,season,rows,players])=>({sport,season,rows,players})), W={nfl:[245,155,18],ncaaf:[240,140,14],nba:[295,240,90],ncaam:[305,155,36],nhl:[280,260,95],mlb:[85,215,150],wnba:[135,150,46],golf:[5,320,24]};   // start day of year, length, games
const PEAK={nfl:480,ncaaf:470,nba:470,ncaam:500,nhl:450,mlb:520,wnba:560,golf:520};
const F='Al Ben Cy Dan Eli Finn Gus Hal Ian Jay Kit Lou Max Ned Oz Pat Quin Ray Sam Ty'.split(' '),L='Abbott Barnes Castro Dixon Ellis Foster Grant Hayes Irwin Jensen Keller Lowe Mason Nash Ortiz Price Quist Reyes Stone Tate Underhill Vance Walsh York Zimmer'.split(' ');
const ins=d.prepare("INSERT OR REPLACE INTO gamelog (sport,season,playerId,gameId,player,team,day,seasonType,rax,rating,played,stats) VALUES (?,?,?,?,?,?,?,?,?,?,1,?)"),ps=d.prepare('INSERT OR REPLACE INTO pack_snap VALUES (?,?,?,?,NULL)');
const pad='{"box":"'+'x'.repeat(180)+'"}'; let gid=1;
for(const s of S){ if(!W[s.sport])continue; const [st,len,gp]=W[s.sport], per=s.rows/s.players; d.transaction(()=>{ const snap=[];
  for(let i=0;i<s.players;i++){ const id=(i*37)%9973+1, nm=F[id%20]+' '+L[(id*7)%25]+(id>500?' '+String.fromCharCode(65+id%26)+'.':''), star=Math.pow(R(),0.5+i/60)*1; const q=i<150?1-(i/150)*0.55:0.45*Math.pow(1-(i-150)/s.players,3);
    const g=Math.max(1,Math.min(gp,Math.round(i<150?gp*(0.75+0.25*R()):per*(0.4+R())))), sum=PEAK[s.sport]*(0.8+0.35*R())*q, days=new Set(); while(days.size<g)days.add(Math.floor(R()*len));
    for(const o of days){ const t=new Date(Date.UTC(s.season-(s.sport==='nba'||s.sport==='ncaam'?1:0),0,1+st+o)).toISOString().slice(0,10); const rax=Math.round(sum/gp*(-Math.log(1-R()*0.98))*0.95); ins.run(s.sport,s.season,id,gid++,nm,'T'+id%30,t,'regularseason',rax,4,pad); }
    if(i<600) snap.push({playerId:id,player:nm,plays:i<400?300:5,avgRating:3.2+R()}); }
  if(!(s.sport==='ncaaf'&&s.season===2023)) ps.run(s.sport,s.season,JSON.stringify(snap),Date.now()); })(); }
console.log(d.prepare('SELECT sport,COUNT(*) n,COUNT(DISTINCT season) s FROM gamelog GROUP BY sport').all());
// Then: start the server, sign both accounts in, search once as a member, and run otd-accounts.mjs.
