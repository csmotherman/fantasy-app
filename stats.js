// Works out every number on the site from data/league.js and config.js.
window.STATS = (() => {
  const L = window.LEAGUE, C = window.CONFIG, full = Array.isArray(L.teams);
  const sum = a => a.reduce((x, y) => x + y, 0), mean = a => a.length ? sum(a) / a.length : 0;
  const alias = n => C.aliases[n] || n;
  let teams = [], games = [], podium = {}, active, careers;

  if (full) {
    teams = L.teams.map(t => ({ ...t, manager: alias(t.manager) }));
    games = L.games.map(g => ({ ...g, a: alias(g.a), b: alias(g.b) }));
    active = new Set(teams.filter(t => t.season === L.year).map(t => t.manager));
  } else {
    podium = Object.fromEntries(Object.entries(L.podium).map(([y, p]) => [y, p.map(alias)]));
    active = new Set(L.active.map(alias));
  }

  // One row per team per game. m is the manager, o the opponent.
  const sides = games.flatMap(g => [{ season: g.season, week: g.week, type: g.type, m: g.a, o: g.b, me: g.ap, opp: g.bp }, { season: g.season, week: g.week, type: g.type, m: g.b, o: g.a, me: g.bp, opp: g.ap }]);
  const regular = sides.filter(g => g.type === "NONE"), bracket = sides.filter(g => g.type === "WINNERS_BRACKET");

  // Luck: actual wins minus the wins your scores would earn against the whole league each week.
  const luck = {}, weeks = {};
  for (const g of regular) (weeks[g.season + "-" + g.week] ||= []).push(g);
  for (const list of Object.values(weeks)) {
    const high = Math.max(...list.map(g => g.me)), low = Math.min(...list.map(g => g.me));
    for (const g of list) {
      const c = (luck[g.m] ||= {})[g.season] ||= { won: 0, deserved: 0, highs: 0, lows: 0 };
      c.won += g.me > g.opp ? 1 : g.me === g.opp ? .5 : 0;
      c.deserved += (sum(list.map(o => o.me < g.me ? 1 : o.me === g.me ? .5 : 0)) - .5) / (list.length - 1);
      if (g.me === high) c.highs++;
      if (g.me === low) c.lows++;
    }
  }
  const luckOf = (m, y) => { const c = luck[m]?.[y]; return c ? Math.round((c.won - c.deserved) * 1e4) / 1e4 : null; };

  // Places: the bracket decides the top spots, regular-season seed decides the rest.
  for (const yr of new Set(teams.map(t => t.season))) {
    const rows = teams.filter(t => t.season === yr), inPlayoffs = new Set(bracket.filter(g => g.season === yr).map(g => g.m));
    const done = inPlayoffs.size >= C.playoffTeams, avg = mean(rows.map(r => r.pf)), high = Math.max(...rows.map(r => r.pf));
    for (const r of rows) {
      r.n = r.w + r.l + r.t; r.done = done;
      r.playoffs = done && inPlayoffs.has(r.manager);
      r.place = r.playoffs ? r.finish : null;
      r.topScorer = done && r.pf === high;
      r.vsAvg = avg ? (r.pf / avg - 1) * 100 : 0;
      r.pct = (r.w + r.t / 2) / (r.n || 1) * 100;
      r.ppg = r.pf / (r.n || 1); r.papg = r.pa / (r.n || 1);
      r.luck = luckOf(r.manager, yr); r.highs = luck[r.manager]?.[yr]?.highs || 0;
    }
    if (done) rows.filter(r => !r.playoffs).sort((x, y) => x.seed - y.seed).forEach((r, i) => r.place = inPlayoffs.size + i + 1);
    const last = Math.max(...rows.map(r => r.place || 0));
    for (const r of rows) {
      r.lastPlace = done && r.place === last;
      r.title = r.place === 1; r.runnerUp = r.place === 2; r.third = r.place === 3;
      r.season_score = r.vsAvg + (r.pct - 50) / 2 + (r.title ? 15 : r.runnerUp ? 7 : 0);
    }
    const p = [1, 2, 3].map(n => rows.find(r => r.place === n)?.manager);
    if (p[0]) podium[yr] = p;
  }
  for (const [y, p] of Object.entries(C.extraSeasons)) podium[y] ||= p.map(alias);

  const names = new Set([...(full ? teams.map(t => t.manager) : L.career.map(c => alias(c.manager))), ...Object.values(podium).flat().filter(Boolean)]);
  careers = [...names].map(m => {
    const mine = full ? teams.filter(t => t.manager === m) : L.career.filter(c => alias(c.manager) === m), add = k => sum(mine.map(r => Number(r[k]) || 0));
    const at = i => Object.keys(podium).filter(y => podium[y][i] === m).map(Number);
    const c = { manager: m, seasons: full ? mine.length : add("seasons"), w: add("w"), l: add("l"), t: add("t"), titleYears: at(0),
      title: at(0).length, runnerUp: at(1).length, third: at(2).length, playoffs: add("playoffs"), topScorer: add("topScorer"), lastPlace: add("lastPlace") };
    c.n = c.w + c.l + c.t; c.pct = (c.w + c.t / 2) / (c.n || 1) * 100;
    if (full) {
      const g = regular.filter(x => x.m === m), s = g.map(x => x.me), p = bracket.filter(x => x.m === m);
      Object.assign(c, { ppg: mean(s), papg: mean(g.map(x => x.opp)), high: Math.max(...s), low: Math.min(...s), vsAvg: mean(mine.map(r => r.vsAvg)), points: sum(s),
        luck: sum(mine.map(r => r.luck || 0)), highs: sum(mine.map(r => r.highs)), pw: p.filter(x => x.me > x.opp).length, pl: p.filter(x => x.me < x.opp).length });
    }
    return c;
  });

  const real = g => g.type !== "LOSERS_CONSOLATION_LADDER";      // consolation games don't count
  function h2h(a, b) {
    const list = sides.filter(g => g.m === a && g.o === b && real(g));
    return { list, w: list.filter(g => g.me > g.opp).length, l: list.filter(g => g.me < g.opp).length, t: list.filter(g => g.me === g.opp).length };
  }

  // Longest runs of wins (or losses), regular season, carrying over between seasons.
  function streaks(win) {
    const out = [], run = {}, close = s => s?.n && out.push(s);
    for (const g of [...regular].sort((x, y) => x.season - y.season || x.week - y.week)) {
      if (win ? g.me > g.opp : g.me < g.opp) { const s = run[g.m] ||= { m: g.m, n: 0, from: g }; s.n++; s.to = g; }
      else { close(run[g.m]); delete run[g.m]; }
    }
    Object.values(run).forEach(close);
    return out.sort((a, b) => b.n - a.n);
  }

  const years = [...new Set([...Object.keys(podium).map(Number), ...teams.map(t => t.season), L.year])].sort((a, b) => a - b);
  return { L, C, full, teams, games, sides, regular, bracket, podium, active, careers, years, luck, luckOf, h2h, streaks, sum, mean, alias };
})();
