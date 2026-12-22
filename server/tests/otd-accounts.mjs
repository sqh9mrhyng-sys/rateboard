/* Second half of otd-seed.mjs: the search list, and passes for two test accounts (dennis, tess), once the server has made its
   tables. node server/tests/otd-accounts.mjs DATA_DIR */
import Database from 'better-sqlite3'; const d = new Database(process.argv[2] + '/rateboard.db');
d.exec("INSERT OR REPLACE INTO swap_index (sport,season,playerId,player,lname,team,rax,games) SELECT sport,season,playerId,MAX(player),LOWER(MAX(player)),MAX(team),SUM(rax),COUNT(*) FROM gamelog GROUP BY sport,season,playerId");
d.exec("INSERT OR REPLACE INTO users (key,name,hash,created) VALUES ('dennis','dennis','s:dennis',1),('tess','tess','s:tess',1)");
const top=d.prepare("SELECT sport,season,playerId id,player name FROM swap_index WHERE season>=2024 AND season<2026 ORDER BY rax DESC LIMIT 12").all();
const P=top.map((x,i)=>({key:`${x.sport}:${x.season}:${x.id}`,kind:'player',sport:x.sport,season:x.season,id:x.id,rating:[3380,400,185][i%3],mult:[150,25,10][i%3],earned:0,name:x.name}));
for(const k of ['dennis','tess']) d.prepare("INSERT INTO swap_users (key,passes) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET passes=excluded.passes").run(k,JSON.stringify(P));
console.log('ok',d.prepare('select count(*) n from swap_index').get());
