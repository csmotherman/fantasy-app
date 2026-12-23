// Trades and pickups. Values come from the weekly rosters in data/moves.json, which loads only when a page needs it.
import { sum } from "./engine.js";
import { F, esc, plural, name, mgr, yr, title, tabs, panel, kv, table, heat, opt, board } from "./ui.js";

/**
 * Adds the value of every trade and pickup.
 * A trade is measured by what each player scored over the rest of the season, whoever had him by then, so flipping a player isn't punished.
 * A pickup is measured by "lineup points": what he scored as a starter for that manager before leaving his roster.
 */
export function buildMoves(raw) {
  const players = new Map(Object.entries(raw.players).map(([id, [n, pos]]) => [+id, { id: +id, name: n, pos }]));
  const seasons = Object.entries(raw.seasons).map(([y, s]) => [+y, s]).sort((a, b) => a[0] - b[0]);
  const trades = [], adds = [];
  for (const [y, s] of seasons) {
    const on = new Map();                                        // manager -> week -> player -> [started, points]
    for (const [m, weeks] of Object.entries(s.lineups)) on.set(m, new Map(Object.entries(weeks).map(([w, l]) => { const q = new Map(); for (let i = 0; i < l.length; i += 3) q.set(l[i], [l[i + 1], l[i + 2]]); return [+w, q]; })));
    const scored = new Map(); for (const weeks of on.values()) for (const [w, q] of weeks) for (const [p, [, x]] of q) { if (!scored.has(p)) scored.set(p, new Map()); scored.get(p).set(w, x); }
    const last = Math.max(0, ...[...on.values()].flatMap(w => [...w.keys()]));
    const stay = (m, p, from) => {
      const w = on.get(m); let k = Math.max(1, from); const out = { p, ...(players.get(p) || { id: p, name: "Unknown player", pos: null }), pts: 0, all: 0, starts: 0, weeks: 0 };
      while (k <= Math.min(last, from + 2) && !w?.get(k)?.has(p)) k++;      // a trade made mid-week can show up a week later
      const first = w?.get(k)?.has(p) ? k : Math.max(1, from); out.rest = sum([...(scored.get(p) || [])].filter(([z]) => z >= first).map(([, x]) => x));
      for (; w?.get(k)?.has(p); k++) { const [st, x] = w.get(k).get(p); out.weeks++; out.all += x; if (st) { out.starts++; out.pts += x; } }
      out.left = k <= last;                                      // moved on before the season ended
      return out;
    };
    for (const t of s.trades) {
      const known = t.items.length > 0, sides = t.m.filter(Boolean).map(m => { const got = t.items.filter(i => i[2] === m).map(i => stay(m, i[0], t.w)).sort((a, b) => b.rest - a.rest); return { m, got, pts: sum(got.map(g => g.rest)) }; }).sort((a, b) => b.pts - a.pts);
      trades.push({ id: t.id, s: y, w: t.w, d: t.d, known, sides, gap: known && sides.length === 2 ? sides[0].pts - sides[1].pts : null, total: sum(sides.map(x => x.pts)), i: trades.length });
    }
    for (const [w, d, m, p, how] of s.adds) adds.push({ s: y, w, d, m, how, ...stay(m, p, w), i: adds.length });
  }
  const pair = (a, b) => trades.filter(t => t.sides.some(x => x.m === a) && t.sides.some(x => x.m === b));
  const years = seasons.map(([y]) => y), managers = [...new Set(seasons.flatMap(([, s]) => Object.keys(s.lineups)))];
  const manager = (m, y) => {
    const t = trades.filter(t => (!y || t.s === y) && t.sides.some(x => x.m === m)), a = adds.filter(x => (!y || x.s === y) && x.m === m), n = seasons.filter(([z, s]) => (!y || z === y) && s.lineups[m]).length, rated = t.filter(x => x.gap != null), won = rated.filter(x => x.gap > 0 && x.sides[0].m === m).length, lost = rated.filter(x => x.gap > 0 && x.sides[1].m === m).length, by = {};
    for (const x of t) for (const o of x.sides) if (o.m !== m) by[o.m] = (by[o.m] || 0) + 1;
    return { m, n, trades: t, adds: a, nt: t.length, na: a.length, won, lost, net: sum(rated.map(x => x.sides[0].m === m ? x.gap : -x.gap)), addPts: sum(a.map(x => x.pts)), partners: Object.entries(by).sort((x, z) => z[1] - x[1]) };
  };
  return { trades, adds, players, years, managers, pair, manager, season: new Map(seasons), refreshed: raw.refreshed };
}

