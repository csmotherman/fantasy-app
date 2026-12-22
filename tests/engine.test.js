import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build, median, stdev, REG } from "../src/engine.js";
import { buildRecords } from "../src/records.js";
import config from "../config.js";
import { league } from "./fixture.js";
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m || ""} got ${a}, expected ${b}`);
const cfg = { ...config, minimums: { careerGames: 2, seasons: 1, playoffGames: 1, rivalryGames: 1 } };
// The 2021 table in the fixture is reconciled below, so fix its finals to match: Dan beat Cat, Ann beat Bob, Ann beat Dan.
const L = () => { const l = league(); const f = { a: [1, 1, 200, 200, 4], b: [2, 0, 230, 180, 1], c: [1, 1, 215, 205, 2], d: [1, 1, 205, 215, 3], e: [1, 1, 190, 190, 5], f: [0, 2, 160, 210, 6] };
  for (const t of l.teams) if (t.s === 2021) [t.w, t.l, t.pf, t.pa, t.seed] = f[t.m];
  const y = { a: [330, 240], b: [300, 299.99], c: [259.99, 300], d: [250, 300] }; for (const t of l.teams) if (t.s === 2020) [t.pf, t.pa] = y[t.m]; return l; };
const E = build(L(), cfg), R = buildRecords(E), rec = id => R.find(r => r.id === id), side = (m, s, p) => E.reg.find(x => x.m === m && x.s === s && x.p === p);

test("helpers", () => { assert.equal(median([3, 1, 2, 10]), 2.5); near(stdev([2, 4, 4, 4, 5, 5, 7, 9]), 2); });
test("the fixture reconciles: records, points, wins equal losses", () => { const v = E.validate(); assert.deepEqual(v.issues, []); assert.deepEqual(v.warn, []); });
test("validation catches bad data", () => {
  const l = L(); l.teams[0].w = 9; l.games.push({ ...l.games[0] }); l.games[1].b = "zzz"; const t = build(l, cfg).validate().issues.map(i => i.t).join("|"); assert.match(t, /official standings/); assert.match(t, /Duplicate/); assert.match(t, /Unknown manager/);
  const w = L(); w.games.find(g => g.weeks).weeks[0][1] = 1; assert.match(build(w, cfg).validate().issues[0].t, /add up/); const p = L(); p.verified = { podium: { 2020: ["a"] } }; assert.match(build(p, cfg).validate().issues[0].t, /top three/); });
test("all-play and expected wins by hand", () => {
  // 2020 week 1: Ann 110, Bob 100, Cat 90, Dan 90. Cat beats nobody, ties one of three opponents.
  const c = side("c", 2020, 1); assert.deepEqual([c.apw, c.apt, c.apl], [0, 1, 2]); near(c.xw, .5 / 3); near(side("b", 2020, 1).xw, 2 / 3); assert.equal(side("a", 2020, 1).high, true); assert.equal(c.low, true); near(c.avg, 97.5); near(c.med, 95); });
test("expected wins add up to half a win per team per week, across league sizes", () => { for (const s of [2020, 2021, 2022]) { const l = E.reg.filter(x => x.s === s); near(l.reduce((a, x) => a + x.xw, 0), l.length / 2); } });
test("luck is wins plus half ties minus expected wins, and nets to zero", () => { const a = E.teamOf.get("2020:c").a; near(a.luck, .5 - a.xw, "Cat"); near(E.teams.filter(t => t.s === 2020).reduce((x, t) => x + t.a.luck, 0), 0); });
test("career totals", () => { const c = E.career("a"); assert.deepEqual([c.w, c.l, c.t, c.n, c.seasons], [5, 1, 0, 6, 3]); near(c.pf, 630); near(c.pct, 5 / 6); assert.equal(E.career("c").t, 1); near(E.career("c").pct, 2.5 / 6); });
test("a doubleheader does not double-count a score", () => { const l = L(); l.games.push({ id: "x", s: 2022, p: 1, type: "REG", a: "a", b: "f", as: 100, bs: 80 }); const e = build(l, cfg), x = e.aggregate(e.reg.filter(q => q.s === 2022 && q.m === "a")); assert.equal(x.n, 2); near(x.pf, 100); assert.equal(x.apw, 3); assert.equal(x.weeks, 1); });
test("a team name change keeps one identity", () => { assert.deepEqual(new Set(E.manager.get("a").teamNames), new Set(["Aces", "Aces 2"])); assert.equal(E.career("a").seasons, 3); });
test("bracket rounds are read from the data", () => { assert.equal(E.games.find(g => g.s === 2020 && g.type === "WB").round, "Championship"); assert.deepEqual(E.games.filter(g => g.s === 2021 && g.type === "WB").map(g => g.round), ["Semifinal", "Semifinal", "Championship"]); });
test("champions, finals and third place", () => { assert.deepEqual(E.podium.get(2020).slice(0, 2), ["b", "a"]); assert.deepEqual(E.podium.get(2021), ["a", "d", "b"]); const c = E.career("a"); assert.deepEqual([c.titles, c.runnerUps, c.finals, c.playoffs], [1, 1, 2, 2]); });
test("a season in progress has no champion and no playoff credit", () => { assert.equal(E.podium.has(2022), false); assert.equal(E.teamOf.get("2022:a").playoffs, false); assert.equal(E.career("a").doneSeasons, 2); near(E.career("a").poRate, 1); });
test("unfinished games never count", () => { assert.equal(E.upcoming.length, 1); assert.equal(E.games.some(g => g.as === 0), false); assert.equal(E.career("a").n, 6); });
test("places outside the bracket follow the regular season", () => { assert.equal(E.teamOf.get("2021:e").place, 5); assert.equal(E.teamOf.get("2021:f").place, 6); assert.equal(E.teamOf.get("2021:f").last, true); assert.equal(E.teamOf.get("2020:c").place, 3); });
test("consolation games stay out of records and head-to-head", () => { assert.equal(rec("g-high").rows[0].v, 120); assert.equal(E.h2h("c", "d").n, 4); assert.equal(E.career("c").pn, 1); });
test("two-week rounds are kept apart from single weeks", () => { assert.equal(rec("p-week").rows[0].v, 130); assert.equal(rec("p-round-2").rows[0].v, 220); assert.equal(rec("p-round-1").rows[0].v, 130); near(E.career("b").poPpg, (220 + 90) / 3); });
test("ties share a record", () => { const h = rec("g-high").holders; assert.equal(h.length, 2); assert.deepEqual(h.map(r => r.m).sort(), ["a", "b"]); });
test("records use full precision", () => { const r = rec("g-close").rows[0]; near(r.v, .01); assert.equal(r.m, "b"); });
test("streaks cross seasons and stop at a loss", () => { assert.equal(rec("k-win").rows[0].v, 4); assert.equal(rec("k-win").rows[0].m, "b"); assert.equal(E.best(E.runs(E.reg.filter(x => x.m === "a"), x => x.r === "W")).n, 3); });
test("a tie ends a winning streak but not an unbeaten one", () => { const l = E.reg.filter(x => x.m === "c" || x.m === "d"); assert.equal(l.find(x => x.r === "T").r, "T"); assert.equal(rec("k-unbeaten").rows.some(r => r.v >= 3), true); });
test("a season away ends season streaks", () => { assert.deepEqual(E.seasonRuns("f", () => true).map(r => [r.from, r.to]), [[2021, 2022]]); const l = L(); l.seasons.push({ year: 2023, size: 4, status: "complete", playoffTeams: 2 }); l.teams.push({ s: 2023, m: "d", name: "Dogs", w: 0, l: 0, t: 0, pf: 0, pa: 0, seed: 1 }); assert.equal(build(l, cfg).seasonRuns("d", () => true).length, 2); });
test("former managers stay in history", () => { assert.equal(E.manager.get("e").active, false); assert.ok(rec("games").rows.some(r => r.m === "e")); });
test("minimum samples apply", () => { const strict = buildRecords(build(L(), { ...config, minimums: { ...config.minimums, careerGames: 5 } })).find(r => r.id === "win-pct"); assert.ok(strict.rows.every(r => r.m !== "e")); assert.match(strict.min, /5/); });
test("playoff rate uses completed regular seasons", () => near(E.career("c").poRate, .5));
test("awards", () => { const w = (t, s) => E.awards.filter(a => a.type === t && a.s === s).map(a => a.m); assert.deepEqual(w("regTitle", 2020), ["a"]); assert.deepEqual(w("scoring", 2021), ["b"]); assert.deepEqual(w("title", 2021), ["a"]); assert.deepEqual(w("title", 2022), []); assert.equal(E.career("a").triple, 0); });
test("original legacy formula is unchanged", () => { const c = { titles: 2, runnerUps: 2, thirds: 1, playoffs: 7, scoringTitles: 3, lasts: 0, w: 72, l: 43 }; near(E.legacy(c, "v1").total, 69.25); near(E.legacy({ ...c, regTitles: 1 }, "v2").total, 73.25); });
test("ratings only use earlier results", () => { const a = E.elo().log, l = L(); l.games = l.games.filter(g => g.s < 2022); const b = build(l, cfg).elo().log; b.forEach((x, i) => near(x.e, a[i].e)); near(a[0].e, .5); });
test("head to head mirrors", () => { const x = E.h2h("a", "b"), y = E.h2h("b", "a"); assert.deepEqual([x.w, x.l, x.t], [y.l, y.w, y.t]); assert.equal(x.n, 5); });
test("careers can be limited to chosen seasons", () => { const c = E.career("a", new Set([2021])); assert.deepEqual([c.w, c.l, c.titles, c.runnerUps], [1, 1, 1, 0]); });
test("corrected scores flow through", () => { const l = L(); l.games[0].as = 150; assert.equal(buildRecords(build(l, cfg)).find(r => r.id === "g-high").rows[0].v, 150); });
test("simulation is repeatable and centred on expected wins", () => { const a = E.simulate(2020, 3000), b = E.simulate(2020, 3000); assert.deepEqual(a, b); for (const r of a) assert.ok(Math.abs(r.mean - E.teamOf.get("2020:" + r.m).a.xw) < .08); });
test("missing data is unavailable, not zero", () => { const l = L(); l.games = []; l.teams = []; const e = build(l, cfg), r = buildRecords(e); assert.equal(r.find(x => x.id === "g-high").available, false); assert.ok(r.find(x => x.id === "g-high").need); assert.equal(e.career("a").ppg, undefined); });
test("the live data file loads and has nothing invented", () => { const raw = JSON.parse(readFileSync(new URL("../data/league.json", import.meta.url))), e = build(raw, config); assert.deepEqual(e.validate().issues, []); assert.ok(!raw.sample); assert.equal(e.podium.get(2025)?.[0], "carter-s"); buildRecords(e); });
