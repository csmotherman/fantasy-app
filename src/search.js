// Search index kept separate from DOM handling so real manager queries can be tested.
import { ALL, SECTIONS } from "./map.js";
import { CATS } from "./records.js";
import { GUIDE } from "./guide.js";
const norm=s=>String(s??"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const words=s=>norm(s).split(/[^a-z0-9@]+/).filter(Boolean);
const STOP=new Set("vs versus and against the a an of in is was were are who whos what whats which how do does did for to my our has have had s league page all time ever".split(" "));
const forms=w=>[w,w.length>3&&w.endsWith("s")?w.slice(0,-1):w,({blowouts:"blowout",brackets:"bracket",rival:"rivalry"})[w]||w];
const has=(list,w)=>list.some(x=>forms(w).some(f=>x===f||f.length>=3&&x.startsWith(f)));
export function createSearch(E,R){
  const name=m=>E.manager.get(m)?.name||"Unknown";
  const entries=[];
  const add=(t,k,h,aliases="",detail="",weight=0)=>{const primary=words(t), tags=words(aliases);entries.push({t,k,h,detail,primary,tags,full:[...primary,...tags,...words(detail)],weight});};
  for(const [h,t,d,tags] of ALL) add(t,"Features",h,tags,d,SECTIONS.some(s=>s.id===h)?8:7);
  const managers=E.managers.filter(m=>E.career(m.id).seasons);
  const profiles=[["trophies","trophies","championship championships champion rings title titles awards cabinet personal hall of fame scoring titles runner up third podium honors"],["games","game log","games matchups results every game"],["stats","career statistics","stats performance wins record winning percentage scoring points per game"],["analytics","performance charts","elo rating performance charts trends"],["playoffs","playoffs","postseason playoff bracket elimination playoff trips"],["seasons","season history","years finishes season career"],["records","personal bests","records best highs streak longest"],["rivalries","rivalries","head to head rivals"],["draft","draft picks","drafted players"],["moves","trades and pickups","trade waiver waivers free agent transactions adds"],["start-sit","start/sit accuracy","lineup player starters bench efficiency missed points optimal"]];
  for(const m of managers){
    const c=E.career(m.id),h="managers/"+m.slug;
    add(m.name,"Managers",h,m.teamNames.join(" "),c.titles+" championships · "+c.w+"-"+c.l+" regular-season record",6);
    for(const [id,t,tags] of profiles)if(id!=="draft"||E.L.draft?.some(d=>d.m===m.id)) add(m.name+" "+t,"Managers",h+"/"+id,tags,id==="trophies"?c.titles+" championships · "+c.regTitles+" regular-season titles · "+c.scoringTitles+" scoring titles":"",5);
  }
  for(const {year:y} of E.seasons){
    add(y+" season","Seasons","seasons/"+y,"year recap history champion",E.podium.get(y)?.map(name).join(", ")||"In progress",6);
    for(const [id,t,tags] of [["standings","standings","table seeds ranks final place"],["bracket","playoffs","bracket championship semifinals final"],["weeks","weekly results","scores weeks games"],["analytics","analytics","charts schedule luck"],...(E.L.draft?.some(d=>d.s===y)?[["draft","draft","draft board picks players"]]:[]),["moves","trades and pickups","trade waiver waivers free agent transactions adds"]])add(y+" "+t,"Seasons","seasons/"+y+"/"+id,tags,"",5);
    for(const t of E.teams.filter(t=>t.s===y))add(name(t.m)+" "+y+" team","Seasons","teams/"+y+"/"+E.manager.get(t.m).slug,"roster lineup lineups players "+(t.name||""),t.name||"",6);
    for(const w of new Set(E.reg.filter(x=>x.s===y).map(x=>x.p)))add(y+" week "+w,"Seasons","seasons/"+y+"/weeks?w="+w,"scores weekly results matchups","",8);
  }
  for(const r of R.filter(r=>r.available)){
    const aliases=({ "y-playoffs":"longest playoff appearance qualification streak consecutive seasons qualifying playoffs", "p-streak":"longest playoff winning streak consecutive playoff wins", "g-high":"most points ever scored single regular season game high score", "p-week":"most points scored playoff game week postseason highest score", "p-campaign":"most points in playoffs playoff run postseason total", "g-blowout":"biggest blowout margin largest win" })[r.id]||"";
    add(r.title,"Records","records/"+r.id,aliases+" "+r.desc,r.rows[0].txt+" · "+r.holders.map(x=>name(x.m)).join(", "),4);
  }
  for(const [i,m] of managers.entries())for(const o of managers.slice(i+1))if(E.h2h(m.id,o.id).n)add(m.name+" vs "+o.name,"Matchups","rivalries/"+m.slug+"/"+o.slug,"rivalry head to head",E.h2h(m.id,o.id).n+" encounters",7);
  for(const x of E.awards.filter(x=>E.AWARDS[x.type].major))add(x.s+" "+E.AWARDS[x.type].name+": "+name(x.m),"Awards","hall/seasons?"+new URLSearchParams({y:x.s,m:E.manager.get(x.m).slug,award:x.type}),E.AWARDS[x.type].short,"",5);
  for(const g of GUIDE(E))add(g.t,"Guide","guide/"+g.id,"definition formula meaning","",2);
  for(const g of E.games.filter(g=>!E.activeOnly||E.involvesActive(g)))add(name(g.a)+" vs "+name(g.b),"Matchups","matchups/"+g.id,g.s+" week "+g.p+" "+(g.round||"")+" game matchup",g.s+" · "+(g.round||"Week "+g.p),0);
  const direct=(h)=>entries.find(e=>e.h===h);
  function search(query){
    const raw=words(query), ws=raw.filter(w=>!STOP.has(w)); if(!ws.length)return {items:[],partial:false};
    const q=norm(query), identified=managers.filter(m=>{const tokens=words(m.name).filter(x=>x.length>1);return tokens.length&&tokens.every(w=>raw.includes(w));});
    const year=raw.find(w=>/^20\d\d$/.test(w));
    const front=[];
    // A specific manager + intent resolves to the relevant personal page.
    if(identified.length===1&&!year){const m=identified[0],h="managers/"+m.slug;
      const specific=/\bplayoffs?\b|postseason/.test(q)?"playoffs":/championship|troph|title|ring|award|podium|hall of fame/.test(q)?"trophies":/\b(?:game log|matchups|results)\b/.test(q)?"games":/longest|best|streak|personal record/.test(q)?"records":null;
      const intents=specific?profiles.filter(([id])=>id===specific):profiles.filter(([,t,tags])=>ws.some(w=>!words(m.name).includes(w)&&has(words(t+" "+tags),w)));
      if(intents.length)front.push(direct(h+"/"+intents[0][0]));else if(ws.every(w=>words(m.name).includes(w)))front.push(direct(h));
    }
    if(identified.length===2){const [m,o]=identified;front.push(direct("rivalries/"+m.slug+"/"+o.slug)||direct("rivalries/"+o.slug+"/"+m.slug));}
    if(/\bplayoff(s)?\b/.test(q)&&/\bstreak\b/.test(q)&&!/(winning|wins|games|lost|losing|missed)/.test(q))front.push(direct("records/y-playoffs"),direct("records/p-streak"));
    if(/\bwhat\s+if\b|league median/.test(q)&&!year)front.push(direct("whatif"));
    if(!identified.length&&!year&&/\b(who|which)\b.*\b(best|greatest)\b|\bgoat\b/.test(q))front.push(direct("goat"),direct("analytics/rankings"));
    if(year&&/\bchampionship\b|\bfinals?\b/.test(q)&&!/regular|scoring/.test(q))front.push(direct("seasons/"+year+"/bracket"));
    const scored=entries.map(x=>{const matched=ws.filter(w=>has(x.full,w)).length,primary=ws.filter(w=>has(x.primary,w)).length,tag=ws.filter(w=>has(x.tags,w)).length;return {x,matched,score:primary*10+tag*3+x.weight-x.primary.length*.1};}).filter(x=>x.matched===ws.length).sort((a,b)=>b.score-a.score);
    const exact=[...new Map([...front.filter(Boolean),...scored.map(o=>o.x)].map(x=>[x.h,x])).values()].slice(0,16);
    // Do not silently drop unknown words; guide the user toward a shorter query.
    return {items:exact,partial:false};
  }
  return search;
}
export function groupSearch(items){const groups=new Map();for(const x of items){if(!groups.has(x.k))groups.set(x.k,[]);groups.get(x.k).push(x);}return [...groups];}