const REST = "Points are what each player scored from the trade to the end of that season, on any roster.";
const PTS = "Lineup points: what a player scored as a starter for his new manager, from the pickup until he left that roster.";
const who = g => `${esc(g.name)}${g.pos ? ` <small>${esc(g.pos)}</small>` : ""}`;
const say = d => d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";

export function tradeCard(t, link = true) {
  const when = `${link ? yr(t.s) : t.s}, ${t.w ? "week " + t.w : "preseason"}${t.d ? `, ${say(t.d)}` : ""}`;
  if (!t.known) return `<li class="trade"><p class="trade-when">${when}</p><p>${t.sides.map(x => mgr(x.m)).join(" and ")} completed a trade, but ESPN doesn't list the players.</p></li>`;
  const side = x => `<div><p class="trade-who">${mgr(x.m)} <span>got</span></p><ul>${x.got.map(g => `<li><span>${who(g)}${g.left ? ` <small class="flip">${g.weeks ? "kept " + plural(g.weeks, "week") : "moved on right away"}</small>` : ""}</span><b>${F.d1(g.rest)}</b></li>`).join("") || "<li><span>Nobody</span></li>"}</ul><p class="trade-sum${t.gap > 0 && x === t.sides[0] ? " won" : ""}"><span>Points after the trade</span><b>${F.d1(x.pts)}</b></p></div>`;
  return `<li class="trade"><p class="trade-when">${when}</p><div class="trade-sides">${t.sides.map(side).join("")}</div></li>`;
}
export const tradeList = l => `<ul class="trades">${l.map(t => tradeCard(t)).join("")}</ul>`;

