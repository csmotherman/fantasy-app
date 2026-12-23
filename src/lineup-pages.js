import { F, esc, name, mgr, yr, title, panel, kv, table, opt, gm, ord } from "./ui.js";
import { scopes, matchesScope } from "./lineup-accuracy.js";

export const ACC_NOTE = "Hindsight, not a prediction: correct starts are players in the highest-scoring legal lineup from that week's roster, divided by the number of players that lineup starts. A fillable empty slot counts as a miss. Ties favor actual starters. FLEX and historical lineup sizes are respected; IR is excluded. Eligibility uses ESPN's archived positions and actual lineup slots, not a historical list of every eligible position. Only finalized weeks with verifiable scores are measured.";
export const accuracyStats = a => kv([
  ["Start accuracy", F.p(a.rate), a.opportunities ? `${a.correct} / ${a.opportunities} correct` : "No verified lineups"],
  ["Missed starts", F.n(a.missed), a.empty ? `${a.empty} actual slots left empty` : ""],
  ["Points left on bench", F.d1(a.leftPerWeek), "per measured week"],
  ["Lineup efficiency", F.p(a.efficiency), "actual points / optimal points"],
  ["Perfect lineups", F.n(a.perfect), `${a.weeks} measured weeks`],
  ["Coverage", `${a.weeks} / ${a.expected}`, "recorded final weeks"]
]);
const cols = [
  {k:"rate",l:"Start accuracy",h:x=>F.p(x.rate),d:"Correct starts divided by optimal lineup starts; ties favor actual starters."},
  {k:"correct",l:"Correct / possible",v:x=>x.correct,h:x=>`${F.n(x.correct)} / ${F.n(x.opportunities)}`},
  {k:"missed",l:"Missed starts"},
  {k:"weeks",l:"Weeks measured",h:x=>`${x.weeks} / ${x.expected}`},
  {k:"perfect",l:"Perfect weeks"},
  {k:"leftPerWeek",l:"Missed points / week",asc:1,h:x=>F.d2(x.leftPerWeek)},
  {k:"efficiency",l:"Points efficiency",h:x=>F.p(x.efficiency)},
  {k:"left",l:"Total missed points",asc:1,h:x=>F.d2(x.left),off:true},
  {k:"empty",l:"Empty starter slots",asc:1,off:true}
];
const options = (y,scope,years) => `<form class="filters" data-q="lineups"><label>Season <select name="y">${opt([["","All seasons"],...years.map(y=>[y,y])],y||"")}</select></label><label>Games <select name="scope">${opt(scopes,scope)}</select></label></form>`;
const scopeName = scope => scopes.find(([s])=>s===scope)?.[1] || scopes[0][1];
const scopeOf = q => scopes.some(([s])=>s===q.get("scope")) ? q.get("scope") : "competitive";

