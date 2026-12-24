import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import config from "../config.js";
import {build} from "../src/engine.js";
import {goatRanking,medianStandings,swappedStandings} from "../src/features.js";
import {buildRecords} from "../src/records.js";

const raw=JSON.parse(readFileSync(new URL("../data/league.json",import.meta.url)));
const baseline=build(raw,{...config,historicalChampions:[]});
const E=build(raw,config), id="jett-h", c=E.career(id), before=baseline.career(id);

test("2017 championship counts once without fabricated statistics",()=>{
  assert.equal(c.titles,before.titles+1);
  assert.equal(c.finals,before.finals+1);
  assert.equal(c.podiums,before.podiums+1);
  assert.deepEqual(c.titleOnlyYears,[2017]);
  assert.ok(c.titleYears.includes(2017));
  for(const k of ["w","l","t","n","pf","pa","ppg","pct","seasons","first","playoffs","doneSeasons","poRate","conv","pw","pl","pn","regTitles","scoringTitles","idx","apPct"])assert.equal(c[k],before[k],k);
  assert.deepEqual(E.podium.get(2017),[id]);
  assert.equal(E.season.get(2017).championOnly,true);
  assert.deepEqual(E.awards.filter(a=>a.s===2017),[{type:"title",s:2017,m:id,v:null,g:undefined}]);
  assert.deepEqual(E.games,baseline.games);
  assert.deepEqual(E.teams,baseline.teams);
  assert.equal(E.legacy(c).total-baseline.legacy(before).total,10);
  assert.equal(E.milestones.find(m=>m.m===id&&m.kind==="First championship").s,2017);
  assert.equal(E.milestones.find(m=>m.m===id&&m.kind==="First championship").seasonsIn,null);
  assert.equal(goatRanking(E).find(r=>r.m===id).titles,c.titles);
  assert.ok(goatRanking(E).find(r=>r.m===id).parts[0]>goatRanking(baseline).find(r=>r.m===id).parts[0]);
  assert.ok(buildRecords(E).find(r=>r.id==="f-wins").rows.some(r=>r.m===id&&r.v===c.titles));
  assert.deepEqual(medianStandings(E,2017),[]);
  assert.equal(swappedStandings(E,2017,id,"carter-s"),null);
});
test("an imported season replaces the historical fallback without double-counting",()=>{
  const withImported=build({...raw,seasons:[{year:2017,status:"complete",podium:[id]},...raw.seasons]},config);
  assert.equal(withImported.seasons.filter(s=>s.year===2017).length,1);
  assert.equal(withImported.career(id).titles,c.titles);
  assert.equal(withImported.season.get(2017).championOnly,undefined);
});
