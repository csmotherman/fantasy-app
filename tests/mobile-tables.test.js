import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Load the shared renderer as if the page had opened on a phone.
const mobile = {matches:true,addEventListener(){}};
globalThis.matchMedia = query => {
  assert.equal(query,"(max-width: 1079px)");
  return mobile;
};
const { table, visibleTableColumns } = await import("../src/ui.js");
const col=(k,l)=>({k,l});
const keys = cols=>cols.map(c=>c.k);

test("mobile promotes the manager column without mutating the desktop order",()=>{
  const cols=[col("rank","#"),col("m","Manager"),col("titles","Titles"),col("w","Wins")];
  assert.deepEqual(keys(visibleTableColumns(cols,new Set(),true)),["m","rank","titles","w"]);
  assert.deepEqual(keys(visibleTableColumns(cols,new Set(),false)),["rank","m","titles","w"]);
  assert.deepEqual(keys(cols),["rank","m","titles","w"]);
});
test("manager remains visible despite desktop column settings; other hidden columns stay hidden",()=>{
  const cols=[col("s","Season"),col("r","Round"),col("m","Manager"),col("player","Player")];
  assert.deepEqual(keys(visibleTableColumns(cols,new Set(["m","r"]),true)),["m","s","player"]);
  assert.deepEqual(keys(visibleTableColumns(cols,new Set(["m","r"]),false)),["s","player"]);
});
test("tables without a manager use their relevant row identity",()=>{
  assert.deepEqual(keys(visibleTableColumns([col("o","When"),col("op","Opponent"),col("x","Score")],new Set(),true)),["op","o","x"]);
  assert.deepEqual(keys(visibleTableColumns([col("s","Season"),col("c","Champion")],new Set(),true)),["c","s"]);
  assert.deepEqual(keys(visibleTableColumns([col("s","Season"),col("player","Player")],new Set(),true)),["player","s"]);
  assert.deepEqual(keys(visibleTableColumns([col("s","Season"),col("w","Wins")],new Set(),true)),["s","w"]);
});
test("generated mobile markup pins the manager as the first header and row cell",()=>{
  const cols=[col("rank","#"),col("m","Manager"),col("wins","Wins"),col("titles","Titles"),col("points","Points"),col("losses","Losses"),col("avg","Average"),col("pct","Win %")];
  const rows=[{rank:1,m:"Carter S.",wins:5,titles:2,points:800,losses:1,avg:130,pct:83}];
  mobile.matches=true;
  const html=table("mobile-test",cols,rows);
  assert.match(html,/<thead><tr><th scope="col" class="l"><button type="button" data-s="m">Manager<\/button>/);
  assert.match(html,/<tbody><tr><th scope="row">Carter S\.<\/th><td>1<\/td>/);
  assert.doesNotMatch(html,/data-col="m"/);
  mobile.matches=false;
  const desktop=table("desktop-test",cols,rows);
  assert.match(desktop,/<thead><tr><th scope="col"><button type="button" data-s="rank">#<\/button>/);
  assert.match(desktop,/<tbody><tr><th scope="row">1<\/th><td class="l">Carter S\.<\/td>/);
});
test("mobile styles explicitly keep the pinned cells opaque and above moving data",()=>{
  const css=readFileSync(new URL("../styles.css",import.meta.url),"utf8");
  const mobileCSS=css.slice(css.lastIndexOf("@media (max-width:1079px)"));
  assert.match(mobileCSS,/overflow-x:auto/);
  assert.match(mobileCSS,/position:sticky;\s*left:0;\s*background:var\(--s1\)/);
  assert.match(mobileCSS,/thead>tr>th:first-child \{z-index:3\}/);
  assert.match(mobileCSS,/tbody>tr>th:first-child \{z-index:2\}/);
});
test("mobile tables cannot collapse the frozen identity into letter-by-letter rows",()=>{
 const css=readFileSync(new URL("../styles.css",import.meta.url),"utf8");
 const mobileCSS=css.slice(css.lastIndexOf("@media (max-width:1079px)"),css.indexOf("/* Compact share affordance"));
 assert.match(mobileCSS,/\.scroll>table:not\(\.vs\)\s*\{\s*width:max-content;\s*min-width:100%;/);
 assert.match(mobileCSS,/min-width:clamp\(112px,32vw,148px\)/);
 assert.doesNotMatch(mobileCSS,/overflow-wrap:anywhere/);
 const nameRules=mobileCSS.match(/\.mg span:last-child\s*\{([^}]+)\}/)?.[1];
 assert.match(nameRules,/flex:none/);
 assert.match(nameRules,/min-width:max-content/);
 assert.match(nameRules,/white-space:nowrap/);
});
