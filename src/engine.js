// The statistics engine. Every number on the site comes from here; pages only format it.
// Pure functions, no browser APIs, so the same file runs in the tests.
export const REG = "REG", WB = "WB", THIRD = "3P", CONS = "CONS";   // regular season, championship bracket, third-place game, consolation

export const sum = a => a.reduce((x, y) => x + y, 0);
export const mean = a => a.length ? sum(a) / a.length : null;
export const quantile = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, l = Math.floor(i); return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l); };
export const median = a => quantile(a, .5);
export const stdev = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(sum(a.map(v => (v - m) ** 2)) / a.length); };
const r6 = v => v === null ? null : Math.round(v * 1e6) / 1e6;
const maxBy = (a, f) => a.reduce((x, y) => x === null || f(y) > f(x) ? y : x, null);
const minBy = (a, f) => maxBy(a, y => -f(y));
const group = (a, f) => { const m = new Map(); for (const x of a) { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } return m; };
export const slug = n => n.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function build(raw, config) {
  const C = config, L = raw;
  // Historical title-only seasons never invent standings or games, and yield to imported seasons.
  const manual = (C.historicalChampions || []).filter(h => h.year < L.year && L.managers.some(m => m.id === h.champion) && !L.seasons.some(s => s.year === h.year)).map(h => ({ year: h.year, status: "complete", podium: [h.champion], championOnly: true, source: h.source }));
  const seasons = [...L.seasons, ...manual].map(s => ({ ...s, complete: s.status === "complete" })).sort((a, b) => a.year - b.year);
  const season = new Map(seasons.map(s => [s.year, s]));
  const currentYear = L.year;
  const names = new Map(L.managers.map(m => [m.id, m]));
  const hasGames = (L.games || []).length > 0;

  /* ---------- Games ---------- */
  const games = (L.games || []).map(g => {
    const len = g.len || g.weeks?.length || 1;
    const win = g.win || (g.as > g.bs ? "a" : g.bs > g.as ? "b" : "t");
    return { ...g, len, win, margin: r6(Math.abs(g.as - g.bs)) };
  }).filter(g => g.done !== false).sort((x, y) => x.s - y.s || x.p - y.p || (x.id < y.id ? -1 : 1));
  const upcoming = (L.games || []).filter(g => g.done === false);

  // Name playoff rounds from the bracket itself, never from an assumed format.
  for (const [y, list] of group(games.filter(g => g.type === WB), g => g.s)) {
    const periods = [...new Set(list.map(g => g.p))].sort((a, b) => a - b), size = season.get(y).playoffTeams, need = Math.ceil(Math.log2(size));
    for (const g of list) { const left = need - 1 - periods.indexOf(g.p); g.round = left === 0 ? "Championship" : left === 1 ? "Semifinal" : left === 2 ? "Quarterfinal" : `Round ${periods.indexOf(g.p) + 1}`; }
  }
  for (const g of games) g.round ||= g.type === THIRD ? "Third-place game" : g.type === CONS ? "Consolation" : null;
  const gameById = new Map(games.map(g => [g.id, g]));

  // One row per team per game. x is that team's score, y the opponent's.
  const sides = games.flatMap(g => [["a", "b"], ["b", "a"]].map(([me, op]) => ({
    g, s: g.s, p: g.p, type: g.type, round: g.round, len: g.len, m: g[me], o: g[op], x: g[me + "s"], y: g[op + "s"], d: r6(g[me + "s"] - g[op + "s"]),
    r: g.win === "t" ? "T" : g.win === me ? "W" : "L", weeks: (g.weeks || [[g.p, g.as, g.bs]]).map(w => ({ w: w[0], x: me === "a" ? w[1] : w[2], y: me === "a" ? w[2] : w[1] })) })));
  const reg = sides.filter(x => x.type === REG), wb = sides.filter(x => x.type === WB);

  /* ---------- Weekly context: all-play, expected wins, ranks ---------- */
  // One score per team per period, so a doubleheader cannot count a score twice.
  for (const list of group(reg, x => x.s + ":" + x.p).values()) {
    const byTeam = new Map(list.map(x => [x.m, x.x])), all = [...byTeam.values()], n = all.length, avg = mean(all), med = median(all), sd = stdev(all);
    const calc = new Map([...byTeam].map(([m, v]) => { const w = all.filter(o => o < v).length, t = all.filter(o => o === v).length - 1; return [m, { w, t, l: n - 1 - w - t }]; }));
    const first = new Set();
    for (const x of list) {
      const c = calc.get(x.m), once = !first.has(x.m); first.add(x.m);
      Object.assign(x, { n, avg, med, z: sd ? (x.x - avg) / sd : 0, rank: all.filter(o => o > x.x).length + 1, xw: (c.w + c.t / 2) / (n - 1), once,
        apw: once ? c.w : 0, apl: once ? c.l : 0, apt: once ? c.t : 0, high: x.x === Math.max(...all), low: x.x === Math.min(...all), top3: all.filter(o => o > x.x).length < 3, bot3: all.filter(o => o < x.x).length < 3, abvMed: x.x > med, abvAvg: x.x > avg, oppIdx: avg ? x.y / avg * 100 : null });
    }
  }

  /* ---------- Shared aggregation ---------- */
  function record(list) { const w = list.filter(x => x.r === "W").length, l = list.filter(x => x.r === "L").length, t = list.length - w - l; return { w, l, t, n: list.length, pct: list.length ? (w + t / 2) / list.length : null }; }
  function runs(list, test) {                               // consecutive played games; the list must be in order
    const out = []; let cur = null;
    for (const x of list) if (test(x)) { cur ||= { m: x.m, from: x, n: 0, total: 0 }; cur.n++; cur.total += x.x; cur.to = x; } else if (cur) { out.push(cur); cur = null; }
    if (cur) { cur.active = true; out.push(cur); }
    return out;
  }
  const best = r => r.reduce((a, b) => !a || b.n > a.n ? b : a, null);

  function aggregate(list) {                                // list: regular-season sides
    const once = list.filter(x => x.once), xs = once.map(x => x.x), R = record(list), wins = list.filter(x => x.r === "W"), losses = list.filter(x => x.r === "L");
    if (!list.length) return null;
    const apw = sum(list.map(x => x.apw)), apl = sum(list.map(x => x.apl)), apt = sum(list.map(x => x.apt)), xw = sum(list.map(x => x.xw)), pf = sum(xs), league = sum(once.map(x => x.avg)), ap = apw + apl + apt;
    const share = k => once.filter(x => x[k]).length;
    return { ...R, pf: r6(pf), pa: r6(sum(list.map(x => x.y))), ppg: pf / once.length, papg: mean(list.map(x => x.y)), margin: mean(list.map(x => x.d)), diff: r6(sum(list.map(x => x.d))),
      high: Math.max(...xs), low: Math.min(...xs), med: median(xs), sd: stdev(xs), iqr: quantile(xs, .75) - quantile(xs, .25), p10: quantile(xs, .1), p90: quantile(xs, .9), cv: stdev(xs) / (pf / once.length) * 100,
      bestWin: wins.length ? Math.max(...wins.map(x => x.d)) : null, worstLoss: losses.length ? Math.min(...losses.map(x => x.d)) : null, avgWin: mean(wins.map(x => x.d)), avgLoss: mean(losses.map(x => -x.d)), ppgWin: mean(wins.map(x => x.x)), ppgLoss: mean(losses.map(x => x.x)),
      apw, apl, apt, apPct: ap ? (apw + apt / 2) / ap : null, xw, luck: r6(R.w + R.t / 2 - xw), idx: pf / league * 100, abvAvgPts: (pf - league) / once.length, z: mean(once.map(x => x.z)),
      highs: share("high"), lows: share("low"), top3: share("top3"), bot3: share("bot3"), abvMed: share("abvMed"), belMed: once.filter(x => x.x < x.med).length, abvAvg: share("abvAvg"), weeks: once.length,
      top3Pct: share("top3") / once.length, bot3Pct: share("bot3") / once.length, abvMedPct: share("abvMed") / once.length, sosPts: mean(list.map(x => x.y)), sosIdx: mean(list.map(x => x.oppIdx)) };
  }

  /* ---------- Team seasons ---------- */
  const teams = (L.teams || []).map(t => ({ ...t, m: t.m, n: t.w + t.l + t.t }));
  const teamOf = new Map(teams.map(t => [t.s + ":" + t.m, t]));
  const podium = new Map();
  for (const s of seasons) {
    const rows = teams.filter(t => t.s === s.year), br = wb.filter(x => x.s === s.year), inBracket = new Set(br.map(x => x.m));
    if (!rows.length) { if (s.podium) podium.set(s.year, s.podium); continue; }
    s.regularDone = s.complete || inBracket.size >= s.playoffTeams;
    const final = games.find(g => g.s === s.year && g.round === "Championship"), third = games.find(g => g.s === s.year && g.type === THIRD);
    for (const t of rows) {
      const list = reg.filter(x => x.s === s.year && x.m === t.m), a = aggregate(list);
      t.a = a; t.pct = t.n ? (t.w + t.t / 2) / t.n : null; t.ppg = t.n ? t.pf / t.n : null; t.papg = t.n ? t.pa / t.n : null; t.diff = r6(t.pf - t.pa);
      t.scoreRank = rows.filter(o => o.pf > t.pf).length + 1;
      t.regRank = t.seed; t.playoffs = s.regularDone && (inBracket.size ? inBracket.has(t.m) : t.seed <= s.playoffTeams);
      t.place = null; t.result = !s.regularDone ? "In progress" : t.playoffs ? "Playoffs in progress" : "Missed playoffs";
      if (s.complete && t.playoffs) t.place = t.finish || null;
      const st = runs(list, x => x.r === "W"), lt = runs(list, x => x.r === "L"); t.endStreak = st.at(-1)?.active ? "W" + st.at(-1).n : lt.at(-1)?.active ? "L" + lt.at(-1).n : null;
      t.po = record(br.filter(x => x.m === t.m));
    }
    if (final && s.complete) { const w = final.win === "a" ? final.a : final.b, l = w === final.a ? final.b : final.a; const T = m => teamOf.get(s.year + ":" + m); T(w).place = 1; T(l).place = 2;
      if (third) { const tw = third.win === "a" ? third.a : third.b; T(tw).place = 3; T(tw === third.a ? third.b : third.a).place = 4; } }
    // Below the bracket, places follow the regular season: eliminated teams stop using waivers in this league.
    if (s.regularDone) rows.filter(t => !t.playoffs).sort((a, b) => a.seed - b.seed).forEach((t, i) => t.place = s.playoffTeams + i + 1);
    const last = Math.max(0, ...rows.map(t => t.place || 0));
    for (const t of rows) {
      t.last = s.regularDone && t.place === last; t.title = t.place === 1; t.runnerUp = t.place === 2; t.third = t.place === 3;
      t.regTitle = s.regularDone && t.seed === 1; t.scoringTitle = s.regularDone && t.scoreRank === 1;
      if (!s.complete && t.playoffs) {
        const defeated = br.find(x=>x.m===t.m&&x.r==="L");
        if(defeated) t.result=defeated.round==="Semifinal"?"Eliminated · semifinal":"Eliminated · "+(defeated.round||"playoffs").toLowerCase();
        else if (upcoming.some(g=>g.s===s.year&&g.type===WB&&(g.a===t.m||g.b===t.m))) t.result=br.some(x=>x.m===t.m&&x.round==="Semifinal"&&x.r==="W")?"Championship finalist":"Next playoff round";
      }
      if (t.playoffs && t.place) t.result = t.title ? "Champion" : t.runnerUp ? "Runner-up" : t.third ? "Third place" : `Finished ${t.place}`;
      const mine = reg.filter(x => x.s === s.year && x.m === t.m); t.sosAp = mean(mine.map(x => teamOf.get(s.year + ":" + x.o)?.a?.apPct).filter(v => v != null));
    }
    const p = [1, 2, 3].map(n => rows.find(t => t.place === n)?.m); if (p[0]) podium.set(s.year, p);
  }
  for (const y of [...podium.keys()]) if (!podium.get(y)[0]) podium.delete(y);
  const completed = seasons.filter(s => podium.has(s.year)), lastDone = completed.at(-1)?.year;

  /* ---------- Careers (whole or any set of seasons) ---------- */
  const summaryOf = new Map((L.summary?.careers || []).map(c => [c.m, c]));
  const years = m => teams.filter(t => t.m === m).map(t => t.s).sort((a, b) => a - b);
  const memo = new Map();
  function career(m, only = null) {
    const key = m + (only ? "|" + [...only].sort().join() : "");
    if (memo.has(key)) return memo.get(key);
    const ok = y => !only || only.has(y), rows = teams.filter(t => t.m === m && ok(t.s)), pod = i => [...podium].filter(([y, p]) => ok(y) && p[i] === m).map(([y]) => y).sort((a, b) => a - b);
    const c = { m, name: names.get(m)?.name || m, titleYears: pod(0), ruYears: pod(1), thirdYears: pod(2) };
    c.titleOnlyYears = c.titleYears.filter(y => season.get(y)?.championOnly);
    Object.assign(c, { titles: c.titleYears.length, runnerUps: c.ruYears.length, thirds: c.thirdYears.length }); c.finals = c.titles + c.runnerUps; c.podiums = c.finals + c.thirds;
    const src = summaryOf.get(m);
    if (rows.length) {
      const list = reg.filter(x => x.m === m && ok(x.s)), a = aggregate(list), count = k => rows.filter(t => t[k]).length, done = rows.filter(t => season.get(t.s).regularDone);
      const w = sum(rows.map(t => t.w)), l = sum(rows.map(t => t.l)), t = sum(rows.map(q => q.t)), n = w + l + t;
      Object.assign(c, a || {}, { w, l, t, n, pct: n ? (w + t / 2) / n : null, pf: r6(sum(rows.map(q => q.pf))), pa: r6(sum(rows.map(q => q.pa))), seasons: rows.length, first: rows[0] && Math.min(...rows.map(q => q.s)), latest: Math.max(...rows.map(q => q.s)) });
      c.diff = r6(c.pf - c.pa); c.margin = n ? c.diff / n : null; c.papg = n ? c.pa / n : null; if (!a) c.ppg = n ? c.pf / n : null;
      Object.assign(c, { playoffs: count("playoffs"), poRate: done.length ? count("playoffs") / done.length : null, doneSeasons: done.length, regTitles: count("regTitle"), scoringTitles: count("scoringTitle"), lasts: count("last"), triple: rows.filter(q => q.title && q.regTitle && q.scoringTitle).length,
        avgSeed: mean(rows.filter(q => q.playoffs).map(q => q.seed)), sosAp: mean(rows.map(q => q.sosAp).filter(v => v != null)) });
      const p = wb.filter(x => x.m === m && ok(x.s)), po = record(p), wk = p.flatMap(x => x.weeks.map(q => q.x)), known = p.every(x => x.weeks.length === x.len);
      Object.assign(c, { pw: po.w, pl: po.l, pn: po.n, poPct: po.pct, poPpg: p.length ? sum(p.map(x => x.x)) / sum(p.map(x => x.len)) : null, poHighWeek: p.length && known ? Math.max(...wk) : null, poHighRound: p.length ? Math.max(...p.map(x => x.x)) : null, conv: c.playoffs ? rows.filter(q => q.title && q.playoffs).length / rows.filter(q => q.playoffs && season.get(q.s).complete).length : null });
      if (c.conv !== null && !isFinite(c.conv)) c.conv = null; c.finalsPct = c.finals ? c.titles / c.finals : null;
      c.longW = best(runs(list, x => x.r === "W"))?.n || 0; c.longL = best(runs(list, x => x.r === "L"))?.n || 0;
    } else if (src && !only) Object.assign(c, { seasons: src.seasons, w: src.w, l: src.l, t: src.t, n: src.w + src.l + src.t, playoffs: src.playoffs, scoringTitles: src.scoringTitles, poRate: src.playoffs / src.seasons, doneSeasons: src.seasons, pct: (src.w + src.t / 2) / (src.w + src.l + src.t), fromSummary: true });
    else c.seasons = only ? 0 : c.podiums;
    memo.set(key, c); return c;
  }

  const activeIds = new Set(L.managers.filter(m => m.active).map(m => m.id));
  const managers = L.managers.map(m => ({ ...m, slug: slug(m.name), active: activeIds.has(m.id), years: years(m.id), teamNames: [...new Map(teams.filter(t => t.m === m.id && t.name !== "Team name hidden").sort((a, b) => a.s - b.s).map(t => [t.name.toLowerCase(), t])).values()].sort((a, b) => b.s - a.s).map(t => t.name).concat(teams.length ? [] : m.team ? [m.team] : []) }));
  const manager = new Map(managers.map(m => [m.id, m])), bySlug = new Map(managers.map(m => [m.slug, m]));
  const careers = managers.map(m => career(m.id));

  /* ---------- Legacy score ---------- */
  const LEGACY = {
    v1: { name: "Original", points: C.points, parts: [["titles", "title", "Championships"], ["runnerUps", "runnerUp", "Runner-up finishes"], ["thirds", "third", "Third places"], ["playoffs", "playoffs", "Playoff trips"], ["scoringTitles", "topScorer", "Scoring titles"], ["lasts", "lastPlace", "Last places"], ["net", "netWin", "Wins above losses"]] },
    v2: { name: "With regular-season titles", points: { ...C.points, regTitle: C.pointsV2?.regTitle ?? 4 }, parts: [["titles", "title", "Championships"], ["runnerUps", "runnerUp", "Runner-up finishes"], ["thirds", "third", "Third places"], ["regTitles", "regTitle", "Regular-season titles"], ["playoffs", "playoffs", "Playoff trips"], ["scoringTitles", "topScorer", "Scoring titles"], ["lasts", "lastPlace", "Last places"], ["net", "netWin", "Wins above losses"]] } };
  function legacy(c, v = "v1", points = null) {
    const P = points || LEGACY[v].points, parts = LEGACY[v].parts.map(([k, p, label]) => { const n = k === "net" ? (c.w ?? 0) - (c.l ?? 0) : c[k]; return { label, n: n ?? null, worth: P[p], pts: (n ?? 0) * P[p] }; });
    return { total: sum(parts.map(p => p.pts)), parts };
  }

  /* ---------- Elo: sequential strength rating ---------- */
  // Everyone starts at 1500 and drifts a third of the way back each new season. Uses only results before each game.
  function elo({ k = 24, carry = 2 / 3, scale = 400, mov = true } = {}) {
    const r = new Map(), log = []; let y = null, err = 0, hit = 0, n = 0;
    for (const g of games.filter(g => g.type === REG || g.type === WB)) {
      if (g.s !== y) { for (const [m, v] of r) r.set(m, 1500 + (v - 1500) * carry); y = g.s; }
      const a = r.get(g.a) ?? 1500, b = r.get(g.b) ?? 1500, e = 1 / (1 + 10 ** ((b - a) / scale)), s = g.win === "a" ? 1 : g.win === "b" ? 0 : .5;
      const f = mov ? Math.log(1 + g.margin / 10) / Math.log(1 + 2.5) : 1, ch = k * f * (s - e); err += (s - e) ** 2; if (s !== .5) { n++; hit += (e > .5) === (s === 1) && e !== .5 ? 1 : e === .5 ? .5 : 0; }
      log.push({ g, a, b, e, ch }); r.set(g.a, a + ch); r.set(g.b, b - ch);
    }
    return { ratings: r, log, brier: log.length ? err / log.length : null, accuracy: n ? hit / n : null, byGame: new Map(log.map(x => [x.g.id, x])) };
  }
  let eloMemo; const rating = () => eloMemo ||= elo();

  /* ---------- Head to head ---------- */
  function h2h(a, b, f = () => true) { const list = sides.filter(x => x.m === a && x.o === b && x.type !== CONS && f(x)); return { ...record(list), list, pf: r6(sum(list.map(x => x.x))), pa: r6(sum(list.map(x => x.y))) }; }

  /* ---------- Awards ---------- */
  // Official: decided by the bracket or the official standings. Everything else is a calculated honor.
  const AWARDS = {
    title: { name: "League championship", short: "Champion", official: true, major: true, def: "Winner of the championship bracket." },
    regTitle: { name: "Regular-season championship", short: "Regular-season champion", official: true, major: true, def: "First seed in ESPN's official regular-season standings." },
    scoring: { name: "Scoring title", short: "Scoring champion", major: true, def: "Most regular-season points." },
    runnerUp: { name: "Runner-up", short: "Runner-up", official: true, major: true, def: "Lost the championship game." },
    third: { name: "Third place", short: "Third place", official: true, major: true, def: "Official third-place finisher." },
    poScoring: { name: "Playoff scoring leader", short: "Playoff scoring", major: true, def: "Most points per scoring week in the championship bracket, among teams that played at least two rounds." },
    weekly: { name: "Weekly scoring champion", short: "Most weekly highs", major: true, def: "Most weekly high scores in a regular season." },
    allPlay: { name: "Best all-play season", def: "Highest all-play winning percentage." }, dominant: { name: "Most dominant season", def: "Best average scoring margin." }, consistent: { name: "Most consistent scorer", def: "Lowest week-to-week variation relative to average score." },
    tough: { name: "Toughest schedule", def: "Highest average opponent score compared with the league average those weeks." }, lucky: { name: "Kindest schedule", def: "Most wins above expected." }, improved: { name: "Biggest improvement", def: "Largest rise in winning percentage from the previous calendar season." },
    streak: { name: "Longest winning streak", def: "Longest regular-season winning streak of the season." }, lowest: { name: "Lowest scoring season", shame: true, def: "Fewest regular-season points." }, upset: { name: "Greatest playoff upset", def: "Bracket win by the biggest seed difference; needs a lower seed to have won." }, spoon: { name: "Wooden spoon", shame: true, def: "Last in the regular-season standings." } };
  const awards = [];
  for (const s of seasons) {
    const rows = teams.filter(t => t.s === s.year), give = (type, m, v, g) => awards.push({ type, s: s.year, m, v, g });
    const p = podium.get(s.year); if (p) ["title", "runnerUp", "third"].forEach((k, i) => p[i] && give(k, p[i], null, games.find(g => g.s === s.year && g.round === (i < 2 ? "Championship" : "Third-place game"))?.id));
    if (!rows.length || !s.regularDone) continue;
    const top = (type, key, dir = 1, list = rows) => { const v = list.map(key).filter(x => x != null); if (!v.length) return; const b = dir > 0 ? Math.max(...v) : Math.min(...v); list.filter(t => key(t) === b).forEach(t => give(type, t.m, b)); };
    rows.filter(t => t.regTitle).forEach(t => give("regTitle", t.m, t.seed)); top("scoring", t => t.pf); rows.filter(t => t.last).forEach(t => give("spoon", t.m, t.place)); top("lowest", t => t.pf, -1);
    if (rows.some(t => t.a)) {
      top("weekly", t => t.a?.highs); top("allPlay", t => t.a?.apPct); top("dominant", t => t.a?.margin); top("consistent", t => t.a?.cv, -1); top("tough", t => t.a?.sosIdx); top("lucky", t => t.a?.luck);
      top("streak", t => best(runs(reg.filter(x => x.s === s.year && x.m === t.m), x => x.r === "W"))?.n);
    }
    const up = rows.filter(t => teamOf.has(s.year - 1 + ":" + t.m)); if (up.length) { up.forEach(t => t.jump = t.pct - teamOf.get(s.year - 1 + ":" + t.m).pct); if (Math.max(...up.map(t => t.jump)) > 0) top("improved", t => t.jump, 1, up); }
    if (s.complete) { const ps = rows.map(t => ({ m: t.m, l: wb.filter(x => x.s === s.year && x.m === t.m) })).filter(q => q.l.length > 1).map(q => ({ ...q, v: sum(q.l.map(x => x.x)) / sum(q.l.map(x => x.len)) })); if (ps.length) { const b = Math.max(...ps.map(q => q.v)); ps.filter(q => q.v === b).forEach(q => give("poScoring", q.m, b)); }
      const ups = wb.filter(x => x.s === s.year && x.r === "W").map(x => ({ x, d: teamOf.get(s.year + ":" + x.m).seed - teamOf.get(s.year + ":" + x.o).seed })).filter(q => q.d > 0); if (ups.length) { const b = Math.max(...ups.map(q => q.d)); ups.filter(q => q.d === b).forEach(q => give("upset", q.x.m, b, q.x.g.id)); } }
  }

  /* ---------- Season streaks ---------- */
  // Consecutive calendar seasons. A season away from the league ends the streak.
  function seasonRuns(m, test) { const out = []; let cur = null, prev = null; const rows = teams.filter(t => t.m === m && test.applies !== false).sort((a, b) => a.s - b.s);
    for (const t of rows) { const v = test(t); if (v === null) continue; if (cur && prev !== null && t.s !== prev + 1) { out.push(cur); cur = null; } if (v) { cur ||= { m, from: t.s, n: 0 }; cur.n++; cur.to = t.s; } else if (cur) { out.push(cur); cur = null; } prev = t.s; }
    if (cur) { cur.active = cur.to >= Math.max(...seasons.filter(s => s.regularDone || s.complete).map(s => s.year)); out.push(cur); } return out; }

  /* ---------- Milestones ---------- */
  const milestones = [];
  if (hasGames) for (const m of managers) {
    let w = 0, pf = 0, n = 0; const list = reg.filter(x => x.m === m.id), add = (kind, v, x) => milestones.push({ kind, v, m: m.id, s: x.s, p: x.p, g: x.g.id, n });
    for (const x of list) { n++; const w0 = w, p0 = pf; if (x.r === "W") w++; if (x.once) pf += x.x; for (let k = 25; k <= w; k += 25) if (w0 < k) add("wins", k, x); for (let k = 5000; k <= pf; k += 5000) if (p0 < k) add("points", k, x); if (n % 50 === 0) add("games", n, x); }
    for (const [key, kind] of [["playoffs", "First playoff trip"], ["regTitle", "First regular-season title"], ["scoringTitle", "First scoring title"]]) { const t = teams.filter(t => t.m === m.id && t[key]).sort((a, b) => a.s - b.s)[0]; if (t) milestones.push({ kind, v: 1, m: m.id, s: t.s, seasonsIn: years(m.id).indexOf(t.s) + 1 }); }
    const firstTitle = career(m.id).titleYears[0];
    if (firstTitle != null) milestones.push({ kind: "First championship", v: 1, m: m.id, s: firstTitle, seasonsIn: season.get(firstTitle)?.championOnly ? null : years(m.id).indexOf(firstTitle) + 1 });
  }

  /* ---------- Schedule simulation ---------- */
  // Keeps every real weekly score and reshuffles opponents within the week. Retrospective and hypothetical.
  function simulate(year, runsN = 2000, seed = 7) {
    let a = seed; const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const weeks = [...group(reg.filter(x => x.s === year && x.once), x => x.p).values()].map(l => l.map(x => [x.m, x.x])), out = new Map(teams.filter(t => t.s === year).map(t => [t.m, new Map()]));
    for (let i = 0; i < runsN; i++) { const w = new Map(); for (const wk of weeks) { const o = [...wk]; for (let j = o.length - 1; j > 0; j--) { const k = Math.floor(rnd() * (j + 1)); [o[j], o[k]] = [o[k], o[j]]; } for (let j = 0; j + 1 < o.length; j += 2) { const [p, q] = [o[j], o[j + 1]], add = (m, v) => w.set(m, (w.get(m) || 0) + v); p[1] > q[1] ? add(p[0], 1) : p[1] < q[1] ? add(q[0], 1) : (add(p[0], .5), add(q[0], .5)); } } for (const [m, d] of out) { const v = w.get(m) || 0; d.set(v, (d.get(v) || 0) + 1); } }
    return [...out].map(([m, d]) => { const t = teamOf.get(year + ":" + m), got = t.w + t.t / 2, all = [...d]; return { m, mean: sum(all.map(([v, c]) => v * c)) / runsN, dist: all.sort((x, y) => x[0] - y[0]).map(([v, c]) => [v, c / runsN]), got, atLeast: sum(all.filter(([v]) => v >= got).map(q => q[1])) / runsN, atMost: sum(all.filter(([v]) => v <= got).map(q => q[1])) / runsN }; });
  }

  /* ---------- Standings after any week ---------- */
  function standingsAt(year, p) { return teams.filter(t => t.s === year).map(t => { const l = reg.filter(x => x.s === year && x.m === t.m && x.p <= p); return { m: t.m, ...record(l), pf: r6(sum(l.map(x => x.x))) }; }).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0) || b.pf - a.pf).map((t, i) => ({ ...t, rank: i + 1 })); }

  /* ---------- Reconciliation ---------- */
  function validate() {
    const issues = [], warn = [], ids = new Set(), add = (l, s, t) => l.push({ s, t });
    for (const g of L.games || []) { if (ids.has(g.id)) add(issues, g.s, `Duplicate game ${g.id}`); ids.add(g.id); if (!names.has(g.a) || !names.has(g.b)) add(issues, g.s, `Unknown manager in ${g.id}`); if (g.a === g.b) add(issues, g.s, `Team plays itself in ${g.id}`);
      if (g.weeks && g.done !== false) for (const k of ["a", "b"]) { const tot = sum(g.weeks.map(w => w[k === "a" ? 1 : 2])); if (Math.abs(tot - g[k + "s"]) > .011) add(issues, g.s, `Weekly scores don't add up to the total in ${g.id}`); } }
    for (const t of teams) { if (!hasGames) break; const l = reg.filter(x => x.s === t.s && x.m === t.m), r = record(l), pf = sum(l.map(x => x.x)); if (r.w !== t.w || r.l !== t.l || r.t !== t.t) add(issues, t.s, `${names.get(t.m)?.name}: games give ${r.w}-${r.l}-${r.t}, official standings say ${t.w}-${t.l}-${t.t}`); if (Math.abs(pf - t.pf) > .06) add(warn, t.s, `${names.get(t.m)?.name}: game scores add to ${pf.toFixed(2)}, official points are ${t.pf}`); }
    for (const s of seasons) { const rows = teams.filter(t => t.s === s.year); if (!rows.length) continue; if (sum(rows.map(t => t.w)) !== sum(rows.map(t => t.l))) add(issues, s.year, "League wins and losses don't match"); if (new Set(rows.map(t => t.m)).size !== rows.length) add(issues, s.year, "One manager appears on two teams");
      const known = L.verified?.podium?.[s.year], p = podium.get(s.year); if (known && p && known.some((m, i) => m && m !== p[i])) add(issues, s.year, `Bracket top three doesn't match the recorded result`); }
    for (const c of L.verified?.careers || []) { const q = career(c.m); if (teams.length && (q.w !== c.w || q.l !== c.l)) add(issues, null, `${q.name}: career record is ${q.w}-${q.l}, previously recorded as ${c.w}-${c.l}`); }
    return { issues, warn, checked: { games: games.length, teams: teams.length, seasons: seasons.length } };
  }

  return { L, C, seasons, season, currentYear, games, upcoming, gameById, sides, reg, wb, teams, teamOf, podium, completed, lastDone, managers, manager, bySlug, careers, career, years, hasGames, hasTeams: teams.length > 0, record, runs, best, aggregate, legacy, LEGACY, elo, rating, h2h, AWARDS, awards, seasonRuns, milestones, simulate, standingsAt, validate, group, maxBy, minBy, activeIds };
}
