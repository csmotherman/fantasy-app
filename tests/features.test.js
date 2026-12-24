import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import config from "../config.js";
import { build,REG } from "../src/engine.js";
import { buildRecords } from "../src/records.js";
import { setEngine,clearTables } from "../src/ui.js";
import { pages } from "../src/pages.js";
import { dynastyWindows,goatRanking,GOAT_PRESETS,playoffScenarioGames,projectPlayoffGoat,medianStandings,swappedStandings,unluckiness,recordChases } from "../src/features.js";
const E=build(JSON.parse(readFileSync(new URL("../data/league.json",import.meta.url))),config), R=buildRecords(E);
setEngine(E);
test("dynasty windows contain only consecutive completed years with manager participation",()=>{
 for(const n of [3,5]){
  const rows=dynastyWindows(E,n); assert.ok(rows.length);
  for(const x of rows){assert.equal(x.end-x.start+1,n);assert.equal(x.seasons,n);assert.ok(x.score>=0&&x.score<=100);for(let y=x.start;y<=x.end;y++){assert.ok(E.podium.has(y));assert.ok(E.teamOf.has(y+":"+x.m));}}
 }
});
test("GOAT presets produce finite bounded ranks and correct weighted score",()=>{
 for(const weights of Object.values(GOAT_PRESETS)){
  const rows=goatRanking(E,weights);assert.ok(rows.length>1);
  for(let i=0;i<rows.length;i++){const r=rows[i];assert.ok(r.n>=26);assert.ok(r.score>=0&&r.score<=100);assert.equal(r.parts.length,5);assert.ok(Math.abs(r.score-r.parts.reduce((s,v,j)=>s+v*weights[j],0)/100)<1e-10);if(i)assert.ok(rows[i-1].score>=r.score);}
 }
});
test("median adds exactly one result per scoring week and preserves official H2H record",()=>{
 for(const y of E.seasons.filter(s=>!s.championOnly).map(s=>s.year)){const rows=medianStandings(E,y);assert.ok(rows.length);for(const r of rows){
 const games=E.reg.filter(x=>x.s===y&&x.m===r.m);assert.equal(r.med.n,games.filter(x=>x.once).length);assert.equal(r.actual.n,games.length);assert.equal(r.combined.n,r.actual.n+r.med.n);assert.equal(r.med.w,games.filter(x=>x.once&&x.x>x.med).length);assert.equal(r.med.t,games.filter(x=>x.once&&x.x===x.med).length);
 }}
});
test("swapped schedules conserve played fixtures and wins/losses, leave original data unchanged",()=>{
 for(const y of E.seasons.filter(s=>!s.championOnly).map(s=>s.year)){const ts=E.teams.filter(t=>t.s===y), before=JSON.stringify(E.L);const rows=swappedStandings(E,y,ts[0].m,ts[1].m);assert.ok(rows);assert.equal(rows.reduce((s,r)=>s+r.sim.n,0),E.games.filter(g=>g.s===y&&g.type===REG).length*2);assert.equal(rows.reduce((s,r)=>s+r.sim.w,0),rows.reduce((s,r)=>s+r.sim.l,0));assert.equal(JSON.stringify(E.L),before);assert.equal(swappedStandings(E,y,ts[0].m,ts[0].m),null);}
});
test("unluckiness matches engine and counts only actual losses",()=>{
 for(const c of unluckiness(E)){assert.equal(c.deficit,-E.career(c.m).luck);assert.ok(c.medianLoss<=c.l&&c.topLoss<=c.l);assert.ok(Math.abs(c.per13-c.deficit/c.n*13)<1e-10);}
 assert.ok(recordChases(E,R).every(r=>E.activeIds.has(r.m)));
});
test("signature pages, archive navigation and filtered views render without errors",()=>{
 const P=pages(E,R), m=E.managers.find(m=>m.active).slug, other=E.managers.find(x=>x.active&&x.slug!==m).slug;
 const routes=["home","explore","personal","goat","goat?preset=rings","goat?preset=custom&w0=100&w1=0&w2=0&w3=0&w4=0","goat?preset=custom&w0=0&w1=0&w2=0&w3=0&w4=0","dynasty?n=5","dynasty?n=5&m=unknown","dynasty?m="+m,"unlucky","unlucky?y=2026","watch","triple","whatif","whatif?mode=random","whatif?mode=swap","records","records/all","records/streak","hall","hall/honors","hall/leaderboard","rivalries","rivalries?type=final","rivalries/"+m+"/"+other+"?type=final","finder","finder?view=seasons&xmin=110","finder?view=games&r=L&context=top3","finder?view=seasons&honor=title","finder?view=games&oppmin=130&rankmax=3","analytics/luck","analytics/rankings","managers/"+m,"managers/"+m+"/trophies","managers/"+m+"/records","managers/"+m+"/stats"];
 for(const route of routes){clearTables();const [path,query=""]=route.split("?"),[page,a,b]=path.split("/");let html;try{html=P[page](a,b,new URLSearchParams(query));}catch(e){throw new Error(route+": "+e.stack);}assert.ok(html?.includes("h1"),route);assert.ok(!html.includes(">NaN<"),route);}
});
test("GOAT leaderboard is prioritized and weighting chart uses exportable full-scale bars",()=>{
 const P=pages(E,R), html=P.goat(null,null,new URLSearchParams());
 assert.match(html,/class="panel goat-rankings"/);
 assert.ok(html.includes('<strong class="goat-score">'+goatRanking(E)[0].score.toFixed(1)+'</strong>'));
 assert.ok(html.indexOf("All-time GOAT rankings")<html.indexOf("How the debate is weighted"));
 assert.match(html,/class="panel goat-weights"/);
 const weights=html.slice(html.indexOf('class="panel goat-weights"'),html.indexOf('The cases for the contenders'));
 assert.match(weights,/<ol class="bars">/);
 assert.deepEqual([...weights.matchAll(/style="width:([\d.]+)%"/g)].map(x=>Number(x[1])),GOAT_PRESETS.balanced);
 const custom=P.goat(null,null,new URLSearchParams("preset=custom&w0=100&w1=0&w2=0&w3=0&w4=0"));
 assert.match(custom,/class="hot" style="width:100%"/);
 assert.match(custom,/class="hot" style="width:0%"/);
});