export function movesPages(E) {
  const P = {}, slug = m => E.manager.get(m)?.slug, id = s => E.bySlug.get(s)?.id;
  /** Runs f once the moves are loaded; shows a loading or missing message until then. */
  const need = f => { if (E.moves) return f(E.moves); if (E.movesFailed) return `<div class="na"><strong>Trades and pickups didn't load</strong><p>Check your connection and refresh the page. The rest of the site still works.</p></div>`; E.loadMoves?.(); return `<p class="loading" role="status">Loading trades and pickups</p>`; };
  const M = { k: "m", l: "Manager", v: x => name(x.m), h: x => mgr(x.m, true), asc: 1 };
  const addCols = (season, person) => [{ k: "player", l: "Player", v: x => x.name, h: who, asc: 1 }, person && M, season && { k: "s", l: "Season", h: x => yr(x.s) }, { k: "w", l: "Week", asc: 1, h: x => x.w || "Pre" }, { k: "how", l: "How", v: x => x.how === "W" ? "Waivers" : "Free agent", asc: 1 }, { k: "pts", l: "Lineup points", h: x => F.d1(x.pts), d: PTS }, { k: "starts", l: "Starts" }, { k: "weeks", l: "Weeks kept" }].filter(Boolean);
  const addTable = (key, l, season, person, size = 15) => table(key, addCols(season, person), l, { sort: "pts", size, text: x => `${x.name} ${name(x.m)} ${x.s}`, find: person ? "Filter by player, manager or year" : "Filter by player or year", label: "Pickups" });
  const record = x => `${x.won}-${x.lost}`;
  const lopsided = l => l.filter(t => t.gap != null).sort((a, b) => b.gap - a.gap);

  P.moves = (tab = "", _, q) => {
    const T = [["", "Trades"], ["pickups", "Pickups"], ["managers", "Who trades most"]];
    if (!T.some(t => t[0] === tab)) return null;
    return title("Trades and pickups", "Every completed trade and pickup since 2018, and what they were worth.") + tabs("moves", T, tab) + need(mv => {
      if (tab === "pickups") {
        const y = mv.years.includes(+q.get("y")) ? +q.get("y") : null, l = mv.adds.filter(x => !y || x.s === y), best = [...l].sort((a, b) => b.pts - a.pts), c = {};
        for (const x of l) c[x.m] = (c[x.m] || 0) + 1;
        const names = {}; for (const x of l) (names[x.p] ||= { x, n: 0 }).n++;
        return `<form class="filters" data-q="moves/pickups"><label>Season <select name="y">${opt([["", "All seasons"], ...[...mv.years].reverse().map(v => [v, v])], y || "")}</select></label></form><div class="three">` +
          panel("Best pickups", board(best.slice(0, 5).map((x, i) => ({ rank: i + 1, label: `<span class="mg"><span>${esc(x.name)}</span></span>`, ctx: `${name(x.m)}, ${x.s}`, v: F.d1(x.pts) })))) +
          panel("Most pickups", board(Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([m, n], i) => ({ rank: i + 1, m, v: F.n(n) })))) +
          panel("Most picked up", board(Object.values(names).sort((a, b) => b.n - a.n).slice(0, 5).map(({ x, n }, i) => ({ rank: i + 1, label: `<span class="mg"><span>${esc(x.name)}</span></span>`, v: n })))) + `</div>` +
          panel(`${F.n(l.length)} pickups`, addTable("pickups", l, !y, true, 20), { note: PTS });
      }
      if (tab === "managers") {
        const all = mv.managers.map(m => mv.manager(m)), ids = all.filter(x => x.nt).sort((a, b) => b.nt - a.nt).map(x => x.m), n = (a, b) => mv.pair(a, b).length, top = Math.max(1, ...ids.flatMap(a => ids.filter(b => b !== a).map(b => n(a, b))));
        return panel("By manager", table("mv", [M, { k: "nt", l: "Trades" }, { k: "per", l: "Trades a season", v: x => x.nt / x.n, h: x => F.d1(x.nt / x.n) }, { k: "won", l: "Trades won-lost", h: record }, { k: "net", l: "Net trade points", h: x => F.s1(x.net), d: "Points from players received, minus points from players sent away." }, { k: "na", l: "Pickups" }, { k: "pera", l: "Pickups a season", v: x => x.na / x.n, h: x => F.d1(x.na / x.n) }, { k: "addPts", l: "Pickup points", h: x => F.n(x.addPts), d: PTS }, { k: "partner", l: "Top trade partner", v: x => x.partners[0]?.[1] || 0, h: x => x.partners[0] ? `${mgr(x.partners[0][0])} (${x.partners[0][1]})` : "\u2013" }], all, { sort: "nt", text: x => name(x.m), label: "Trades and pickups by manager" }), { note: "A trade is won by the side whose new players scored more over the rest of that season. Bigger packages have an edge, so a two-for-one can lose here and still be the right move." }) +
          panel("Who trades with whom", heat(ids.map(m => ({ l: mgr(m), m })), ids.map(m => ({ l: name(m), m })), (r, c) => { if (r.m === c.m) return null; const k = n(r.m, c.m); return { h: k ? `<a href="#moves?${new URLSearchParams({ m: slug(r.m), o: slug(c.m) })}">${k}</a>` : "\u2013", a: k / top }; }, { label: "Trades between each pair" }), { note: "Completed trades between each pair. Pick a number to see them." });
      }
      const y = mv.years.includes(+q.get("y")) ? +q.get("y") : null, m = id(q.get("m")), o = id(q.get("o")), txt = (q.get("q") || "").toLowerCase().trim(), sort = ["gap", "total"].includes(q.get("sort")) ? q.get("sort") : "new", show = Math.min(400, Math.max(12, +q.get("n") || 12));
      const hit = t => (!y || t.s === y) && (!m || t.sides.some(x => x.m === m)) && (!o || t.sides.some(x => x.m === o)) && (!txt || t.sides.some(x => x.got.some(g => g.name.toLowerCase().includes(txt))));
      const l = mv.trades.filter(hit).sort((a, b) => sort === "new" ? b.s - a.s || (b.d || "").localeCompare(a.d || "") || b.i - a.i : (b[sort] ?? -1) - (a[sort] ?? -1)), people = [["", "Any manager"], ...mv.managers.map(k => [slug(k), E.manager.get(k).name]).sort((a, b) => a[1].localeCompare(b[1]))], filtered = y || m || o || txt || sort !== "new";
      const count = {}; for (const t of mv.trades) count[t.s] = (count[t.s] || 0) + 1; const big = lopsided(mv.trades)[0], pairs = {}; for (const t of mv.trades) if (t.sides.length === 2) { const k = t.sides.map(x => x.m).sort().join("|"); pairs[k] = (pairs[k] || 0) + 1; }
      const [busy, bn] = Object.entries(count).sort((a, b) => b[1] - a[1])[0], [duo, dn] = Object.entries(pairs).sort((a, b) => b[1] - a[1])[0], [da, db] = duo.split("|"), more = new URLSearchParams(q); more.set("n", show + 24);
      return (filtered ? "" : panel("At a glance", kv([["Completed trades", F.n(mv.trades.length)], ["Busiest season", yr(busy), plural(bn, "trade")], ["Most frequent partners", `<a href="#moves?${new URLSearchParams({ m: slug(da), o: slug(db) })}">${name(da)} and ${name(db)}</a>`, plural(dn, "trade")], big && ["Most lopsided", mgr(big.sides[0].m), `${F.d1(big.gap)} points over ${name(big.sides[1].m)}, ${big.s}`]]))) +
        `<form class="filters" data-q="moves"><input type="search" name="q" value="${esc(q.get("q") || "")}" placeholder="Find a player" aria-label="Find a player"><select name="y" aria-label="Season">${opt([["", "All seasons"], ...[...mv.years].reverse().map(v => [v, v])], y || "")}</select><select name="m" aria-label="Manager">${opt(people, q.get("m") || "")}</select><select name="o" aria-label="Traded with">${opt([["", "With anyone"], ...people.slice(1).map(([k, t]) => [k, "With " + t])], q.get("o") || "")}</select><select name="sort" aria-label="Order">${opt([["new", "Newest first"], ["gap", "Most lopsided"], ["total", "Most points moved"]], sort)}</select></form>` +
        panel(plural(l.length, "trade"), l.length ? tradeList(l.slice(0, show)) + (l.length > show ? `<div class="row"><a class="btn quiet" href="#moves?${esc(more.toString())}">Show more</a></div>` : "") : "<p>No trades match.</p>", { note: `${REST}${mv.trades.some(t => t.s === E.currentYear) && !E.season.get(E.currentYear)?.complete ? ` ${E.currentYear} is still being played.` : ""}` });
    });
  };

  const forSeason = y => need(mv => {
    const l = mv.trades.filter(t => t.s === y), a = mv.adds.filter(x => x.s === y), rows = [...Object.keys(mv.season.get(y)?.lineups || {})].map(m => mv.manager(m, y)); if (!rows.length) return `<div class="na"><strong>Trades and pickups for ${y} aren't loaded</strong></div>`;
    return panel("By manager", table("mvs" + y, [M, { k: "nt", l: "Trades" }, { k: "won", l: "Trades won-lost", h: record }, { k: "net", l: "Net trade points", h: x => F.s1(x.net) }, { k: "na", l: "Pickups" }, { k: "addPts", l: "Pickup points", h: x => F.n(x.addPts) }], rows, { sort: "nt" }), { note: REST + " Pickup points count only his starts for that manager." }) + panel(plural(l.length, "trade"), l.length ? tradeList(lopsided(l).slice(0, 6)) : "<p>No trades that year.</p>", l.length > 6 ? { note: "The six most lopsided.", more: "moves?y=" + y, moreText: `All ${l.length}` } : {}) + panel(plural(a.length, "pickup"), addTable("mva" + y, a, false, true));
  });
  const forManager = m => need(mv => {
    const x = mv.manager(m), rated = lopsided(x.trades), best = rated.find(t => t.gap > 0 && t.sides[0].m === m), worst = rated.find(t => t.gap > 0 && t.sides[1].m === m), rank = k => { const l = mv.managers.map(z => mv.manager(z)[k]); return `${l.filter(v => v > x[k]).length + 1} of ${l.length}`; };
    return panel("Trades and pickups", kv([["Trades", x.nt, "#" + rank("nt")], ["Trades won-lost", record(x)], ["Net trade points", F.s1(x.net)], ["Pickups", F.n(x.na), "#" + rank("na")], ["Pickup points", F.n(x.addPts), "#" + rank("addPts")], x.partners[0] && ["Top trade partner", mgr(x.partners[0][0]), plural(x.partners[0][1], "trade")]]), { note: REST + " Pickup points count only his starts for that manager." }) +
      (best || worst ? `<div class="two">${best ? panel("Best trade", tradeList([best])) : ""}${worst ? panel("Worst trade", tradeList([worst])) : ""}</div>` : "") +
      panel(`${name(m)}'s latest trades`, x.nt ? tradeList([...x.trades].reverse().slice(0, 5)) : "<p>No trades yet.</p>", x.nt ? { more: "moves?m=" + slug(m), moreText: `All ${x.nt}` } : {}) + panel("Pickups", addTable("mvm", x.adds, true, false));
  });
  const forPair = (a, b) => need(mv => {
    const l = mv.pair(a, b), r = l.filter(t => t.gap > 0), w = r.filter(t => t.sides[0].m === a).length, net = sum(r.map(t => t.sides[0].m === a ? t.gap : -t.gap));
    return panel("Trades with each other", l.length ? `<p>${plural(l.length, "trade")}. ${Math.abs(net) < .05 ? "Dead even on points." : `${name(net > 0 ? a : b)} is ahead by ${F.d1(Math.abs(net))} points, winning ${net > 0 ? w : r.length - w} of ${r.length}.`}</p>` + tradeList([...l].reverse().slice(0, 3)) : "<p>They've never made a trade.</p>", l.length > 3 ? { more: `moves?${new URLSearchParams({ m: slug(a), o: slug(b) })}`, moreText: `All ${l.length}` } : {});
  });
  const coverage = () => need(mv => panel("Trades and pickups", table("mvc", [{ k: "s", l: "Season", h: x => yr(x.s) }, { k: "t", l: "Trades" }, { k: "e", l: "ESPN's count" }, { k: "k", l: "With players listed" }, { k: "a", l: "Pickups" }, { k: "w", l: "Weeks of lineups" }], mv.years.map(s => { const q = mv.season.get(s), l = mv.trades.filter(t => t.s === s); return { s, t: l.length, e: q.official.trades, k: l.filter(t => t.known).length, a: q.adds.length, w: Math.max(...Object.values(q.lineups).map(w => Object.keys(w).length)) }; }), { sort: "s", csv: false }), { note: `Only completed moves are saved. Offers that were declined or withdrawn never leave ESPN. Last checked ${mv.refreshed}.` }));
  return { P, forSeason, forManager, forPair, coverage };
}
