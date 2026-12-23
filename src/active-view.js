// Presentation scope only. The original league engine still includes every
// historical participant, so official standings, trophies, ratings, and
// opponent-adjusted metrics are never recalculated with missing opponents.
import { matchesScope, summarizeAccuracy } from "./lineup-accuracy.js";

export function activeView(E) {
  const active = m => E.activeIds.has(m);
  const involvesActive = g => active(g.a) || active(g.b);
  const manager = new Map([...E.manager].map(([id,m]) => [id, active(id) ? m : {
    id, name:"Former manager", active:false, slug:null, teamNames:[], years:m.years
  }]));
  const teams = E.teams.map(t => active(t.m) ? t : {...t,name:"Team name hidden"});
  const teamOf = new Map(teams.map(t=>[t.s+":"+t.m,t]));
  const history = {...E, manager, teams, teamOf};
  return {
    ...history,
    history,
    activeOnly:true, active, involvesActive,
    managers:E.managers.filter(m=>active(m.id)),
    bySlug:new Map([...E.bySlug].filter(([,m])=>active(m.id))),
    careers:E.careers.filter(c=>active(c.m)),
    teams:teams.filter(t=>active(t.m)),
    sides:E.sides.filter(x=>active(x.m)),
    reg:E.reg.filter(x=>active(x.m)),
    wb:E.wb.filter(x=>active(x.m)),
    awards:E.awards.filter(x=>active(x.m)),
    milestones:E.milestones.filter(x=>active(x.m)),
  };
}

export function activeMoves(M, E) {
  if (!E.activeOnly) return M;
  const trades = M.trades.filter(t=>t.sides.some(x=>E.active(x.m)));
  const rows = M.accuracy.rows.filter(r=>E.active(r.m));
  const accuracy = {...M.accuracy, rows,
    summary(m,y,scope="competitive") {
      return summarizeAccuracy(rows.filter(r=>(!m||r.m===m)&&(!y||r.s===y)&&matchesScope(r.type,scope)));
    }
  };
  return {...M, allTrades:M.trades, trades, manager(m,y) { const x=M.manager(m,y); return {...x,partners:x.partners.filter(([p])=>E.active(p))}; }, adds:M.adds.filter(x=>E.active(x.m)), managers:M.managers.filter(E.active), accuracy};
}