export function lineupPages(E, need) {
  const teamLink = (y,m,w) => `#teams/${y}/${E.manager.get(m)?.slug}${w ? "?w="+w : ""}`;
  const profileLink = m => `#managers/${E.manager.get(m)?.slug}/start-sit`;
  const byRank = rows => rows.sort((a,b)=>b.rate-a.rate||b.weeks-a.weeks||name(a.m).localeCompare(name(b.m))).map((row,i,list)=>({...row,rank:list.findIndex(r=>r.rate===row.rate)+1}));
  const byManager = (mv,y,scope) => byRank(mv.managers.map(m=>({m,...mv.accuracy.summary(m,y,scope)})).filter(x=>x.rate!=null));
  const leaderboard = (mv,y,scope,id) => {
    const list = byManager(mv,y,scope), summary = mv.accuracy.summary(null,y,scope);
    return !list.length ? "<p>No verified lineups for this selection.</p>" : panel("Manager leaderboard",table(id,[{k:"rank",l:"Rank",asc:1},{k:"m",l:"Manager",v:x=>name(x.m),h:x=>`<a href="${y ? teamLink(y,x.m) : profileLink(x.m)}">${esc(name(x.m))}</a>`,asc:1},...cols],list,{sort:"rank",dir:1,label:"Start/sit accuracy",text:x=>name(x.m)}),{note:`League average: ${F.p(summary.rate)} across ${F.n(summary.weeks)} measured manager-weeks of ${F.n(summary.expected)}. Sorted by accuracy; compare weeks measured before judging short careers.`});
  };
  const page = (_,__,q) => need(mv=>{
    const y = mv.years.includes(+q.get("y")) ? +q.get("y") : null, scope = scopeOf(q), list=byManager(mv,y,scope);
    const lead = list[0], low = [...list].sort((a,b)=>a.leftPerWeek-b.leftPerWeek)[0], perfect = [...list].sort((a,b)=>b.perfect-a.perfect)[0];
    return title("Start/sit accuracy","How often each manager started the best available players.") + options(y,scope,[...mv.years].reverse()) +
      (lead ? panel("At a glance",kv([["Highest accuracy",F.p(lead.rate),mgr(lead.m)+" · "+lead.weeks+" weeks"],["Fewest missed points / week",F.d2(low.leftPerWeek),mgr(low.m)],["Most perfect lineups",F.n(perfect.perfect),mgr(perfect.m)]])) : "") +
      leaderboard(mv,y,scope,"start-accuracy") + panel("How it works",`<p>${ACC_NOTE}</p><p>Example: 7 actual starters are in the best 9-player lineup, so accuracy is 7/9 = 77.8%. A perfect lineup has no points left on the bench. Points efficiency measures the magnitude of the mistakes, not just their number. The default excludes third-place and consolation games, when eliminated managers may stop managing their teams.</p>`);
  });
  const weekly = (mv,m,y,scope) => {
    const rows=mv.accuracy.rows.filter(r=>r.m===m&&(!y||r.s===y)&&matchesScope(r.type,scope)).map(r=>({...r,...(r.result||{ rate:null,left:null,correct:null,opportunities:null,points:null,optimal:null })}));
    const playerList = ids => ids?.length ? ids.map(p=>esc(mv.players.get(p)?.name||"Unknown player")).join(", ") : "–";
    return panel("Weekly decisions",table("start-weeks-"+(y||"career"),[
      {k:"s",l:"Season",h:x=>yr(x.s)},
      {k:"w",l:"Week",asc:1,h:x=>`<a href="${teamLink(x.s,m,x.w)}">Week ${x.w}</a>`},
      {k:"rate",l:"Accuracy",h:x=>F.p(x.rate)},
      {k:"correct",l:"Correct / possible",h:x=>x.result?`${x.correct} / ${x.opportunities}`:"–"},
      {k:"left",l:"Missed points",h:x=>F.d2(x.left)},
      {k:"sit",l:"Should have sat",v:x=>playerList(x.result?.sit),h:x=>playerList(x.result?.sit),asc:1},
      {k:"start",l:"Should have started",v:x=>playerList(x.result?.start),h:x=>playerList(x.result?.start),asc:1},
      {k:"points",l:"Actual points",h:x=>F.d2(x.points)},
      {k:"optimal",l:"Optimal points",h:x=>F.d2(x.optimal)},
      {k:"game",l:"Matchup",h:x=>gm(x.game,"Details")}
    ],rows,{sort:"s",size:15,label:"Weekly decisions"}),{note:"Select a week to view the actual roster and highlighted changes. An equally optimal lineup may have other interchangeable players."});
  };
  const forManager = m => need(mv=>{
    const a=mv.accuracy.summary(m), yrs=mv.years.map(s=>({s,...mv.accuracy.summary(m,s)})).filter(x=>x.expected);
    const rank=byManager(mv,null,"competitive").find(x=>x.m===m)?.rank;
    return panel("Career start/sit accuracy",accuracyStats(a)+(rank?`<p>League rank: <a href="#lineups">${ord(rank)}</a> · ${scopeName("competitive")}</p>`:""),{note:ACC_NOTE,more:"lineups",moreText:"League leaderboard"}) +
      panel("Season by season",table("start-years",[{k:"s",l:"Season",h:x=>`<a href="${teamLink(x.s,m)}">${x.s}</a>`},...cols],yrs,{sort:"s",label:"Start/sit accuracy by season"})) +
      weekly(mv,m,null,"competitive");
  });
  const forSeason = y => need(mv=>leaderboard(mv,y,"competitive","start-leader-season-"+y)+`<p><a href="#lineups?y=${y}">Change game scope or compare all seasons</a></p><p class="note">${ACC_NOTE}</p>`);
  const forTeam = (mv,m,y) => panel("Season start/sit accuracy",accuracyStats(mv.accuracy.summary(m,y)),{note:scopeName("competitive")+". Open any week below to see the suggested lineup changes.",more:`managers/${E.manager.get(m)?.slug}/start-sit`,moreText:"Career accuracy"});
  return { page,forManager,forSeason,forTeam };
}
