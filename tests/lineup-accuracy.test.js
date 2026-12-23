import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {auditLineup,buildLineupAccuracy,summarizeAccuracy} from "../src/lineup-accuracy.js";
import {build} from "../src/engine.js";
import {buildRecords} from "../src/records.js";
import {buildMoves} from "../src/moves.js";
import {pages} from "../src/pages.js";
import {setEngine,clearTables} from "../src/ui.js";
import config from "../config.js";
const player=(p,pos,slot,x)=>({p,pos,slot,x});
test("compare only legal alternatives; QB, FLEX, repeated positions and IR",()=>{
  const r=[player(1,"QB",0,30),player(2,"RB",2,7),player(3,"RB",2,12),player(4,"WR",4,15),player(5,"TE",23,8),player(6,"QB",20,35),player(7,"RB",20,20),player(8,"WR",20,22),player(9,"RB",21,100)];
  const a=auditLineup(r,{0:1,2:2,4:1,23:1,20:3,21:1},72);
  assert.equal(a.optimal,104); assert.equal(a.left,32); assert.equal(a.correct,2); assert.equal(a.rate,0.4); assert.deepEqual(a.start.sort(),[6,7,8]);assert.deepEqual(a.sit.sort(),[1,2,5]);
});
test("ties, including flex rearrangement, retain real starters",()=>{
  const a=auditLineup([player(1,"RB",2,10),player(2,"RB",23,12),player(3,"RB",20,10),player(4,"WR",20,10)],{2:1,23:1},22);
  assert.equal(a.rate,1);assert.equal(a.left,0);assert.equal(a.perfect,true);assert.deepEqual(a.sit,[]);
});
test("two FLEX spots, no kicker, and historical positional change",()=>{
  const a=auditLineup([player(1,"TE",0,20),player(2,"TE",6,12),player(3,"RB",23,8),player(4,"WR",23,7),player(5,"TE",20,15),player(6,"WR",20,17)],{0:1,6:1,23:2},47);
  assert.equal(a.optimal,64);assert.equal(a.correct,2);assert.deepEqual(a.start.sort(),[5,6]);
});
test("required slot can score negative; negative bench is not better",()=>{
  const a=auditLineup([player(1,"D/ST",16,-4),player(2,"D/ST",20,-5)],{16:1},-4);
  assert.equal(a.rate,1);assert.equal(a.left,0);
});
test("empty actual lineup counts fillable slots as missed, not phantom correct starts",()=>{
  const a=auditLineup([player(1,"RB",20,20),player(2,"RB",20,10)],{2:2,0:1},0);
  assert.equal(a.starts,0);assert.equal(a.opportunities,2);assert.equal(a.rate,0);assert.equal(a.left,30);assert.equal(a.empty,3);
});
test("missing or mismatched scores and unsupported configurations are not audited",()=>{
  assert.equal(auditLineup([player(1,"RB",2,12)],{2:1},20),null);
  assert.equal(auditLineup([player(1,"RB",2,null)],{2:1},0),null);
  assert.equal(auditLineup([player(1,"RB",2,12)],{2:1,24:1},12),null);
});
test("career rate is slot-weighted, not mean of weekly percentages",()=>{
  const a=summarizeAccuracy([{result:{correct:1,starts:1,opportunities:1,points:1,optimal:1,left:0,empty:0,perfect:true}},{result:{correct:1,starts:3,opportunities:3,points:2,optimal:5,left:3,empty:0,perfect:false}},{result:null}]);
  assert.equal(a.rate,0.5);assert.equal(a.expected,3);assert.equal(a.weeks,2);assert.equal(a.efficiency,0.5);
});
const raw=JSON.parse(fs.readFileSync(new URL("../data/moves.json",import.meta.url)));
const E=build(JSON.parse(fs.readFileSync(new URL("../data/league.json",import.meta.url))),config);
test("historical roster audits reconcile to every finalized recorded game-week",()=>{
  const a=buildLineupAccuracy(raw,E), total=a.summary(null,null,"all");
  assert.ok(total.expected>1000);assert.ok(total.weeks/total.expected>.99);
  assert.ok(total.correct<=total.opportunities);assert.ok(total.left>0);
  for(const r of a.rows.filter(r=>r.result)){
    const v=r.result;assert.ok(v.rate>=0&&v.rate<=1);assert.ok(v.left>=0);assert.equal(v.correct+v.missed,v.opportunities);
    assert.ok(E.games.some(g=>g.id===r.game)); // no upcoming matchups
  }
  assert.ok(a.summary(null,null,"competitive").weeks < total.weeks);
});
test("accuracy routes, manager profile, season and weekly details render",()=>{
  E.moves=buildMoves(raw,E);setEngine(E);const P=pages(E,buildRecords(E));
  for(const h of ["lineups","lineups?y=2021&scope=regular","lineups?scope=playoffs","lineups?y=2026&scope=all","managers/carter-s/start-sit","seasons/2021/start-sit","teams/2025/carter-s?w=1"]){
    clearTables();const [path,q=""]=h.split("?"),[p,a,b]=path.split("/");const html=P[p](a,b,new URLSearchParams(q));
    assert.match(html,/accuracy/i,h);assert.doesNotMatch(html,/NaN|undefined|\[object Object\]/,h);
  }
});