// The live season eventually finishes; replay a real historical final as
// pending rather than tying this test suite's existence to the calendar.
function scenarioTestEngine(){
 if(playoffScenarioGames(E))return E;
 const season=[...E.completed].reverse().find(s=>E.games.some(g=>g.s===s.year&&g.round==="Championship")&&E.games.some(g=>g.s===s.year&&g.type==="3P"));
 const y=season.year;
 return build({...E.L,year:y,seasons:E.L.seasons.filter(s=>s.year<=y).map(s=>s.year===y?{...s,status:"in progress"}:s),teams:E.L.teams.filter(t=>t.s<=y).map(t=>t.s===y?{...t,finish:null}:t),games:E.L.games.filter(g=>g.s<=y).map(g=>g.s===y&&E.games.some(k=>k.id===g.id&&(k.round==="Championship"||k.type==="3P"))?{...g,done:false,as:0,bs:0,win:undefined,weeks:undefined}:g)},config);
}
const S=scenarioTestEngine();
test("playoff scenario finds the real title and third-place fixtures, not consolation games",()=>{
 const f=playoffScenarioGames(S);
 assert.ok(f);assert.equal(f.year,S.currentYear);
 assert.equal(f.championship.type,"WB");assert.equal(f.third.type,"3P");
 assert.ok(f.championship.done===false&&f.third.done===false);
 const semis=S.games.filter(g=>g.s===f.year&&g.round==="Semifinal");
 assert.deepEqual(new Set([f.championship.a,f.championship.b]),new Set(semis.map(g=>g[g.win])));
 assert.deepEqual(new Set([f.third.a,f.third.b]),new Set(semis.map(g=>g[g.win==="a"?"b":"a"])));
});
test("all four winner combinations recalculate GOAT exactly as completed-season placement math would",()=>{
 const f=playoffScenarioGames(S),year=f.year,original=JSON.stringify(S.L), baseline=goatRanking(S);
 for(const champ of [f.championship.a,f.championship.b])for(const bronze of [f.third.a,f.third.b]){
  const runner=champ===f.championship.a?f.championship.b:f.championship.a, fourth=bronze===f.third.a?f.third.b:f.third.a;
  const finish=new Map([[champ,1],[runner,2],[bronze,3],[fourth,4]]);
  // Independent comparison engine marks placements known; unfinished games
  // still have no scores and are not added to the played-game ledger.
  const raw={...S.L,seasons:S.L.seasons.map(s=>s.year===year?{...s,status:"complete"}:s),teams:S.L.teams.map(t=>t.s===year?{...t,finish:finish.get(t.m)??t.finish}:t)};
  const completed=build(raw,config);
  for(const weights of [...Object.values(GOAT_PRESETS),[15,40,5,30,10]]){
   const out=projectPlayoffGoat(S,weights,{champion:champ,third:bronze});
   const expected=goatRanking(completed,weights);
   assert.equal(out.winningTitle,champ);assert.equal(out.runnerUp,runner);assert.equal(out.winningThird,bronze);
   assert.deepEqual(out.rows.map(r=>r.m),expected.map(r=>r.m));
   out.rows.forEach((r,i)=>{
    const old=S.career(r.m);
    assert.ok(Math.abs(r.score-expected[i].score)<1e-10);assert.equal(r.peak.start,expected[i].peak.start);
    assert.equal(r.peak.end,expected[i].peak.end);assert.equal(r.n,old.n);
    assert.equal(r.pct,old.pct);assert.equal(r.idx,old.idx);assert.equal(r.apPct,old.apPct);
    assert.equal(r.titles,old.titles+(r.m===champ?1:0));
    assert.equal(r.finals,old.finals+([champ,runner].includes(r.m)?1:0));
    assert.equal(r.thirds,old.thirds+(r.m===bronze?1:0));
    assert.equal(r.legacyDelta, r.m===champ?config.points.title:r.m===runner?config.points.runnerUp:r.m===bronze?config.points.third:0);
   });
  }
  assert.equal(playoffScenarioGames(completed),null);
 }
 assert.equal(JSON.stringify(S.L),original);assert.deepEqual(goatRanking(S),baseline);assert.ok(!S.podium.has(year));
});
test("partial, invalid and stale scenarios never assume a winner or invent a GOAT boost for third place",()=>{
 const f=playoffScenarioGames(S), a=projectPlayoffGoat(S),bronze=f.third.a,champ=f.championship.a;
 const t=projectPlayoffGoat(S,undefined,{third:bronze});
 assert.equal(t.winningTitle,null);assert.equal(t.winningThird,bronze);
 assert.deepEqual(t.rows.map(r=>[r.m,r.score,r.rank]),a.rows.map(r=>[r.m,r.score,r.rank]));
 assert.equal(t.rows.find(r=>r.m===bronze).legacyDelta,config.points.third);
 const c=projectPlayoffGoat(S,undefined,{champion:champ});
 assert.equal(c.winningThird,null);assert.equal(c.winningTitle,champ);
 const invalid=projectPlayoffGoat(S,undefined,{champion:bronze,third:champ});
 assert.equal(invalid.projected,false);
 const stale=pages(S,buildRecords(S)).goat(null,null,new URLSearchParams({scenarioYear:String(f.year-1),champion:champ,third:bronze}));
 assert.ok(stale.includes("All-time GOAT rankings"));assert.ok(!stale.includes("Scenario GOAT rankings"));
});
test("scenario choices link both real games, preserve custom weights and shareable winner state",()=>{
 const f=playoffScenarioGames(S),P=pages(S,buildRecords(S)),champ=f.championship.a,bronze=f.third.b,params=new URLSearchParams({scenarioYear:String(f.year),champion:champ,third:bronze,preset:"custom",w0:"45",w1:"20",w2:"15",w3:"10",w4:"10"});
 const html=P.goat(null,null,params);
 assert.match(html,/Scenario GOAT rankings/);
 assert.match(html,/Projected #1/);
 assert.match(html,/name="champion" value="/);
 assert.match(html,/name="third" value="/);
 assert.match(html,/goat-scenario-summary/);
 assert.match(html,/Rank change/);assert.match(html,/Score change/);assert.match(html,/Legacy pts change/);
 assert.equal((html.match(/class="goat-choice selected"/g)||[]).length,2);
 assert.match(html,/Reset results/);
 assert.ok(!html.includes(">NaN<"));
 assert.ok(P.home().includes("Simulate GOAT impact"));
 assert.ok(P.seasons(String(f.year),"bracket",new URLSearchParams()).includes("Upcoming playoff games"));
});
