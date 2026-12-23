import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import config from "../config.js";
import { build,REG } from "../src/engine.js";
import { buildRecords } from "../src/records.js";
import { setEngine,clearTables } from "../src/ui.js";
import { pages } from "../src/pages.js";
import { dynastyWindows,goatRanking,GOAT_PRESETS,medianStandings,swappedStandings,unluckiness,recordChases } from "../src/features.js";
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
 for(const y of E.seasons.map(s=>s.year)){const rows=medianStandings(E,y);assert.ok(rows.length);for(const r of rows){
 const games=E.reg.filter(x=>x.s===y&&x.m===r.m);assert.equal(r.med.n,games.filter(x=>x.once).length);assert.equal(r.actual.n,games.length);assert.equal(r.combined.n,r.actual.n+r.med.n);assert.equal(r.med.w,games.filter(x=>x.once&&x.x>x.med).length);assert.equal(r.med.t,games.filter(x=>x.once&&x.x===x.med).length);
 }}
});
test("swapped schedules conserve played fixtures and wins/losses, leave original data unchanged",()=>{
 for(const y of E.seasons.map(s=>s.year)){const ts=E.teams.filter(t=>t.s===y), before=JSON.stringify(E.L);const rows=swappedStandings(E,y,ts[0].m,ts[1].m);assert.ok(rows);assert.equal(rows.reduce((s,r)=>s+r.sim.n,0),E.games.filter(g=>g.s===y&&g.type===REG).length*2);assert.equal(rows.reduce((s,r)=>s+r.sim.w,0),rows.reduce((s,r)=>s+r.sim.l,0));assert.equal(JSON.stringify(E.L),before);assert.equal(swappedStandings(E,y,ts[0].m,ts[0].m),null);}
});
test("unluckiness matches engine and counts only actual losses",()=>{
 for(const c of unluckiness(E)){assert.equal(c.deficit,-E.career(c.m).luck);assert.ok(c.medianLoss<=c.l&&c.topLoss<=c.l);assert.ok(Math.abs(c.per13-c.deficit/c.n*13)<1e-10);}
 assert.ok(recordChases(E,R).every(r=>E.activeIds.has(r.m)));
});
test("signature pages, archive navigation and filtered views render without errors",()=>{
 const P=pages(E,R), m=E.managers.find(m=>m.active).slug, other=E.managers.find(x=>x.active&&x.slug!==m).slug;
 const routes=["home","explore","personal","goat","goat?preset=rings","goat?preset=custom&w0=100&w1=0&w2=0&w3=0&w4=0","goat?preset=custom&w0=0&w1=0&w2=0&w3=0&w4=0","dynasty?n=5","dynasty?n=5&m=unknown","dynasty?m="+m,"unlucky","unlucky?y=2026","watch","triple","whatif","whatif?mode=random","whatif?mode=swap","records","records/all","records/streak","hall","hall/history","hall/leaderboard","rivalries","rivalries?type=final","rivalries/"+m+"/"+other+"?type=final","finder","finder?view=seasons&xmin=110","finder?view=games&r=L&context=top3","finder?view=seasons&honor=title","finder?view=games&oppmin=130&rankmax=3","analytics/luck","analytics/rankings","managers/"+m,"managers/"+m+"/trophies","managers/"+m+"/records","managers/"+m+"/stats"];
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
