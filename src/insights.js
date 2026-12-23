// Turns calculated numbers into sentences: season recaps, scouting reports, facts, record watch. Nothing here is written by hand.
import { REG, WB, sum } from "./engine.js";
const f1 = v => v.toFixed(1), f2 = v => v.toFixed(2), pc = v => Math.round(v * 100) + "%", pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, rc = r => `${r.w}-${r.l}${r.t ? "-" + r.t : ""}`;
const nm = (E, m) => E.manager.get(m)?.name || m;

export function facts(E) {
  const out = [], cs = E.careers.filter(c => c.seasons), by = (f, l = cs) => E.maxBy(l, f), say = (t, href) => out.push({ t, href });
  const a = by(c => c.w ?? 0, cs.filter(c => !c.titles)); if (a?.w) say(`${a.name} has the most wins without a championship: ${a.w}.`, "records/d-wins");
  const u = by(c => c.titles, cs.filter(c => c.titles && c.pct < .5)); if (u) say(`${u.name} has ${pl(u.titles, "championship")} and a losing career record of ${rc(u)}.`, `managers/${E.manager.get(u.m).slug}`);
  const p = by(c => c.pct ?? 0, cs.filter(c => c.n >= E.C.minimums.careerGames)); if (p) say(`${p.name} owns the best winning percentage among current managers at ${(p.pct * 100).toFixed(1)}%.`, "records/win-pct");
  const q = cs.filter(c => c.playoffs === 0 && c.seasons > 2)[0]; if (q) say(`${q.name} has played ${pl(q.seasons, "season")} without a playoff appearance.`, "records/d-playoff");
  const l = Math.max(...cs.map(c => c.runnerUps)), ls = cs.filter(c => c.runnerUps === l); if (l > 1) say(`Nobody has lost more finals than ${ls.map(c => c.name).join(" and ")}, with ${l}${ls.length > 1 ? " each" : ""}.`, "records/runner-ups");
  for (const c of cs) c.titleYears.forEach((y, i) => { if (c.titleYears[i + 1] === y + 1) say(`${c.name} won back-to-back championships in ${y} and ${y + 1}.`, "records/y-titles"); });
  const ch = new Set([...E.podium.values()].map(x => x[0])); say(`${ch.size} different managers have won the ${E.podium.size} championships so far.`, "hall");
  if (E.hasGames) { const one = E.reg, r = by(x => x.x, one.filter(x => x.r === "L")), c = E.minBy(one.filter(x => x.r === "W"), x => x.d); say(`${nm(E, r.m)} once scored ${f2(r.x)} and lost, to ${nm(E, r.o)} in week ${r.p} of ${r.s}.`, `matchups/${r.g.id}`); say(`${nm(E, c.m)} beat ${nm(E, c.o)} by ${f2(c.d)} in week ${c.p} of ${c.s}.`, `matchups/${c.g.id}`); }
  return out;
}

export function recordWatch(E, R) {
  const out = [], get = id => R.find(r => r.id === id), add = (m, t, left, href) => out.push({ m, t, left, href }), act = E.careers.filter(c => E.activeIds.has(c.m) && c.seasons);
  const near = (v, step) => step - (v % step);
  for (const c of act) { if (c.w && near(c.w, 25) <= 5) add(c.m, `${near(c.w, 25)} from ${c.w + near(c.w, 25)} career wins`, near(c.w, 25) / 5, "records/wins"); if (c.pf && near(c.pf, 5000) <= 700) add(c.m, `${Math.ceil(near(c.pf, 5000)).toLocaleString("en-US")} points from ${Math.round(c.pf + near(c.pf, 5000)).toLocaleString("en-US")} for a career`, near(c.pf, 5000) / 700, "records/points"); }
  const chase = (id, key, word) => { const r = get(id); if (!r?.available) return; const top = r.rows[0].v; for (const c of act) { const v = c[key] ?? 0; if (v < top && top - v === 1 && v > 0) add(c.m, `1 ${word} from tying the record of ${top}`, .5, "records/" + id); } };
  chase("titles", "titles", "championship"); chase("playoffs", "playoffs", "playoff trip"); chase("scoring-titles", "scoringTitles", "scoring title"); chase("finals", "finals", "final");
  const k = get("k-win"); if (k?.available) for (const r of get("k-active").rows) if (E.activeIds.has(r.m) && k.rows[0].v - r.v <= 3) add(r.m, r.v === k.rows[0].v ? `Shares the record winning streak of ${r.v}` : `${k.rows[0].v - r.v} from the record winning streak of ${k.rows[0].v}`, .2, "records/k-win");
  const y = get("y-playoffs"); if (y?.available) for (const r of y.rows.filter(r => r.active && y.rows[0].v - r.v <= 1)) add(r.m, r.v === y.rows[0].v ? `Riding the record playoff streak: ${r.v} seasons` : `1 season from the record playoff streak of ${y.rows[0].v}`, .4, "records/y-playoffs");
  return out.sort((a, b) => a.left - b.left);
}
export const recentRecords = (E, R) => !E.hasGames ? [] : R.filter(r => ["game", "season", "playoff", "final"].includes(r.cat) && !r.shame).flatMap(r => r.holders.filter(h => h.s === E.currentYear).map(h => ({ r, h, tied: r.holders.length > 1 })));

