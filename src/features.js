// Signature destinations: computed from the same reconciled league data as the archive.
import { SECTIONS, HELP } from "./map.js";
import { REG, WB, THIRD, sum } from "./engine.js";
import { F, esc, name, mgr, yr, gm, when, panel, kv, title, tabs, opt, table, art, bars, avatar } from "./ui.js";
import { recordWatch, recentRecords } from "./insights.js";

export const LUCK = [["unlucky", "Who got robbed"], ["analytics/luck", "Luck and schedule charts"]];
export const featureCards = list => `<div class="feature-grid">${list.map(([h,t,d]) => `<a class="feature-card" href="#${h}"><strong>${t}</strong><span>${d}</span><span class="feature-open" aria-hidden="true">↗</span></a>`).join("")}</div>`;
const eq = x => x.w + x.t / 2;
const byScore = (a,b) => b.score-a.score || b.titles-a.titles || b.pct-a.pct;
const scale = (x, pool, key) => {
  const v = pool.map(o => o[key]).filter(Number.isFinite);
  if (!Number.isFinite(x) || !v.length) return 0;
  if (v.length === 1) return 100;
  return 100 * (v.filter(y => y < x).length + (v.filter(y => y === x).length - 1) / 2) / (v.length-1);
};
export function dynastyWindows(E, n) {
  if (![3,5].includes(n)) return [];
  const years = E.completed.map(s=>s.year), out = [];
  for (const m of E.managers) for (const start of years) {
    const span = Array.from({length:n},(_,i)=>start+i);
    if (!span.every(y=>years.includes(y) && E.teamOf.has(y+":"+m.id))) continue;
    const c = E.career(m.id,new Set(span));
    if (!Number.isFinite(c.apPct)) continue;
    // Fixed, interpretable score; no sliding normalization across windows.
    const score = 100*(.40*c.titles/n + .15*c.finals/n + .10*c.playoffs/n + .15*c.pct + .20*c.apPct);
    out.push({...c,start,end:start+n-1,score});
  }
  return out.sort(byScore);
}
export const GOAT_PRESETS = { balanced:[35,20,20,15,10], rings:[55,20,10,10,5], performance:[20,25,25,25,5], longevity:[30,15,15,15,25] };
export function goatRanking(E, weights=GOAT_PRESETS.balanced) {
  const spans = dynastyWindows(E,3), pool = E.careers.filter(c=>c.n>=26 && spans.some(w=>w.m===c.m) && Number.isFinite(c.idx));
  const rows = pool.map(c=>({...c,peak:spans.find(w=>w.m===c.m)}));
  const norm = (c,k) => scale(c[k],rows,k);
  const denom = sum(weights)||100;
  return rows.map(c=>{
    const parts = [
      .65*norm(c,"titles")+.20*norm(c,"finals")+.10*norm(c,"regTitles")+.05*norm(c,"scoringTitles"),
      scale(c.peak.score,rows.map(r=>({peak:r.peak.score})),"peak"),
      .65*norm(c,"pct")+.35*norm(c,"poRate"),
      .55*norm(c,"idx")+.45*norm(c,"apPct"),
      .55*norm(c,"seasons")+.45*norm(c,"n")
    ];
    return {...c,parts,score:sum(parts.map((v,i)=>v*weights[i]))/denom};
  }).sort(byScore);
}
// Only expose the real, known title and bronze fixtures after both semifinal
// results are final. Never treat a scheduled earlier bracket round as a final.
export function playoffScenarioGames(E) {
  const year=E.currentYear, season=E.season.get(year);
  if (!season?.regularDone || season.complete || E.podium.has(year)) return null;
  const semis=E.games.filter(g=>g.s===year&&g.type===WB&&g.round==="Semifinal"&&["a","b"].includes(g.win));
  if (semis.length!==2) return null;
  const winners=semis.map(g=>g[g.win]), losers=semis.map(g=>g[g.win==="a"?"b":"a"]);
  if (new Set([...winners,...losers]).size!==4) return null;
  const after=Math.max(...semis.map(g=>g.p));
  const pair=(g,ids)=>g.s===year&&g.p>after&&g.a!==g.b&&ids.includes(g.a)&&ids.includes(g.b);
  const fixtures=[...E.games,...E.upcoming];
  const championship=fixtures.find(g=>g.type===WB&&pair(g,winners));
  const third=fixtures.find(g=>g.type===THIRD&&pair(g,losers));
  return championship&&third&&(championship.done===false||third.done===false)?{year,championship,third}:null;
}
const rankRows = rows => rows.map(r=>({...r,rank:rows.findIndex(x=>Math.abs(x.score-r.score)<1e-9)+1}));
const pickedWinner = (game,id) => game?.done===false && [game.a,game.b].includes(id) ? id : null;
const officialWinner = game => game?.done!==false && ["a","b"].includes(game?.win) ? game[game.win] : null;
// Project only the known placement awards used by GOAT and legacy. No fake
// fantasy scores, games, regular-season results or permanent history edits.
export function projectPlayoffGoat(E,weights=GOAT_PRESETS.balanced,picks={}) {
  const fixtures=playoffScenarioGames(E), baseline=rankRows(goatRanking(E,weights)), before=new Map(baseline.map(r=>[r.m,r]));
  const champion=fixtures&&pickedWinner(fixtures.championship,picks.champion), third=fixtures&&pickedWinner(fixtures.third,picks.third);
  const projected=!!(champion||third);
  const winningTitle=projected?(champion||officialWinner(fixtures.championship)):null;
  const winningThird=projected?(third||officialWinner(fixtures.third)):null;
  const runnerUp=winningTitle&&(winningTitle===fixtures.championship.a?fixtures.championship.b:fixtures.championship.a);
  const year=fixtures?.year;
  const addYear=(list,yes)=>yes&&!list.includes(year)?[...list,year].sort((a,b)=>a-b):list;
  const apply=(c,only=null)=>{
    if (!projected||(only&&!only.has(year))) return c;
    const titleYears=addYear(c.titleYears,c.m===winningTitle), ruYears=addYear(c.ruYears,c.m===runnerUp), thirdYears=addYear(c.thirdYears,c.m===winningThird);
    const titles=titleYears.length,runnerUps=ruYears.length,thirds=thirdYears.length,finals=titles+runnerUps;
    return {...c,titleYears,ruYears,thirdYears,titles,runnerUps,thirds,finals,podiums:finals+thirds};
  };
  // As soon as a champion is selected, the current season becomes an eligible
  // hypothetical completed season for peak-window math. Third is not part of
  // the GOAT formula, so picking bronze alone never finalizes an unknown title.
  const complete=winningTitle&&!E.completed.some(s=>s.year===year)?[...E.completed,{...E.season.get(year),complete:true}]:E.completed;
  const model={...E,completed:complete,careers:E.careers.map(c=>apply(c)),career:(m,only=null)=>apply(E.career(m,only),only)};
  const rows=projected?rankRows(goatRanking(model,weights)):baseline;
  return {fixtures,champion,third,winningTitle,winningThird,runnerUp,projected,baseline,rows:rows.map(r=>{
    const old=before.get(r.m),actual=E.career(r.m);
    return {...r,beforeRank:old?.rank??null,beforeScore:old?.score??null,
      rankDelta:old?old.rank-r.rank:null,scoreDelta:old?r.score-old.score:null,
      legacyDelta:E.legacy(r,"v1").total-E.legacy(actual,"v1").total};
  })};
}
export function unluckiness(E, year) {
  const list = E.reg.filter(x=>!year || x.s===year);
  return E.managers.map(m=>{
    const games=list.filter(x=>x.m===m.id), a=E.aggregate(games);
    if (!a) return null;
    return {...a,m:m.id,deficit:-a.luck,per13:-a.luck/a.n*13,
      topLoss:games.filter(x=>x.r==="L"&&x.rank<=3).length,
      medianLoss:games.filter(x=>x.r==="L"&&x.x>x.med).length,
      closeLoss:games.filter(x=>x.r==="L"&&x.d>=-5).length};
  }).filter(Boolean);
}
const record = () => ({w:0,l:0,t:0,n:0});
const addResult = (r,a,b) => {r[a>b?"w":a<b?"l":"t"]++;r.n++;};
export function medianStandings(E,y) {
  return E.teams.filter(t=>t.s===y).map(t=>{
    const games=E.reg.filter(x=>x.s===y&&x.m===t.m), med=record();
    for (const x of games.filter(x=>x.once)) addResult(med,x.x,x.med);
    const actual=E.record(games), combined={w:actual.w+med.w,l:actual.l+med.l,t:actual.t+med.t,n:actual.n+med.n};
    return {...t,actual,med,combined,pct:combined.n?eq(combined)/combined.n:0};
  }).sort((a,b)=>b.pct-a.pct||b.pf-a.pf).map((t,i)=>({...t,rank:i+1,change:t.seed-i-1}));
}
export function swappedStandings(E,y,a,b) {
  const teams=E.teams.filter(t=>t.s===y), recs=new Map(teams.map(t=>[t.m,record()]));
  if (a===b || !recs.has(a)||!recs.has(b)) return null;
  const scores=new Map(E.reg.filter(x=>x.s===y&&x.once).map(x=>[x.p+":"+x.m,x.x]));
  const swap=m=>m===a?b:m===b?a:m;
  for(const g of E.games.filter(g=>g.s===y&&g.type===REG)){
    const m=swap(g.a),o=swap(g.b),x=scores.get(g.p+":"+m),z=scores.get(g.p+":"+o);
    if (!Number.isFinite(x)||!Number.isFinite(z)||!recs.has(m)||!recs.has(o)) return null;
    addResult(recs.get(m),x,z);addResult(recs.get(o),z,x);
  }
  return teams.map(t=>({...t,sim:recs.get(t.m),pct:recs.get(t.m).n?eq(recs.get(t.m))/recs.get(t.m).n:0})).sort((a,b)=>b.pct-a.pct||b.pf-a.pf).map((t,i)=>({...t,rank:i+1,change:t.seed-i-1}));
}
export function recordChases(E,R){
  const existing=recordWatch(E,R), result=[...existing];
  const act=E.careers.filter(c=>E.activeIds.has(c.m)&&c.seasons);
  const add=(c,t,href)=>result.push({m:c.m,t,href,left:1});
  for(const c of act){
    const gap=50-c.n%50;if(c.n&&gap<=8)add(c,`${gap} games from ${c.n+gap} career regular-season games`,"records/milestones");
    for(const [id,k,unit,limit] of [["wins","w","wins",10],["points","pf","points",1500],["reg-titles","regTitles","regular-season titles",1]]){
      const r=R.find(r=>r.id===id&&r.available);if(!r||!Number.isFinite(c[k]))continue;
      const d=r.rows[0].v-c[k];if(d>0&&d<=limit)add(c,`${F.n(Math.ceil(d))} ${unit} from tying the career record`,"records/"+id);
    }
  }
  return result.filter((v,i,l)=>l.findIndex(x=>x.m===v.m&&x.t===v.t)===i);
}
const mcol={k:"m",l:"Manager",v:x=>name(x.m),h:x=>mgr(x.m,true),asc:1};
const rate=(k,l)=>({k,l,h:x=>F.p(x[k])});
const dec=(k,l)=>({k,l,h:x=>F.d1(x[k])});
const yearOptions=(E,all=false)=>[...(all?[["","All seasons"]]:[]),...E.seasons.slice().reverse().map(s=>[s.year,s.year+(s.complete?"":" · in progress")])];
const select=(n,l,items,v)=>`<label>${l}<select name="${n}">${opt(items,v)}</select></label>`;
const link=(h,t)=>`<a class="btn quiet" href="#${h}">${t}</a>`;
const empty=(t)=>`<p class="dim">${t}</p>`;
export function featurePages(E,R){
 const P={};
 P.explore=()=>title("All pages","Everything on the site, grouped by the question it answers.")+
   [...SECTIONS,{name:"Help",about:"How the numbers work",pages:HELP.filter(x=>x[0]!=="explore")}].map(s=>`<section><h2 class="group-title">${s.name}</h2><p class="note">${s.about}</p>${featureCards(s.pages)}</section>`).join("");
 P.personal=(_,__,q)=>{
   const all=E.careers.filter(c=>c.seasons), filter=q.get("m")||"", by=q.get("sort")||"titles";
   const list=all.filter(c=>!filter||E.manager.get(c.m).slug===filter).sort((a,b)=>(b[by]??0)-(a[by]??0)||b.titles-a.titles||a.name.localeCompare(b.name));
   return title("Trophy cabinets","Career honors, awards and historical records by manager.")+
   `<form class="filters" data-q="personal">${select("m","Manager",[["","Everyone"],...all.map(c=>[E.manager.get(c.m).slug,c.name])],filter)}${select("sort","Sort by",[["titles","Championships"],["regTitles","Regular-season titles"],["scoringTitles","Scoring titles"],["playoffs","Playoff trips"],["podiums","Podiums"]],by)}</form><div class="personal-grid">${list.map(c=>{const slug=E.manager.get(c.m).slug,held=R.filter(r=>r.available&&r.holders.some(h=>h.m===c.m||h.m2===c.m)).length,aw=E.awards.filter(a=>a.m===c.m);return `<section class="panel personal-card"><h2>${mgr(c.m,true)}</h2><div class="personal-trophies">${[["title","Championships",c.titles],["regTitle","Regular season",c.regTitles],["scoring","Scoring titles",c.scoringTitles]].map(([k,l,n])=>`<div>${art(k,30)}<strong>${n??"—"}</strong><small>${l}</small></div>`).join("")}</div><div class="cab-groups">${Object.entries(E.AWARDS).filter(([k,d])=>(d.major||k==="allPlay")&&aw.some(x=>x.type===k)).map(([k,d])=>`<div><strong>${d.name}</strong><span class="cab-years">${aw.filter(x=>x.type===k).sort((a,b)=>b.s-a.s).map(x=>`<a href="#hall/seasons?${new URLSearchParams({y:x.s,m:slug,award:k})}" aria-label="${d.name}, ${x.s}">${x.s}</a>`).join("")}</span></div>`).join("")||"<p>No major honors yet.</p>"}</div><p class="note">${held} league records held · ${c.finals} finals · ${c.playoffs} playoff trips · ${c.triple??0} Triple Crowns</p><div class="row">${link("managers/"+slug+"/trophies","Full trophy case")}${link("managers/"+slug+"/records","Personal bests")}</div></section>`}).join("")||"<p>No managers match.</p>"}</div>`;
 };
 P.goat=(_,__,q)=>{
    const preset=q.get("preset")==="custom"?"custom":GOAT_PRESETS[q.get("preset")]?q.get("preset"):"balanced";
    const labels=["Championships","Peak","Efficiency","Scoring","Longevity"];
    const custom=labels.map((_,i)=>q.has("w"+i)&&Number.isFinite(+q.get("w"+i))?Math.min(100,Math.max(0,+q.get("w"+i))):GOAT_PRESETS.balanced[i]), rawWeights=preset==="custom"&&sum(custom)>0?custom:GOAT_PRESETS[preset]||GOAT_PRESETS.balanced, weights=rawWeights.map(v=>v/sum(rawWeights)*100);
    const validYear=q.get("scenarioYear")===String(E.currentYear);
    const projection=projectPlayoffGoat(E,weights,validYear?{champion:q.get("champion"),third:q.get("third")}:{}), {fixtures,champion,third,winningTitle,winningThird,runnerUp,projected,baseline,rows}=projection, leader=rows[0];
    const excluded=E.careers.filter(c=>c.seasons&&!rows.some(r=>r.m===c.m));
    const scenarioParams=(c,t)=>{
      const p=new URLSearchParams(); if(preset!=="balanced")p.set("preset",preset);
      if(preset==="custom")custom.forEach((v,i)=>p.set("w"+i,String(v)));
      if(c||t){p.set("scenarioYear",String(fixtures.year));if(c)p.set("champion",c);if(t)p.set("third",t);}
      return "#goat"+(p.size?"?"+p.toString():"");
    };
    const picker=(g,key,label,selected)=>{
      const actual=officialWinner(g);
      return `<fieldset class="goat-match"><legend>${label}</legend><div class="goat-match-options">${[g.a,g.b].map(m=>{
        const on=selected===m||actual===m, team=E.teamOf.get(fixtures.year+":"+m), state=actual?(actual===m?"Winner":"Lost"):"Choose winner";
        let detail=key==="third"?`If won: ${E.career(m).podiums+1} podiums · ${F.s1(E.C.points.third)} legacy pts`:"";
        if(key==="champion"&&!actual){
          const test=projectPlayoffGoat(E,weights,{champion:m,third}).rows.find(r=>r.m===m);
          detail=test?`If won: ${test.beforeRank==null?"New":("#"+test.beforeRank)} → #${test.rank} · ${test.beforeScore==null?"—":F.d1(test.beforeScore)} → ${F.d1(test.score)}`:"If won: first-place trophy";
        }
        const contents=`${avatar(m,30)}<span><strong>${name(m)}</strong><small>${state=== "Choose winner" ? "Seed #"+team?.seed+" · "+detail : state}</small></span><span class="goat-choice-mark" aria-hidden="true">${on?"✓":"○"}</span>`;
        return actual?`<div class="goat-choice${on?" selected":""}">${contents}</div>`:`<a class="goat-choice${on?" selected":""}" href="${esc(scenarioParams(key==="champion"?(selected===m?null:m):champion,key==="third"?(selected===m?null:m):third))}" aria-label="${esc(label+": "+name(m)+" wins"+(on?" (selected, tap to clear)":""))}"${on?' aria-current="true"':""}>${contents}</a>`;
      }).join("")}</div></fieldset>`;
    };
    const summary=projected?`Hypothetical ${fixtures.year} · Champion: ${winningTitle?name(winningTitle):"undecided"} · Third place: ${winningThird?name(winningThird):"undecided"}`:"";
    const simulator=fixtures?panel(`${fixtures.year} playoff scenario simulator`,`<div class="goat-scenario-games">${picker(fixtures.championship,"champion","Championship game",champion)}${picker(fixtures.third,"third","Third-place game",third)}</div><div class="goat-scenario-footer">${projected?`<p class="goat-scenario-summary" aria-live="polite">${summary}</p><a class="btn quiet" href="${esc(scenarioParams(null,null))}">Reset results</a>`:`<p class="note">Tap a manager to assume they win. Choose one or both games.</p>`}</div><p class="note goat-scenario-explain">A championship changes titles, finals and eligible peak windows. Third place changes podiums and original legacy points, but does not affect the GOAT formula. No scores are invented or saved.</p>`,{cls:"goat-simulator"}):"";
    const delta=(v,decimal=false)=>v==null?"New":Math.abs(v)<1e-9?"—":`<span class="${v>0?"scenario-up":"scenario-down"}">${decimal?F.s1(v):(v>0?"+":"")+F.i(v)}</span>`;
    const affected=projected?rows.filter(r=>r.rankDelta!==0||Math.abs(r.scoreDelta??0)>1e-9||Math.abs(r.legacyDelta)>1e-9):[];
    const impact=projected?panel("What changed?",affected.length?`<div class="goat-impact-list">${affected.map(r=>{const before=baseline.find(b=>b.m===r.m),changes=before?labels.map((l,i)=>({l,v:(r.parts[i]-before.parts[i])*weights[i]/100})).filter(x=>Math.abs(x.v)>.00001):[];return `<article class="goat-impact"><div class="impact-name">${mgr(r.m,true)}<span>${r.beforeRank==null?"New":"#"+r.beforeRank} → #${r.rank}</span></div><div class="impact-score"><strong>${r.beforeScore==null?"—":F.d1(r.beforeScore)} → ${F.d1(r.score)}</strong> ${delta(r.scoreDelta,true)}</div><small>${r.titles} championships · ${r.finals} finals · ${r.thirds} thirds · legacy ${delta(r.legacyDelta,true)}</small>${changes.length?`<div class="impact-parts">${changes.map(x=>`<span>${x.l} ${delta(x.v,true)}</span>`).join("")}</div>`:""}</article>`}).join("")}</div>`:"<p>No eligible GOAT scores or ranks changed under these choices.</p>",{note:"Weighted category contributions use the selected ranking philosophy and can affect managers who did not play. Values are rounded for display."}):"";
    const extra=projected?[{k:"rankDelta",l:"Rank change",h:r=>delta(r.rankDelta)},{k:"scoreDelta",l:"Score change",h:r=>delta(r.scoreDelta,true)},{k:"beforeRank",l:"Current rank",off:true},{...dec("beforeScore","Current score"),off:true}]:[];
    const cols=[{k:"rank",l:"#",asc:1},mcol,{...dec("score","GOAT score"),h:r=>`<strong class="goat-score">${F.d1(r.score)}</strong>`},...extra,{k:"titles",l:"Titles"},{k:"finals",l:"Finals"},...(projected?[{k:"thirds",l:"Third places"},{k:"podiums",l:"Podiums"},{k:"legacyDelta",l:"Legacy pts change",h:r=>delta(r.legacyDelta,true)}]:[]),rate("pct","Win %"),rate("apPct","All-play %"),dec("idx","Scoring index"),{k:"seasons",l:"Seasons"},{k:"peak",l:"Best 3-year peak",v:r=>r.peak?.score,h:r=>projected&&r.peak.end===E.currentYear?`${r.peak.start}–${r.peak.end} (proj.)`:`<a href="#dynasty?m=${E.manager.get(r.m).slug}">${r.peak.start}–${r.peak.end}</a>`},...labels.map((l,i)=>({k:"p"+i,l:l+" /100",off:true,v:r=>r.parts?.[i],h:r=>F.d1(r.parts[i])}))];
    const hidden=projected?`<input type="hidden" name="scenarioYear" value="${fixtures.year}">${champion?`<input type="hidden" name="champion" value="${esc(champion)}">`:""}${third?`<input type="hidden" name="third" value="${esc(third)}">`:""}`:"";
    return title("GOAT Debate","A transparent, adjustable comparison of current managers over their careers.")+
      `<form class="filters" data-q="goat">${hidden}${select("preset","Ranking philosophy",[["balanced","Balanced"],["rings","Championship-first"],["performance","Performance-first"],["longevity","Longevity-first"],["custom","Custom weights"]],preset)}${preset==="custom"?`<div class="custom-weights">${labels.map((l,i)=>`<label>${l}<input type="number" min="0" max="100" step="1" name="w${i}" value="${custom[i]}"></label>`).join("")}</div><small>Weights are automatically normalized to 100%. All-zero weights restore balanced.</small>`:""}</form>`+
      simulator+
      `<section class="panel goat-hero">${leader?`<div class="goat-leader">${art("title",64)}<div><p>${winningTitle?"Projected":"Current"} #1 · ${esc(preset)}</p><h2>${mgr(leader.m,true)}</h2><strong class="big">${F.d1(leader.score)} / 100</strong>${projected?`<small class="goat-baseline">Current #1: ${name(baseline[0].m)} · ${F.d1(baseline[0].score)}</small>`:""}</div></div>${kv([["Championships",leader.titles],["Career record",F.rec(leader)],["Scoring index",F.d1(leader.idx)],["Peak",leader.peak.start+"–"+leader.peak.end]])}`:empty("No eligible managers yet.")}</section>`+
      panel(projected?"Scenario GOAT rankings":"All-time GOAT rankings",`<p class="goat-scroll-hint">Swipe to see more stats. Manager names stay visible.</p>`+table(projected?"goat-scenario":"goat",cols,rows,{sort:"score",size:30}),{cls:"goat-rankings",note:projected?`${winningTitle?"Projected results — changes versus official rankings under the same weights.":"Championship undecided: GOAT scores stay current. The third-place pick changes podiums and legacy points."} Rank change: positive = moves up. No official records are changed.`:"Minimum 26 regular-season games and a complete consecutive three-season peak. Current-season regular-season results count toward career metrics; peak uses completed seasons only."})+
      impact+
      panel("How the debate is weighted",bars(labels.map((label,i)=>({label,v:weights[i],t:Number(weights[i].toFixed(1))+"%",hot:true})),{max:100}),{cls:"goat-weights",note:"Category scores are tied percentiles among eligible managers. Presets or custom weights change the ranking, not the underlying data."})+
      panel("The cases for the contenders",`<div class="feature-grid">${rows.slice(0,3).map(r=>`<section class="feature-card"><strong>#${r.rank} ${mgr(r.m)}</strong><span>${r.titles} championships · ${r.finals} finals · ${F.p(r.apPct)} all-play</span><span>Best category: ${labels[r.parts.indexOf(Math.max(...r.parts))]}. Weakest: ${labels[r.parts.indexOf(Math.min(...r.parts))]}.</span><a href="#managers/${E.manager.get(r.m).slug}/trophies">Trophy case</a></section>`).join("")}</div>`)+
      panel("Method & eligibility",`<p>Championships: 65% titles, 20% finals, 10% regular-season titles, 5% scoring titles. Efficiency: 65% win percentage and 35% playoff rate. Scoring: 55% era-adjusted index and 45% all-play rate. Longevity: 55% seasons and 45% games. Peak: best three-season dynasty score.</p><p>These are percentile scores, not probabilities or objective truths. A 100 means best in the eligible sample; shared values receive their average rank. Ties are displayed to one decimal. The historical legacy ranking remains separate.</p><p><strong>Not yet eligible:</strong> ${excluded.map(c=>mgr(c.m)).join(", ")||"None"}.</p>`+link("dynasty","Inspect peak windows")+link("analytics/rankings","Original legacy rankings")+link("compare","Compare head to head"));
 };
 P.dynasty=(_,__,q)=>{
    const n=q.get("n")==="5"?5:3, who=E.bySlug.get(q.get("m"))?.id, all=q.get("show")==="all", raw=dynastyWindows(E,n).filter(c=>!who||c.m===who), rows=all||who?raw:raw.filter((c,i)=>raw.findIndex(x=>x.m===c.m)===i);
    return title("Dynasties","The greatest sustained runs in league history.")+`<form class="filters" data-q="dynasty">${select("n","Window",[[3,"3 seasons"],[5,"5 seasons"]],n)}${select("m","Manager",[["","Everyone"],...E.managers.map(m=>[m.slug,m.name])],q.get("m")||"")}${select("show","Display",[["best","Best run per manager"],["all","All overlapping runs"]],all?"all":"best")}</form>`+
      (rows[0]?panel("Greatest run",kv([["Manager",mgr(rows[0].m,true)],["Era",rows[0].start+"–"+rows[0].end],["Titles",rows[0].titles],["Record",F.rec(rows[0])],["Dynasty score",F.d1(rows[0].score)]])):empty("No qualifying runs."))+
      panel("Ranked runs",table("dynasty",[{...mcol},{k:"start",l:"Era",h:r=>yr(r.start)+"–"+yr(r.end)},dec("score","Dynasty score"),{k:"titles",l:"Titles"},{k:"finals",l:"Finals"},{k:"playoffs",l:"Playoff trips"},{k:"w",l:"Record",h:F.rec},rate("pct","Win %"),rate("apPct","All-play %"),dec("idx","Scoring index")],rows,{sort:"score",size:15}),{note:"Only consecutive, completed seasons in which the manager participated. Score = 40% championship rate + 15% finals rate + 10% playoff rate + 15% win rate + 20% all-play rate, on a 0–100 scale."});
 };
 P.unlucky=(_,__,q)=>{
    const y=E.season.has(+q.get("y"))?+q.get("y"):null,min=y?1:26,rows=unluckiness(E,y).filter(c=>c.n>=min).sort((a,b)=>b.per13-a.per13), losses=E.reg.filter(x=>(!y||x.s===y)&&x.r==="L"&&x.x>x.med).sort((a,b)=>a.rank-b.rank||b.x-a.x);
    return title("Luck","Who the schedule helped and who it robbed.")+tabs("",LUCK,"unlucky")+`<form class="filters" data-q="unlucky">${select("y","Season",yearOptions(E,true),y||"")}</form>`+
     (rows[0]?panel("Most schedule-unlucky",kv([["Manager",mgr(rows[0].m,true)],["Wins below expected",F.s1(rows[0].deficit)],["Per 13 games",F.s1(rows[0].per13)],["Actual record",F.rec(rows[0])],["Expected wins",F.d1(rows[0].xw)]])):empty("No qualifying games."))+
     panel("Schedule luck rankings",table("unlucky",[mcol,{k:"n",l:"Games"},{k:"w",l:"Record",h:F.rec},dec("xw","Expected wins"),dec("deficit","Wins below expected"),dec("per13","Deficit / 13 games"),rate("apPct","All-play %"),{k:"topLoss",l:"Top-3 score losses"},{k:"medianLoss",l:"Above-median losses"},{k:"closeLoss",l:"Losses by 5 or less"}],rows,{sort:"per13"}),{note:`Positive = unlucky; negative = benefited. ${min} game minimum. Regular season only. Expected wins sum the share of possible opponents beaten each week (ties count half). Not a prediction of future results.`})+
     panel("Most painful losses",table("pain",[mcol,{k:"o",l:"Opponent",h:x=>mgr(x.o)},{k:"s",l:"Season",h:x=>yr(x.s)},{k:"p",l:"Week",h:x=>gm(x.g.id,"Week "+x.p)},dec("x","Score"),dec("y","Opponent score"),{k:"rank",l:"Weekly rank",asc:1},{k:"d",l:"Margin",h:x=>F.s2(x.d)}],losses,{sort:"rank",dir:1,size:10}),{note:"Every above-median loss; sort to find the highest scores or closest defeats."});
 };
 P.watch=()=>{
    const rows=recordChases(E,R), fresh=recentRecords(E,R);
    return title("Record Watch","Automatic record chases and recent achievements.")+
      panel("Within reach",rows.length?`<ul class="watch-list">${rows.map(w=>`<li>${mgr(w.m,true)}<a href="#${w.href}">${esc(w.t)}</a></li>`).join("")}</ul>`:empty("No active chases meet the thresholds."),{note:"Based on recorded totals and active managers. A chase is proximity, not a forecast or a guarantee of another eligible game."})+
      panel("Records set or tied this season",fresh.length?`<ul class="watch-list">${fresh.map(({r,h,tied})=>`<li>${mgr(h.m,true)}<a href="#records/${r.id}">${esc(r.title)} · ${h.txt}${tied?" (tied)":""}</a></li>`).join("")}</ul>`:empty("No current-season records in these categories."));
 };
 P.triple=()=>{
    const completed=E.teams.filter(t=>E.podium.has(t.s)), qualify=completed.filter(t=>t.title&&t.regTitle&&t.scoringTitle), near=completed.filter(t=>[t.title,t.regTitle,t.scoringTitle].filter(Boolean).length===2).sort((a,b)=>b.s-a.s), pending=E.teams.filter(t=>!E.podium.has(t.s)&&t.regTitle&&t.scoringTitle&&!E.wb.some(x=>x.s===t.s&&x.m===t.m&&x.r==="L"));
    const crown=(k,l)=>({k,l,v:t=>t[k]?1:0,h:t=>t[k]?"✓":"—"});
    const cols=[mcol,{k:"s",l:"Season",h:t=>yr(t.s)},crown("title","Championship"),crown("regTitle","Regular season"),crown("scoringTitle","Scoring title")];
    return title("Triple Crown","The rarest sweep: all three major crowns in a single season.")+
      panel("Triple Crown winners",qualify.length?table("triple",cols,qualify,{sort:"s"}):`<div class="empty-feature">${art("title",52)}<h2>The club is still empty</h2><p>No displayed manager has earned all three crowns in one completed season.</p></div>`)+
      panel("Two crowns — one away",table("nearTriple",cols,near,{sort:"s"}),{note:"Completed seasons only."})+
      (pending.length?panel("Still in contention",`<ul class="plain">${pending.map(t=>`<li>${mgr(t.m)} — ${yr(t.s)}: regular-season and scoring crowns; championship not final.</li>`).join("")}</ul>`):"")+link("hall","Full Hall of Fame");
 };
 P.whatif=(_,__,q)=>{
    const y=E.season.has(+q.get("y"))?+q.get("y"):E.currentYear, mode=["median","random","swap"].includes(q.get("mode"))?q.get("mode"):"median", teams=E.teams.filter(t=>t.s===y), options=teams.map(t=>[t.m,name(t.m)]), a=options.some(x=>x[0]===q.get("a"))?q.get("a"):options[0]?.[0], b=options.some(x=>x[0]===q.get("b"))?q.get("b"):options.find(x=>x[0]!==a)?.[0];
    if(E.season.get(y).championOnly)return title("What If?","Replay history without changing anyone’s weekly scores.")+`<form class="filters" data-q="whatif">${select("y","Season",yearOptions(E),y)}</form>`+empty("Only the championship is known for this season. No matchup scores are available for simulations.")+link("seasons/"+y,"Official season");
    const cutoff=E.season.get(y).playoffTeams;
    const common=[{k:"rank",l:"New rank",asc:1},mcol,{k:"seed",l:"Official seed",asc:1},{k:"change",l:"Rank change",h:t=>t.change>0?"+"+t.change:String(t.change)},{k:"w",l:"Actual record",h:F.rec},{k:"cut",l:"Playoff cutoff",v:t=>t.rank<=cutoff?1:0,h:t=>t.rank<=cutoff?(t.seed>cutoff?"Moves in":"Inside"):(t.seed<=cutoff?"Moves out":"Outside")}];
    let body="";
    if(mode==="median")body=panel("League-median standings",table("median",[...common,{k:"med",l:"Median record",v:t=>t.med?eq(t.med):null,h:t=>F.rec(t.med)},{k:"combined",l:"Combined record",v:t=>t.combined?eq(t.combined):null,h:t=>F.rec(t.combined)},rate("pct","Combined win %"),dec("pf","Points")],medianStandings(E.history||E,y).filter(t=>!E.activeOnly||E.active(t.m)),{sort:"rank",dir:1}),{note:"One extra result per scoring week: above median = win, below = loss, equal = tie. H2H results remain. Rank by combined winning percentage, then points scored."});
    if(mode==="random"){
      const quant=(r,p)=>{if(!r.dist)return null;let c=0;return r.dist.find(([,v])=>(c+=v)>=p)?.[0]??r.dist.at(-1)?.[0];};
      body=panel("2,000 random schedules",table("random",[mcol,dec("got","Actual win equivalents"),dec("mean","Average simulated"),{k:"lo",l:"10th percentile",v:r=>quant(r,.1)},{k:"hi",l:"90th percentile",v:r=>quant(r,.9)},rate("atLeast","Chance ≥ actual"),rate("atMost","Chance ≤ actual")],E.simulate(y).filter(t=>!E.activeOnly||E.active(t.m)),{sort:"mean"}),{note:"Each week’s recorded scores stay fixed; opponents are randomly paired. Repeat-opponent constraints, divisions and playoff brackets are not modeled. Ties count as half a win."});
    }
    if(mode==="swap"){
      const rows=swappedStandings(E.history||E,y,a,b)?.filter(t=>!E.activeOnly||E.active(t.m));
      body=rows?panel("Swapped-schedule standings",table("swap",[...common,{k:"sim",l:"New record",v:t=>t.sim?eq(t.sim):null,h:t=>F.rec(t.sim)},rate("pct","New win %"),dec("pf","Points")],rows,{sort:"rank",dir:1}),{note:"Swap the two managers’ slots in every recorded fixture, including games against each other; each retains their own weekly score. Rank by winning percentage, then points."}):empty("Choose distinct managers with complete weekly scores. This swap cannot be calculated.");
    }
    return title("What If?","Replay history without changing anyone’s weekly scores.")+
      `<form class="filters" data-q="whatif">${select("y","Season",yearOptions(E),y)}${select("mode","Scenario",[["median","Add league-median game"],["random","Randomize opponents"],["swap","Swap two schedules"]],mode)}${mode==="swap"?select("a","First manager",options,a)+select("b","Second manager",options,b):""}</form>`+
      (!E.season.get(y).regularDone?`<p class="notice">Provisional results through the last played week.</p>`:"")+body+
      `<p class="note">Counterfactual regular-season results only. These do not change official records or imply who would win a hypothetical playoff bracket. The playoff cutoff uses the historical number of playoff spots and hypothetical rank, not alternate bracket results. Official seed may differ due to league-specific tiebreakers.</p>`+link("seasons/"+y,"Official season");
 };
 return P;
}
