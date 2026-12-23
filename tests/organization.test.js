import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import config from "../config.js";
import {build} from "../src/engine.js";
import {buildRecords} from "../src/records.js";
import {pages} from "../src/pages.js";
import {setEngine,clearTables} from "../src/ui.js";
import {ALL} from "../src/map.js";
import {createSearch} from "../src/search.js";
import {playoffScenarioGames,projectPlayoffGoat} from "../src/features.js";
const E=build(JSON.parse(fs.readFileSync(new URL("../data/league.json",import.meta.url))),config);
setEngine(E);const R=buildRecords(E),P=pages(E,R),search=createSearch(E,R);
const show=h=>{clearTables();const [path,query=""]=h.split("?"),[p,a,b]=path.split("/");return P[p]?.(a,b,new URLSearchParams(query));};
test("real user search intents resolve to the correct underlying view",()=>{
 for(const [query,href] of [["GOAT debate","goat"],["who is the best","goat"],["Carter vs Preston","rivalries/carter-s/preston-h"],["Carter championships","managers/carter-s/trophies"],["Carter playoff record","managers/carter-s/playoffs"],["Carter winning percentage","managers/carter-s/stats"],["2025 draft","seasons/2025/draft"],["2026 week 13","seasons/2026/weeks?w=13"],["biggest blowout","records/g-blowout"],["league median","whatif"],["personal hall of fame","personal"]])
  assert.equal(search(query).items[0]?.h,href,query);
 assert.deepEqual(search("longest playoff streak").items.slice(0,2).map(x=>x.h),["records/y-playoffs","records/p-streak"]);
 assert.equal(search("gibberish 2025").items.length,0);
 assert.equal(search("Carter nonsense").items.length,0);
});
test("search results resolve to existing pages with their filters intact",()=>{
 for(const q of ["Carter championships","2026 week 13","longest playoff streak","what if","GOAT","2025 scoring title","Carter vs Preston","Carter draft"])
  for(const item of search(q).items)assert.ok(show(item.h),item.h);
});
test("trophy ledger includes earned current season awards and does not invent a champion",()=>{
 const y=E.currentYear, current=E.season.get(y);
 const ledger=show("hall");assert.match(ledger,new RegExp(String(y)));assert.ok(!ledger.includes('class="timeline"'));assert.ok(show("hall/timeline").includes('class="timeline"'));
 const awards=show("hall/seasons?y="+y);
 for(const a of E.awards.filter(x=>x.s===y&&["regTitle","scoring"].includes(x.type))){assert.ok(awards.includes(E.manager.get(a.m).name));assert.ok(awards.includes(E.AWARDS[a.type].name));const filtered=show("hall/seasons?"+new URLSearchParams({y,m:E.manager.get(a.m).slug,award:a.type}));assert.ok(filtered.includes(E.AWARDS[a.type].name));}
 if(!current.complete)assert.match(ledger,/Pending/);
});
test("profile groups preserve all career views and show clearly labeled distinct ranks",()=>{
 const html=show("managers/carter-s");assert.match(html,/Legacy rank/);assert.match(html,/GOAT rank \(balanced\)/);assert.match(html,/Elo rating/);
 for(const suffix of ["stats","analytics","seasons","games","draft","playoffs","trophies","records","rivalries"]){assert.ok(html.includes("managers/carter-s/"+suffix),suffix);assert.ok(show("managers/carter-s/"+suffix),suffix);}
});
test("playoff scenario comparison explains weighted changes without altering official results",()=>{
 const f=playoffScenarioGames(E);if(!f)return;
 const official=JSON.stringify(E.podium),before=JSON.stringify(E.L);
 for(const champion of [f.championship.a,f.championship.b])for(const third of [f.third.a,f.third.b]){
  const html=show("goat?"+new URLSearchParams({scenarioYear:f.year,champion,third}));
  assert.match(html,/What changed\?/);assert.match(html,/Scenario GOAT rankings/);assert.match(html,/impact-score/);assert.match(html,/weighted category contributions/i);
  const p=projectPlayoffGoat(E,undefined,{champion,third});assert.equal(p.winningTitle,champion);assert.equal(p.winningThird,third);
 }
 assert.equal(JSON.stringify(E.podium),official);assert.equal(JSON.stringify(E.L),before);assert.match(show("goat"),/All-time GOAT rankings/);
});
test("home uses direct destinations and does not repeat a championship leaderboard",()=>{
 const html=show("home");for(const path of ["finder","compare","goat","seasons/"+E.currentYear+"/standings"])assert.ok(html.includes('href="#'+path+'"'),path);
 assert.ok(!html.includes("All-time championships"));assert.ok(html.indexOf("Latest results")<html.indexOf("Explore league history"));
});
test("crawl every internal link including individual matchups, award filters and related records",()=>{
 const queue=["home",...ALL.map(x=>x[0])],seen=new Set();
 for(let i=0;i<queue.length;i++){const h=queue[i];if(seen.has(h))continue;seen.add(h);const html=show(h);assert.ok(html,h);for(const [,raw] of html.matchAll(/href="#([^"]+)"/g)){const link=raw.replaceAll("&#38;","&").replaceAll("&amp;","&");if(!seen.has(link)&&!queue.includes(link))queue.push(link);}}
 assert.ok(seen.size>1000,seen.size+" routes crawled");
 console.log("Verified "+seen.size+" generated internal routes.");
});
