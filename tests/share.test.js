import test from "node:test";
import assert from "node:assert/strict";
import { wrapShareText,layoutTable,exportFilename } from "../src/share.js";
import { chart,lines,exportChartModel } from "../src/ui.js";

const ctx={font:"",measureText:t=>({width:String(t).length*8})};
const cell=(text,extra={})=>({text,span:1,header:false,...extra});
test("share filenames remain meaningful, safe and use PNG",()=>{
 assert.equal(exportFilename("All-time GOAT rankings"),"all-time-goat-rankings.png");
 assert.equal(exportFilename("2026 season: What If?"),"2026-season-what-if.png");
 assert.equal(exportFilename("!!!"),"league-visual.png");
});
test("table export includes offscreen columns and all displayed rows in order",()=>{
 const headers=["Manager","Rank","GOAT score","Titles","Finals","Win %","All-play %","Scoring index","Seasons","Best three-year peak"].map(text=>cell(text,{header:true}));
 const rows=[["Carter S.","1","100","2","4","62.6%","62.1%","108.0","9","2023–2025"],["Preston H.","2","98","2","4","63.5%","59.0%","104.5","9","2023–2025"]].map(r=>r.map(text=>cell(text)));
 const layout=layoutTable(ctx,{header:[headers],rows,heat:false});
 assert.equal(layout.items.length,3);
 assert.equal(layout.items[0].cells.length,10);
 assert.equal(layout.items[1].cells.at(-1).text,"2023–2025");
 assert.ok(layout.width>800);
 assert.ok(layout.items.every(r=>r.cells.at(-1).x+r.cells.at(-1).w===layout.width));
});
test("wide text wraps rather than silently dropping content",()=>{
 const value="The longest winning streak in the history of the league";
 const lines=wrapShareText(ctx,value,112);
 assert.equal(lines.join(" "),value);
 assert.ok(lines.every(t=>ctx.measureText(t).width<=112));
 const long="abcdefghijklmnopqrstuvwxyz";
 assert.equal(wrapShareText(ctx,long,40).join(""),long);
});
test("empty results and spanning cells retain the full table width",()=>{
 const layout=layoutTable(ctx,{header:[[cell("Manager"),cell("Wins"),cell("Losses")]],rows:[[cell("Nothing matches.",{span:3})]],heat:false});
 assert.equal(layout.items[1].cells[0].w,layout.width);
 assert.ok(layout.width>=656);
});
test("chart share model redraws with a fixed large resolution",()=>{
 const html=chart((w,h)=>`<rect width="${w}" height="${h}"/>`,260,"Example");
 const id=html.match(/id="([^"]+)"/)[1];
 const model=exportChartModel({id});
 assert.equal(model.width,1000);assert.equal(model.height,360);
 assert.match(model.markup,/width="1000" height="360"/);
 assert.equal(exportChartModel({id:"not-present"}),null);
});
test("line chart exports retain series legend and highlighted series",()=>{
 const id=lines([1,2],[{name:"First",v:[1,2]},{name:"Second",v:[2,1]}]).match(/id="([^"]+)"/)[1];
 const m=exportChartModel({id});
 assert.deepEqual(m.legend.map(x=>x.name),["First","Second"]);
 const m2=exportChartModel({id:lines([1,2],Array.from({length:5},(_,i)=>({name:"Manager "+i,on:i===2,v:[i,i+1]}))).match(/id="([^"]+)"/)[1]});
 assert.deepEqual(m2.legend.map(x=>x.name),["Manager 2","Other series"]);
});
