// Post-game start/sit accuracy — based only on the manager's recorded weekly roster.
const POS = { 0: "QB", 2: "RB", 4: "WR", 6: "TE", 16: "D/ST", 17: "K" };
const FLEX = new Set(["RB", "WR", "TE"]);
const BENCH = 20, IR = 21;
const cents = n => Math.round(n * 100);
const eligible = (p, slot) => { const position = POS[p.slot] || p.pos; return p.slot === slot || (slot === 23 ? FLEX.has(position) : POS[slot] === position); };

// Dynamic programming over slot *counts*, not named slots: repeated RB/WR/FLEX
// spots are interchangeable. Optimize fantasy points first, then retain as many
// actual starters as possible so equal-scoring choices do not count as mistakes.
export function auditLineup(roster, slotCounts, officialPoints) {
  const slots = Object.entries(slotCounts || {}).filter(([s, n]) => ![BENCH, IR].includes(+s) && n > 0).map(([s, n]) => ({ s: +s, n }));
  if (!slots.length || slots.some(({ s, n }) => (!(s in POS) && s !== 23) || !Number.isInteger(n))) return null;
  const actual = roster.filter(p => ![BENCH, IR].includes(p.slot));
  const pool = roster.filter(p => p.slot !== IR && !(p.slot === BENCH && p.name === "Reserved Player" && p.x === 0));
  if (!pool.length || pool.some(p => !Number.isFinite(p.x) || (!p.pos && p.slot === BENCH)) || new Set(pool.map(p => p.p)).size !== pool.length) return null;
  if (actual.some(p => !slots.some(({ s }) => s === p.slot)) || slots.some(({ s,n }) => actual.filter(p => p.slot === s).length > n)) return null;
  const total = actual.reduce((n,p) => n + cents(p.x), 0);
  if (!Number.isFinite(officialPoints) || Math.abs(total - cents(officialPoints)) > 6) return null;
  let size = 1;
  for (const slot of slots) { slot.stride = size; size *= slot.n + 1; }
  if (size > 10000) return null; // unsupported league configuration
  const full = slots.reduce((n,s) => n + s.n, 0);
  let dp = new Array(size).fill(null);
  dp[0] = { points: 0, correct: 0, count: 0, picked: [] };
  const better = (a,b) => !b || a.points > b.points || (a.points === b.points && (a.correct > b.correct || (a.correct === b.correct && a.count > b.count)));
  for (const p of pool) {
    const prior = dp; dp = prior.slice();
    const allowed = slots.filter(({ s }) => eligible(p,s));
    for (let state = 0; state < size; state++) {
      const prev = prior[state]; if (!prev) continue;
      for (const { stride, n } of allowed) {
        if (Math.floor(state / stride) % (n + 1) === n) continue;
        const at = state + stride;
        const next = { points: prev.points + cents(p.x), correct: prev.correct + (p.slot !== BENCH ? 1 : 0), count: prev.count + 1 };
        if (better(next, dp[at])) dp[at] = { ...next, picked: [...prev.picked, p.p] };
      }
    }
  }
  // A full actual lineup must be compared to another full lineup, including
  // negative scoring players. If the manager left slots open, don't require
  // filling them with negative points; permit at most as many vacancies as real.
  let best = null;
  for (const v of dp) if (v && v.count >= actual.length && better(v,best)) best = v;
  if (!best || !best.count) return null;
  const selected = new Set(best.picked);
  return { correct: best.correct, starts: actual.length, opportunities: best.count, missed: best.count - best.correct, rate: best.correct / best.count, points: total / 100, optimal: best.points / 100, left: (best.points - total) / 100, empty: full - actual.length, perfect: best.points === total, sit: actual.filter(p=>!selected.has(p.p)).map(p=>p.p), start: pool.filter(p=>p.slot===BENCH&&selected.has(p.p)).map(p=>p.p) };
}

export const scopes = [["competitive","Regular season + championship bracket"],["regular","Regular season"],["playoffs","Championship bracket"],["all","All games (including consolation)"]];
export const matchesScope = (type, scope) => scope === "all" || (scope === "regular" ? type === "REG" : scope === "playoffs" ? type === "WB" : type === "REG" || type === "WB");

export function buildLineupAccuracy(raw, E) {
  const rows = [], byWeek = new Map();
  for (const side of E?.sides || []) for (const w of side.weeks || []) {
    // E.sides only contains final games. Multi-week matchups need a real
    // per-week breakdown, not a fabricated split of the combined score.
    if (side.g.len > 1 && side.weeks.length !== side.g.len) continue;
    const { s, m, type } = side, key = `${s}:${m}:${w.w}`;
    if (byWeek.has(key)) continue;
    const season = raw.seasons[s], lineup = season?.lineups[m]?.[w.w];
    let result = null;
    if (lineup?.length && lineup.length % 3 === 0) {
      const roster = [];
      for (let i=0;i<lineup.length;i+=3) {
        const [p,slot,x] = lineup.slice(i,i+3), [name,pos] = raw.players[p] || [];
        roster.push({p,slot,x,name,pos});
      }
      result = auditLineup(roster, season.slots, w.x);
    }
    const row = { s,m,w:w.w,type,game:side.g.id,result };
    rows.push(row); byWeek.set(key,row);
  }
  function summary(m, y, scope="competitive") {
    const list = rows.filter(r => (!m || r.m === m) && (!y || r.s === y) && matchesScope(r.type,scope));
    return summarizeAccuracy(list);
  }
  return { rows, byWeek, summary };
}

export function summarizeAccuracy(rows) {
  const measured = rows.filter(r=>r.result);
  const sum = key => measured.reduce((total,r)=>total+r.result[key],0);
  const starts = sum("starts"), opportunities = sum("opportunities"), correct = sum("correct"), points = sum("points"), optimal = sum("optimal");
  return { weeks: measured.length, expected: rows.length, starts, opportunities, correct, missed: opportunities-correct, rate: opportunities ? correct/opportunities : null, perfect: measured.filter(r=>r.result.perfect).length, left: sum("left"), leftPerWeek: measured.length ? sum("left")/measured.length : null, empty: sum("empty"), points, optimal, efficiency: optimal > 0 ? points/optimal : null };
}
