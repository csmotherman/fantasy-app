import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {build} from "../src/engine.js";
import {activeView,activeMoves} from "../src/active-view.js";
import {buildRecords} from "../src/records.js";
import {buildMoves} from "../src/moves.js";
import {goatRanking,medianStandings,swappedStandings} from "../src/features.js";
import {createSearch} from "../src/search.js";
import {pages} from "../src/pages.js";
import {setEngine,clearTables} from "../src/ui.js";
import config from "../config.js";

const original=build(JSON.parse(fs.readFileSync(new URL("../data/league.json",import.meta.url))),config);
const E=activeView(original), R=buildRecords(E);
const M=buildMoves(JSON.parse(fs.readFileSync(new URL("../data/moves.json",import.meta.url))),E.history);
E.moves=activeMoves(M,E);
const inactive=original.managers.filter(m=>!m.active);
const shown=s=>s&&inactive.some(m=>s.toLowerCase().includes(m.name.toLowerCase())||s.toLowerCase().includes(m.id.toLowerCase()));
const show = h => { clearTables(); const [path,q=""]=h.split("?"),[p,a,b]=path.split("/");return pages(E,R)[p](a,b,new URLSearchParams(q)); };

test("active-only view preserves full historical career statistics and official league calculations",()=>{
  assert.equal(E.managers.length,E.activeIds.size);
  for(const m of E.managers){
    assert.deepEqual(E.career(m.id),original.career(m.id));
    assert.equal(E.rating().ratings.get(m.id),original.rating().ratings.get(m.id));
    assert.deepEqual(E.moves.accuracy.summary(m.id), M.accuracy.summary(m.id));
  }
  assert.equal(E.history.games.length,original.games.length);
  assert.equal(E.history.sides.length,original.sides.length);
  assert.deepEqual(E.validate(),original.validate());
  assert.deepEqual(E.podium,original.podium);
  for(const m of inactive){assert.equal(E.bySlug.has(m.slug),false);assert.equal(E.manager.get(m.id).name,"Former manager");}
  for(const y of original.seasons.map(s=>s.year)){
    const projected=medianStandings(E.history,y), baseline=medianStandings(original,y);
    assert.deepEqual(projected.map(({m,pct,rank})=>({m,pct,rank})),baseline.map(({m,pct,rank})=>({m,pct,rank})));
    if(original.season.get(y).championOnly)continue;
    const [a,b]=E.teams.filter(t=>t.s===y).map(t=>t.m);
    assert.ok(swappedStandings(E.history,y,a,b));
  }
});
test("rankings, record holders, moves and start/sit candidates are active",()=>{
  assert.ok(E.careers.every(c=>E.active(c.m)));
  assert.ok(goatRanking(E).every(c=>E.active(c.m)));
  for(const r of R) assert.ok(r.rows.every(c=>E.active(c.m)&&(!c.m2||E.active(c.m2))),r.id);
  assert.ok(E.awards.every(c=>E.active(c.m)));
  assert.ok(E.moves.managers.every(E.active));
  assert.ok(E.moves.adds.every(c=>E.active(c.m)));
  assert.ok(E.moves.trades.every(t=>t.sides.some(c=>E.active(c.m))));
  assert.ok(E.moves.accuracy.rows.every(c=>E.active(c.m)));
});
test("every visible section, historical season, active profile and relevant match renders without former names or IDs",()=>{
  setEngine(E);
  const routes=["home","managers","managers?show=former","hall","hall/timeline","hall/leaderboard","hall/seasons","hall/honors","records","records/all","records/milestones","goat","rivalries","compare","personal","dynasty","unlucky","watch","triple","finder","finder?view=seasons","finder?view=totals","analytics","analytics/rankings","analytics/luck","analytics/scoring","analytics/playoffs","analytics/close","lineups","moves","moves/pickups","moves/managers","seasons","guide","coverage"];
  for(const y of E.seasons.map(s=>s.year)){
    for(const p of ["","standings","teams","bracket","weeks","analytics","draft","moves","start-sit"])routes.push("seasons/"+y+(p?"/"+p:""));
    for(const mode of ["median","random","swap"])routes.push("whatif?y="+y+"&mode="+mode);
  }
  for(const m of E.managers)for(const p of ["","stats","analytics","seasons","rivalries","trophies","records","draft","moves","start-sit","games","playoffs"])routes.push("managers/"+m.slug+(p?"/"+p:""));
  for(const g of E.games.filter(E.involvesActive))routes.push("matchups/"+g.id);
  for(const t of E.teams)routes.push("teams/"+t.s+"/"+E.manager.get(t.m).slug);
  for(const r of R.filter(r=>r.available))routes.push("records/"+r.id);
  for(const t of E.moves.trades)routes.push("moves/trade/"+t.id);
  for(const h of routes){const html=show(h);assert.ok(html,h);assert.doesNotMatch(html,/NaN|undefined|\[object Object\]/,h);assert.ok(!shown(html),h+" contains former identity");}
  for(const m of inactive){assert.equal(show("managers/"+m.slug),null);assert.equal(show("teams/"+m.years[0]+"/"+m.slug),null);}
  for(const g of E.games.filter(g=>!E.involvesActive(g)))assert.equal(show("matchups/"+g.id),null);
});
test("search never exposes former manager profiles, teams, or named matchup entries",()=>{
  const search=createSearch(E,R);
  for(const q of [...inactive.map(m=>m.name), "championship", "trades", "manager", "team", "2020", "lineup"]){
    assert.ok(search(q).items.every(x=>!shown(JSON.stringify(x))),q);
  }
});
