import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { build } from "../src/engine.js"; import { buildRecords } from "../src/records.js"; import { pages } from "../src/pages.js"; import { clearTables, setEngine } from "../src/ui.js"; import { buildMoves, setLineup } from "../src/moves.js"; import config from "../config.js";
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
// Week by week: [player, started, points]. a trades 1 to b for 2 in week 2; b flips 1 to c in week 3; c picked up 3 in week 1.
const toy = () => ({ schema: 1, refreshed: "2026-01-01", players: { 1: ["One", "RB"], 2: ["Two", "WR"], 3: ["Three", "QB"] }, seasons: { 2025: { final: true, official: { trades: 2, adds: 1 }, slots: { 2: 1, 4: 1, 0: 1 }, adds: [[1, "2025-09-01", "c", 3, "W"]],
  trades: [{ id: "2025-x", w: 2, d: "2025-09-10", m: ["a", "b"], items: [[1, "a", "b"], [2, "b", "a"]], src: "espn" }, { id: "2025-y", w: 3, d: "2025-09-17", m: ["b"], items: [] }],
  lineups: { a: { 1: [1, 2, 10], 2: [2, 2, 5], 3: [2, 20, 7] }, b: { 1: [2, 2, 4], 2: [1, 20, 20], 3: [] }, c: { 1: [3, 2, 9], 2: [3, 20, 8], 3: [1, 2, 30] } } } } });