export const recap = (E, y) => write(E, y).map(t => t.replace(/\.\.$/, ".").replace(/\.\. /g, ". "));
function write(E, y) {
  const s = E.season.get(y), p = E.podium.get(y), rows = E.teams.filter(t => t.s === y), out = []; if (!rows.length) return p ? [`${nm(E, p[0])} won the ${y} championship${p[1] ? ` over ${nm(E, p[1])}` : ""}${p[2] ? `, with ${nm(E, p[2])} third` : ""}.`] : [];
  const top = rows.find(t => t.seed === 1), sc = rows.find(t => t.scoreRank === 1), fin = E.games.find(g => g.s === y && g.round === "Championship");
  if (p) { const t = E.teamOf.get(y + ":" + p[0]), path = E.wb.filter(x => x.s === y && x.m === p[0]).map(x => `${nm(E, x.o)} ${f2(x.x)} to ${f2(x.y)}`); out.push(`${t.name === "Team name hidden" ? nm(E, p[0]) : `${t.name} (${nm(E, p[0])})`} won the title from the #${t.seed} seed after going ${rc(t)} in the regular season${path.length ? `, beating ${path.join(" and then ")}` : ""}.`); if (t.seed > 1 && t.scoreRank > 3) out.push(`It was an unusual champion: only ${t.scoreRank}th in regular-season scoring.`); }
  else out.push(s.regularDone ? "The regular season is over and the playoffs are still being decided." : "This season is still in progress.");
  out.push(`${nm(E, top.m)} ${s.regularDone ? "finished" : "sits"} first in the standings at ${rc(top)}${sc === top ? " and also led the league in scoring" : `, while ${nm(E, sc.m)} led the league in scoring with ${f1(sc.ppg)} a game`}.`);
  const g = E.reg.filter(x => x.s === y); if (g.length) { const hi = E.maxBy(g, x => x.x), bl = E.maxBy(g, x => x.d), lk = E.maxBy(rows, t => t.a.luck), un = E.minBy(rows, t => t.a.luck);
    out.push(`The highest score of the regular season was ${f2(hi.x)} by ${nm(E, hi.m)} in week ${hi.p}. The biggest blowout was ${nm(E, bl.m)} over ${nm(E, bl.o)} by ${f2(bl.d)}.`); out.push(`The schedule was kindest to ${nm(E, lk.m)} (${f1(lk.a.luck)} wins above expected) and hardest on ${nm(E, un.m)} (${f1(Math.abs(un.a.luck))} below).`);
    const w = E.awards.filter(a => a.s === y && a.type === "streak"), u = E.awards.find(a => a.s === y && a.type === "upset"); if (w[0]?.v > 3) out.push(`The longest winning streak was ${w[0].v} games, by ${w.map(a => nm(E, a.m)).join(" and ")}.`); if (u) { const q = E.wb.find(x => x.g.id === u.g && x.m === u.m); out.push(`The biggest playoff upset was #${E.teamOf.get(y + ":" + q.m).seed} ${nm(E, q.m)} over #${E.teamOf.get(y + ":" + q.o).seed} ${nm(E, q.o)}.`); } }
  return out;
}