test("a trade is judged by the lineup, so three for one can win", () => {
  // a gives up two backups and a decent RB for a star RB; his bench back fills the other spot.
  const P = { 1: ["Star", "RB"], 2: ["Decent", "RB"], 3: ["Backup", "WR"], 4: ["Spare", "WR"], 5: ["Kept", "WR"] }, wk = (...l) => l.flat();
  const M = buildMoves({ schema: 1, refreshed: "x", players: P, seasons: { 2025: { final: true, official: {}, slots: { 2: 1, 4: 1 }, adds: [], trades: [{ id: "2025-z", w: 2, d: "2025-09-10", m: ["a", "b"], items: [[1, "b", "a"], [2, "a", "b"], [3, "a", "b"], [4, "a", "b"]] }],
    lineups: { a: { 1: wk([2, 2, 10], [5, 2, 9], [3, 20, 5], [4, 20, 5]), 2: wk([1, 2, 25], [5, 2, 9]), 3: wk([1, 2, 25], [5, 2, 9]) }, b: { 1: wk([1, 2, 25]), 2: wk([2, 2, 10], [3, 2, 5], [4, 20, 5]), 3: wk([2, 2, 10], [3, 2, 5], [4, 20, 5]) } } } } });
  const t = M.trades[0]; assert.equal(t.sides[0].m, "a"); near(t.sides[0].gain, 30); near(t.sides[1].gain, -20); assert.deepEqual(t.sides[0].weeks[0].out.map(q => q[0]), [2]); assert.equal(M.manager("a").helped, 1); assert.equal(M.manager("b").hurt, 1);
});
test("a flip adds what the player turned into, by his share of the deal", () => {
  // a gets 1 for 2 in week 1, then sends 1 (avg 10) and 4 (avg 10) to c for 3 in week 2. b and c hold what they get.
  const P = { 1: ["One", "RB"], 2: ["Two", "RB"], 3: ["Three", "RB"], 4: ["Four", "WR"] };
  const M = buildMoves({ schema: 2, refreshed: "x", players: P, seasons: { 2025: { final: true, official: {}, slots: { 2: 1 }, adds: [], trades: [{ id: "2025-a", w: 1, d: "2025-09-01", m: ["a", "b"], items: [[1, "b", "a"], [2, "a", "b"]] }, { id: "2025-b", w: 2, d: "2025-09-10", m: ["a", "c"], items: [[1, "a", "c"], [4, "a", "c"], [3, "c", "a"]] }],
    lineups: { a: { 1: [1, 2, 10, 4, 20, 10], 2: [3, 2, 30] }, b: { 1: [2, 2, 4], 2: [2, 2, 4] }, c: { 1: [3, 2, 30], 2: [1, 2, 10, 4, 20, 10] } } } } });
  const x = M.trades[0].sides.find(q => q.m === "a"), z = M.trades[1].sides.find(q => q.m === "a");
  near(z.gain, 20); near(x.alone, 12); // 10 against 4, both weeks assert.equal(x.steps.length, 1); near(x.steps[0].share, .5); near(x.gain, 22); near(M.trades[0].sides.find(q => q.m === "b").gain, -12);
});
test("lineups respect the league's spots", () => { const pos = p => ({ 1: "RB", 2: "RB", 3: "RB", 4: "QB", 5: "QB" })[p]; assert.deepEqual(setLineup([1, 2, 3, 4, 5].map(p => ({ p, w: p })), { 0: 1, 2: 1, 23: 1 }, pos).map(q => q.p).sort(), [2, 3, 5]); });
test("a pickup counts only starts for that manager", () => { const [x] = buildMoves(toy()).adds; near(x.pts, 9); assert.equal(x.starts, 1); assert.equal(x.weeks, 2); });
test("a trade without listed players is kept but never scored", () => { const M = buildMoves(toy()), t = M.trades[1]; assert.equal(t.known, false); assert.equal(t.gap, null); assert.equal(M.manager("b").nt, 2); });
const file = new URL("../data/moves.json", import.meta.url);
test("saved moves match ESPN's trade counts and only name league managers", () => {
  const raw = JSON.parse(fs.readFileSync(file)), E = build(JSON.parse(fs.readFileSync(new URL("../data/league.json", import.meta.url))), config), ids = new Set(E.managers.map(m => m.id));
  for (const [y, s] of Object.entries(raw.seasons)) { assert.equal(s.trades.length, s.official.trades, y); for (const t of s.trades) for (const m of t.m) assert.ok(ids.has(m)); for (const a of s.adds) assert.ok(ids.has(a[2])); for (const t of s.trades) for (const [p] of t.items) assert.ok(raw.players[p]); }
  assert.ok(!/memberId|DECLINE|PROPOSAL|\{[0-9A-F]{8}-/.test(fs.readFileSync(file, "utf8")));
});
test("weekly starters add up to the official scores", () => {
  const raw = JSON.parse(fs.readFileSync(file)), E = build(JSON.parse(fs.readFileSync(new URL("../data/league.json", import.meta.url))), config); let n = 0, off = [];
  for (const g of E.games.filter(g => g.type === "REG")) for (const [m, x] of [[g.a, g.as], [g.b, g.bs]]) { const l = raw.seasons[g.s]?.lineups[m]?.[g.p]; if (!l) continue; let t = 0; for (let i = 0; i < l.length; i += 3) if (![20, 21].includes(l[i + 1])) t += l[i + 2]; n++; if (Math.abs(t - x) > .06) off.push([g.s, g.p, m, x, +t.toFixed(2)]); }
  console.log(`Compared ${n} lineups with official scores, ${off.length} differ`, JSON.stringify(off.slice(0, 8))); assert.ok(n > 1000); assert.ok(off.length / n < .02);
});
test("pages show a loading message first, then the moves", () => {
  const E = build(JSON.parse(fs.readFileSync(new URL("../data/league.json", import.meta.url))), config); setEngine(E); const P = pages(E, buildRecords(E)), show = h => { clearTables(); const [path, q = ""] = h.split("?"), [p, a, b] = path.split("/"); return P[p](a, b, new URLSearchParams(q)); };
  let asked = 0; E.loadMoves = () => asked++; assert.match(show("moves"), /Loading/); assert.equal(asked, 1); E.moves = buildMoves(JSON.parse(fs.readFileSync(file)), E);
  for (const t of E.moves.trades) { const x = show("moves/trade/" + t.id); assert.ok(x.includes("<h1") && !/NaN|undefined|\[object/.test(x), t.id); }
  for (const h of ["moves", "moves?m=carter-s&o=preston-h", "moves?q=mccaffrey&sort=gap", "moves?y=2019&n=200", "moves?q=zzz", "moves/pickups", "moves/pickups?y=2024", "moves/managers", "managers/carter-s/moves", "managers/jay-m/moves", "seasons/2018/moves", "seasons/2026/moves", "rivalries/carter-s/preston-h", "rivalries/jay-m/aiden-m", "coverage"]) { const x = show(h); assert.ok(x.includes("<h1"), h); assert.ok(!/NaN|undefined|\[object/.test(x), h); }
  assert.equal(show("moves/nope"), null);
});
test("without a trade's players on the roster, nothing else about the lineup changes", () => {
  const E = build(JSON.parse(fs.readFileSync(new URL("../data/league.json", import.meta.url))), config), M = buildMoves(JSON.parse(fs.readFileSync(file)), E); let n = 0;
  for (const t of M.trades.filter(t => t.known)) { const ids = new Set(t.sides.flatMap(x => x.got.map(g => g.p))); for (const x of t.sides) for (const w of x.weeks) if (![...w.inn, ...w.out].some(q => ids.has(q[0]))) { n++; near(w.own, 0); } } assert.ok(n > 50);
});
test("getting a player back later doesn't hide what giving him up cost", () => {
  const M = buildMoves({ schema: 1, refreshed: "x", players: { 1: ["Star", "RB"], 2: ["Other", "RB"] }, seasons: { 2025: { final: true, official: {}, slots: { 2: 1 }, adds: [], trades: [{ id: "2025-q", w: 2, d: "2025-09-10", m: ["a", "b"], items: [[1, "a", "b"], [2, "b", "a"]] }],
    lineups: { a: { 1: [1, 2, 20], 2: [2, 2, 10], 3: [1, 2, 20, 2, 20, 10] }, b: { 1: [2, 2, 10], 2: [1, 2, 20], 3: [] } } } } });
  for (const x of M.trades[0].sides) assert.deepEqual(x.weeks.map(w => w.d), x.m === "a" ? [-10, -10] : [10, 10]);
});
test("every team page opens, and its roster adds up to the season's points", () => {
  const E = build(JSON.parse(fs.readFileSync(new URL("../data/league.json", import.meta.url))), config); setEngine(E); E.moves = buildMoves(JSON.parse(fs.readFileSync(file)), E); const P = pages(E, buildRecords(E));
  for (const t of E.teams) { clearTables(); const x = P.teams(String(t.s), E.manager.get(t.m).slug, new URLSearchParams("w=3")); assert.ok(x.includes("<h1") && x.includes("Week 3 lineup") && !/NaN|undefined|\[object|Unknown player/.test(x), t.s + t.m);
    const r = E.moves.roster(t.s, t.m), reg = r.players.reduce((a, p) => a + [...p.by].filter(([w, z]) => z.st && w <= E.season.get(t.s).regWeeks).reduce((b, [, z]) => b + z.x, 0), 0); assert.ok(Math.abs(reg - t.pf) < .3, `${t.s} ${t.m} ${reg} ${t.pf}`); }
  assert.equal(P.teams("2018", "noah-f", new URLSearchParams()), null);
});