export const close = (list, k) => list.filter(x => Math.abs(x.d) <= k);
export function scouting(E, m) {
  const c = E.career(m), l = E.reg.filter(x => x.m === m), out = [], say = (t, why) => out.push({ t, why }); if (l.length < 26) return out;
  const peers = E.careers.filter(x => x.n >= 26 && x.idx), rank = (k, d = -1) => [...peers].sort((a, b) => d * (a[k] - b[k])).findIndex(x => x.m === m) + 1;
  if (c.idx >= 103) say("Strong scorer", `Scores ${f1(c.idx - 100)}% more than the league average, ranked ${rank("idx")} of ${peers.length}.`); else if (c.idx <= 97) say("Below-average scorer", `Scores ${f1(100 - c.idx)}% less than the league average.`); else say("Average scorer", `Scoring sits within 3% of the league average.`);
  if (c.doneSeasons >= 4 && c.poRate >= .6) say("Regular contender", `Made the playoffs in ${c.playoffs} of ${c.doneSeasons} seasons.`);
  if (c.pn >= 5 && c.poPct >= .6) say("Wins in the playoffs", `${c.pw}-${c.pl} in championship-bracket games.`); if (c.pn >= 5 && c.poPct <= .35) say("Struggles in the playoffs", `${c.pw}-${c.pl} in championship-bracket games.`);
  const k = E.record(close(l, 10)); if (k.n >= 12 && Math.abs(k.pct - .5) >= .12) say(k.pct > .5 ? "Good in close games" : "Loses the close ones", `${rc(k)} in games decided by 10 points or fewer. Close games are mostly luck, so don't expect this to last.`);
  const cv = rank("cv", 1); if (cv === 1 || cv === 2) say("Steady week to week", `${cv === 1 ? "Lowest" : "Second-lowest"} scoring variation in the league over ${c.weeks} weeks.`); if (cv >= peers.length - 1 && peers.length > 4) say("Boom or bust", `Among the most volatile scorers in the league over ${c.weeks} weeks.`);
  if (Math.abs(c.luck) >= 3) say(c.luck > 0 ? "Helped by the schedule" : "Hurt by the schedule", `${f1(Math.abs(c.luck))} ${c.luck > 0 ? "more" : "fewer"} wins than the scores deserved. That says something about the schedule, not the manager.`);
  return out;
}

export function notes(E, R, g) {                             // why one matchup mattered
  const out = [], recs = R.filter(r => r.cat !== "streak").flatMap(r => r.rows.filter(x => x.g === g.id && x.rank <= 10).slice(0, 1).map(x => ({ r, x })));
  for (const { r, x } of recs.sort((a, b) => a.x.rank - b.x.rank)) out.push({ t: `${x.rank === 1 ? "Record" : "#" + x.rank}: ${r.title.toLowerCase()} (${x.txt})`, href: "records/" + r.id, big: x.rank === 1 });
  for (const m of [g.a, g.b]) { const l = E.sides.filter(x => x.m === m && x.type === g.type && (g.type === REG || g.type === WB)), i = l.findIndex(x => x.g === g); if (i < 1) continue; let k = 0; for (let j = i - 1; j >= 0 && l[j].r === l[i - 1].r; j--) k++; const was = l[i - 1].r, now = l[i].r; if (k >= 3 && was !== now && was !== "T") out.push({ t: `Ended ${nm(E, m)}'s ${k}-game ${was === "W" ? "winning" : "losing"} streak` }); else if (k >= 3 && was === now) out.push({ t: `Extended ${nm(E, m)}'s ${was === "W" ? "winning" : "losing"} streak to ${k + 1}` }); }
  for (const q of E.milestones.filter(q => q.g === g.id)) out.push({ t: `${nm(E, q.m)} reached ${q.v.toLocaleString("en-US")} career ${q.kind === "games" ? "games" : q.kind}`, href: "records/milestones" });
  return out;
}
