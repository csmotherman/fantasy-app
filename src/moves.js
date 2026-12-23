// Trades and pickups. Values come from the weekly rosters in data/moves.json, which loads only when a page needs it.
import { sum } from "./engine.js";
import { F, esc, plural, name, mgr, yr, title, tabs, panel, kv, table, heat, opt, board } from "./ui.js";

const SPOTS = { 0: "QB", 2: "RB", 4: "WR", 6: "TE", 16: "D/ST", 17: "K" }, FLEX = new Set(["RB", "WR", "TE"]), ORDER = ["QB", "RB", "WR", "TE", "K", "D/ST"];
/** The lineup a manager would set from these players: highest priority first, in the league's real spots. */
export function setLineup(pool, slots, pos) {
  const l = [...pool].sort((a, b) => b.w - a.w), used = new Set();
  for (const [k, at] of Object.entries(SPOTS)) for (const q of l.filter(q => pos(q.p) === at).slice(0, slots[k] || 0)) used.add(q);
  for (const q of l.filter(q => FLEX.has(pos(q.p)) && !used.has(q)).slice(0, slots[23] || 0)) used.add(q);
  return [...used];
}

/**
 * Adds the value of every trade and pickup.
 *
 * A trade is measured by the starting lineup, for each side separately. For every week left in the season we set two lineups:
 *   with the trade     the starters the manager really used (undoing later trades of these same players, so each trade stands alone)
 *   without the trade  the same lineup minus the new players, with the players he gave up back on the roster
 * A player given up starts only if his average that season beats the starter he'd replace. The bench only fills empty spots.
 * The difference in real points is what the trade did for that lineup. Effects of separate trades overlap, so they're never added up.
 *
 * A pickup is measured by "lineup points": what he scored as a starter for that manager before leaving his roster.
 */
export function buildMoves(raw, E) {
  const players = new Map(Object.entries(raw.players).map(([id, [n, pos]]) => [+id, { id: +id, name: n, pos }]));
  const seasons = Object.entries(raw.seasons).map(([y, s]) => [+y, s]).sort((a, b) => a[0] - b[0]);
  const trades = [], adds = [], pos = p => players.get(p)?.pos, games = new Map((E?.reg || []).map(x => [`${x.s}:${x.p}:${x.m}`, x]));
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
    const mean = new Map([...scored].map(([p, q]) => { const v = [...q.values()].filter(x => x !== 0); return [p, v.length ? sum(v) / v.length : 0]; })), avg = p => mean.get(p) || 0;
    const effect = (m, got, sent, from) => {
      const w = on.get(m), weeks = []; let k = Math.max(1, from); while (k <= Math.min(last, from + 2) && !got.some(p => w?.get(k)?.has(p))) k++; if (k > Math.min(last, from + 2)) k = Math.max(1, from);
      const first = k;
      for (; k <= last; k++) {
        const r = w?.get(k); if (!r) continue;
        const x = p => scored.get(p)?.get(k), plays = p => x(p) != null && (x(p) !== 0 || pos(p) === "D/ST");
        const pool = (add, drop) => [...[...r].filter(([p, [st]]) => !drop.has(p) && (st || plays(p))).map(([p, [st, v]]) => ({ p, x: v, w: avg(p) + (st ? 1000 : 0) })), ...add.filter(p => !r.has(p) && plays(p)).map(p => ({ p, x: x(p), w: avg(p) + 1000 }))];
        const a = setLineup(pool(got, new Set(sent)), s.slots, pos), b = setLineup(pool(sent, new Set(got)), s.slots, pos), d = Math.round((sum(a.map(q => q.x)) - sum(b.map(q => q.x))) * 100) / 100;
        const g = games.get(`${y}:${k}:${m}`), was = g ? Math.sign(g.d) : 0, would = g ? Math.sign(Math.round((g.d - d) * 100)) : 0;
        weeks.push({ w: k, d, inn: a.filter(q => !b.some(z => z.p === q.p)).map(q => [q.p, q.x]), out: b.filter(q => !a.some(z => z.p === q.p)).map(q => [q.p, q.x]), flip: was > 0 && would < 0 ? 1 : was < 0 && would > 0 ? -1 : 0 });
      }
      const starters = z => [...(w?.get(z) || [])].filter(([, [st]]) => st).map(([p, [, v]]) => ({ p, x: v })).sort((a, b) => ORDER.indexOf(pos(a.p)) - ORDER.indexOf(pos(b.p)) || avg(b.p) - avg(a.p));
      return { first, weeks, gain: Math.round(sum(weeks.map(q => q.d)) * 100) / 100, wins: weeks.filter(q => q.flip > 0).length, losses: weeks.filter(q => q.flip < 0).length, before: first > 1 ? starters(first - 1) : [], after: starters(first) };
    };
    for (const t of s.trades) {
      const known = t.items.length > 0, sides = t.m.filter(Boolean).map(m => { const got = t.items.filter(i => i[2] === m).map(i => stay(m, i[0], t.w)).sort((a, b) => b.rest - a.rest); return { m, got, ...(known ? effect(m, got.map(g => g.p), t.items.filter(i => i[1] === m).map(i => i[0]), t.w) : { gain: 0, weeks: [], wins: 0, losses: 0 }) }; }).sort((a, b) => b.gain - a.gain);
      trades.push({ id: t.id, s: y, w: t.w, d: t.d, known, sides, gap: known && sides.length === 2 ? sides[0].gain - sides[1].gain : null, both: known && sides.length === 2 ? sides[1].gain : null, i: trades.length });
    }
    for (const [w, d, m, p, how] of s.adds) adds.push({ s: y, w, d, m, how, ...stay(m, p, w), i: adds.length });
  }
  const pair = (a, b) => trades.filter(t => t.sides.some(x => x.m === a) && t.sides.some(x => x.m === b));
  const years = seasons.map(([y]) => y), managers = [...new Set(seasons.flatMap(([, s]) => Object.keys(s.lineups)))];
  const manager = (m, y) => {
    const t = trades.filter(t => (!y || t.s === y) && t.sides.some(x => x.m === m)), a = adds.filter(x => (!y || x.s === y) && x.m === m), n = seasons.filter(([z, s]) => (!y || z === y) && s.lineups[m]).length, mine = t.filter(x => x.known).map(x => x.sides.find(z => z.m === m).gain), by = {};
    for (const x of t) for (const o of x.sides) if (o.m !== m) by[o.m] = (by[o.m] || 0) + 1;
    return { m, n, trades: t, adds: a, nt: t.length, na: a.length, helped: mine.filter(v => v > 0).length, hurt: mine.filter(v => v < 0).length, avg: mine.length ? sum(mine) / mine.length : null, addPts: sum(a.map(x => x.pts)), partners: Object.entries(by).sort((x, z) => z[1] - x[1]) };
  };
  return { trades, byId: new Map(trades.map(t => [t.id, t])), adds, players, years, managers, pair, manager, season: new Map(seasons), refreshed: raw.refreshed };
}

const FX = "Lineup effect: how many more points that manager\u2019s starters scored over the rest of the season than they would have without the trade.";
const PTS = "Lineup points: what a player scored as a starter for his new manager, from the pickup until he left that roster.";
const who = g => `${esc(g.name)}${g.pos ? ` <small>${esc(g.pos)}</small>` : ""}`;
const say = d => d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";

const effectText = x => `<p class="trade-sum${x.gain > 0 ? " won" : ""}"><span>Lineup effect</span><b>${F.s1(x.gain)}</b></p>${x.wins || x.losses ? `<p class="trade-games">${[x.wins && (x.wins === 1 ? "Turned a loss into a win" : `Turned ${x.wins} losses into wins`), x.losses && (x.losses === 1 ? "Turned a win into a loss" : `Turned ${x.losses} wins into losses`)].filter(Boolean).join(". ")}</p>` : ""}`;
export function tradeCard(t) {
  const when = `${yr(t.s)}, ${t.w ? "week " + t.w : "preseason"}${t.d ? `, ${say(t.d)}` : ""}`;
  if (!t.known) return `<li class="trade"><p class="trade-when">${when}</p><p>${t.sides.map(x => mgr(x.m)).join(" and ")} completed a trade, but ESPN doesn't list the players.</p></li>`;
  const side = x => `<div><p class="trade-who">${mgr(x.m)} <span>got</span></p><ul>${x.got.map(g => `<li><span>${who(g)}</span>${g.left ? `<small class="flip">${g.weeks ? "kept " + plural(g.weeks, "week") : "moved on right away"}</small>` : ""}</li>`).join("") || "<li><span>Nobody</span></li>"}</ul>${effectText(x)}</div>`;
  return `<li class="trade"><p class="trade-when"><span>${when}</span><a href="#moves/trade/${t.id}">See the lineups</a></p><div class="trade-sides">${t.sides.map(side).join("")}</div></li>`;
}
export const tradeList = l => `<ul class="trades">${l.map(t => tradeCard(t)).join("")}</ul>`;

export function movesPages(E) {
  const P = {}, slug = m => E.manager.get(m)?.slug, id = s => E.bySlug.get(s)?.id;
  /** Runs f once the moves are loaded; shows a loading or missing message until then. */
  const need = f => { if (E.moves) return f(E.moves); if (E.movesFailed) return `<div class="na"><strong>Trades and pickups didn't load</strong><p>Check your connection and refresh the page. The rest of the site still works.</p></div>`; E.loadMoves?.(); return `<p class="loading" role="status">Loading trades and pickups</p>`; };
  const M = { k: "m", l: "Manager", v: x => name(x.m), h: x => mgr(x.m, true), asc: 1 };
  const addCols = (season, person) => [{ k: "player", l: "Player", v: x => x.name, h: who, asc: 1 }, person && M, season && { k: "s", l: "Season", h: x => yr(x.s) }, { k: "w", l: "Week", asc: 1, h: x => x.w || "Pre" }, { k: "how", l: "How", v: x => x.how === "W" ? "Waivers" : "Free agent", asc: 1 }, { k: "pts", l: "Lineup points", h: x => F.d1(x.pts), d: PTS }, { k: "starts", l: "Starts" }, { k: "weeks", l: "Weeks kept" }].filter(Boolean);
  const addTable = (key, l, season, person, size = 15) => table(key, addCols(season, person), l, { sort: "pts", size, text: x => `${x.name} ${name(x.m)} ${x.s}`, find: person ? "Filter by player, manager or year" : "Filter by player or year", label: "Pickups" });
  const lopsided = l => l.filter(t => t.gap != null).sort((a, b) => b.gap - a.gap);

  /** One trade: who started before and after, then every week with and without it. */
  function tradePage(mv, t) {
    const pl = p => mv.players.get(p) || { name: "Unknown player" }, head = title(t.sides.map(x => name(x.m)).join(" and "), `Trade, ${t.w ? "week " + t.w + ", " : "preseason, "}${t.s}`, `<button type="button" class="quiet" data-copy>Copy link</button>`);
    if (!t.known) return head + tradeList([t]);
    const lineup = (l, mark) => l.length ? `<ul class="lineup">${l.map(q => `<li${mark.has(q.p) ? ' class="new"' : ""}><small>${esc(pl(q.p).pos || "")}</small><span>${esc(pl(q.p).name)}</span><b>${F.d1(q.x)}</b></li>`).join("")}</ul><p class="trade-sum"><span>Total</span><b>${F.d1(sum(l.map(q => q.x)))}</b></p>` : `<p class="dim">No lineup yet. This trade came before week 1.</p>`;
    const names = l => l.map(([p, x]) => `${esc(pl(p).name)} ${F.d1(x)}`).join(", ") || "\u2013";
    return head + `<p><a href="#moves?${new URLSearchParams(t.sides.length === 2 ? { m: slug(t.sides[0].m), o: slug(t.sides[1].m) } : { y: t.s })}">All trades between them</a></p>` + tradeList([t]).replace(/<a href="#moves\/trade[^>]*>[^<]*<\/a>/, "") +
      t.sides.map(x => { const other = t.sides.find(z => z !== x), got = new Set(x.got.map(g => g.p)), gave = new Set((other?.got || []).map(g => g.p)), n = x.weeks.length;
        return panel(`${name(x.m)}'s lineup`, `<div class="two"><div><h3>${x.first > 1 ? `Before: week ${x.first - 1}` : "Before"}</h3>${lineup(x.before, gave)}</div><div><h3>After: week ${x.first}</h3>${lineup(x.after, got)}</div></div>`, { note: "Actual starters and what they scored. Players in the trade are highlighted." }) +
          panel(`What it did for ${name(x.m)}`, `<p>${Math.abs(x.gain) < .05 ? "No change to the starting lineup." : `${F.s1(x.gain)} points over ${plural(n, "week")}, or ${F.s1(x.gain / n)} a week.`}</p>` + table("tr" + x.m, [{ k: "w", l: "Week", asc: 1 }, { k: "d", l: "Effect", h: q => F.s1(q.d) }, { k: "inn", l: "Started because of the trade", v: q => names(q.inn), h: q => names(q.inn), asc: 1 }, { k: "out", l: "Would have started instead", v: q => names(q.out), h: q => names(q.out), asc: 1 }, { k: "flip", l: "Result", h: q => q.flip > 0 ? "Turned a loss into a win" : q.flip < 0 ? "Turned a win into a loss" : "\u2013" }], x.weeks, { sort: "w", dir: 1, csv: false, label: "Week by week" })); }).join("") +
      `<p class="note">${FX} Later trades of the same players are ignored, so each trade stands on its own. <a href="#guide/moves">How this works</a></p>`;
  }

  P.moves = (tab = "", _, q) => {
    if (tab === "trade") return need(mv => { const t = mv.byId.get(_); return t ? tradePage(mv, t) : `<div class="na"><h1 tabindex="-1">That trade isn't here</h1><p>The link may be old.</p><a class="btn" href="#moves">All trades</a></div>`; });
    const T = [["", "Trades"], ["pickups", "Pickups"], ["managers", "Who trades most"]];
    if (!T.some(t => t[0] === tab)) return null;
    return title("Trades and pickups", "Every completed trade and pickup since 2018, and what they did for each lineup.") + tabs("moves", T, tab) + need(mv => {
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
        return panel("By manager", table("mv", [M, { k: "nt", l: "Trades" }, { k: "per", l: "Trades a season", v: x => x.nt / x.n, h: x => F.d1(x.nt / x.n) }, { k: "helped", l: "Helped" }, { k: "hurt", l: "Hurt" }, { k: "avg", l: "Average effect", h: x => F.s1(x.avg), d: FX }, { k: "na", l: "Pickups" }, { k: "pera", l: "Pickups a season", v: x => x.na / x.n, h: x => F.d1(x.na / x.n) }, { k: "addPts", l: "Pickup points", h: x => F.n(x.addPts), d: PTS }, { k: "partner", l: "Top trade partner", v: x => x.partners[0]?.[1] || 0, h: x => x.partners[0] ? `${mgr(x.partners[0][0])} (${x.partners[0][1]})` : "\u2013" }], all, { sort: "nt", text: x => name(x.m), label: "Trades and pickups by manager" }), { note: "Helped and hurt count trades that made that manager\u2019s starting lineup better or worse. Average effect is points per trade, over the rest of the season." }) +
          panel("Who trades with whom", heat(ids.map(m => ({ l: mgr(m), m })), ids.map(m => ({ l: name(m), m })), (r, c) => { if (r.m === c.m) return null; const k = n(r.m, c.m); return { h: k ? `<a href="#moves?${new URLSearchParams({ m: slug(r.m), o: slug(c.m) })}">${k}</a>` : "\u2013", a: k / top }; }, { label: "Trades between each pair" }), { note: "Completed trades between each pair. Pick a number to see them." });
      }
      const y = mv.years.includes(+q.get("y")) ? +q.get("y") : null, m = id(q.get("m")), o = id(q.get("o")), txt = (q.get("q") || "").toLowerCase().trim(), sort = ["gap", "both"].includes(q.get("sort")) ? q.get("sort") : "new", show = Math.min(400, Math.max(12, +q.get("n") || 12));
      const hit = t => (!y || t.s === y) && (!m || t.sides.some(x => x.m === m)) && (!o || t.sides.some(x => x.m === o)) && (!txt || t.sides.some(x => x.got.some(g => g.name.toLowerCase().includes(txt))));
      const l = mv.trades.filter(hit).sort((a, b) => sort === "new" ? b.s - a.s || (b.d || "").localeCompare(a.d || "") || b.i - a.i : (b[sort] ?? -1e9) - (a[sort] ?? -1e9)), people = [["", "Any manager"], ...mv.managers.map(k => [slug(k), E.manager.get(k).name]).sort((a, b) => a[1].localeCompare(b[1]))], filtered = y || m || o || txt || sort !== "new";
      const count = {}; for (const t of mv.trades) count[t.s] = (count[t.s] || 0) + 1; const big = lopsided(mv.trades)[0], pairs = {}; for (const t of mv.trades) if (t.sides.length === 2) { const k = t.sides.map(x => x.m).sort().join("|"); pairs[k] = (pairs[k] || 0) + 1; }
      const [busy, bn] = Object.entries(count).sort((a, b) => b[1] - a[1])[0], [duo, dn] = Object.entries(pairs).sort((a, b) => b[1] - a[1])[0], [da, db] = duo.split("|"), more = new URLSearchParams(q); more.set("n", show + 24);
      return (filtered ? "" : panel("At a glance", kv([["Completed trades", F.n(mv.trades.length)], ["Busiest season", yr(busy), plural(bn, "trade")], ["Most frequent partners", `<a href="#moves?${new URLSearchParams({ m: slug(da), o: slug(db) })}">${name(da)} and ${name(db)}</a>`, plural(dn, "trade")], big && ["Most lopsided", mgr(big.sides[0].m), `${F.s1(big.sides[0].gain)} to ${F.s1(big.sides[1].gain)} against <a href="#moves/trade/${big.id}">${name(big.sides[1].m)}, ${big.s}</a>`]]))) +
        `<form class="filters" data-q="moves"><input type="search" name="q" value="${esc(q.get("q") || "")}" placeholder="Find a player" aria-label="Find a player"><select name="y" aria-label="Season">${opt([["", "All seasons"], ...[...mv.years].reverse().map(v => [v, v])], y || "")}</select><select name="m" aria-label="Manager">${opt(people, q.get("m") || "")}</select><select name="o" aria-label="Traded with">${opt([["", "With anyone"], ...people.slice(1).map(([k, t]) => [k, "With " + t])], q.get("o") || "")}</select><select name="sort" aria-label="Order">${opt([["new", "Newest first"], ["gap", "Most lopsided"], ["both", "Best for both sides"]], sort)}</select></form>` +
        panel(plural(l.length, "trade"), l.length ? tradeList(l.slice(0, show)) + (l.length > show ? `<div class="row"><a class="btn quiet" href="#moves?${esc(more.toString())}">Show more</a></div>` : "") : "<p>No trades match.</p>", { note: `${FX}${mv.trades.some(t => t.s === E.currentYear) && !E.season.get(E.currentYear)?.complete ? ` ${E.currentYear} is still being played.` : ""}` });
    });
  };

  const forSeason = y => need(mv => {
    const l = mv.trades.filter(t => t.s === y), a = mv.adds.filter(x => x.s === y), rows = [...Object.keys(mv.season.get(y)?.lineups || {})].map(m => mv.manager(m, y)); if (!rows.length) return `<div class="na"><strong>Trades and pickups for ${y} aren't loaded</strong></div>`;
    return panel("By manager", table("mvs" + y, [M, { k: "nt", l: "Trades" }, { k: "helped", l: "Helped" }, { k: "hurt", l: "Hurt" }, { k: "na", l: "Pickups" }, { k: "addPts", l: "Pickup points", h: x => F.n(x.addPts) }], rows, { sort: "nt" }), { note: FX + " Pickup points count only his starts for that manager." }) + panel(plural(l.length, "trade"), l.length ? tradeList(lopsided(l).slice(0, 6)) : "<p>No trades that year.</p>", l.length > 6 ? { note: "The six most lopsided.", more: "moves?y=" + y, moreText: `All ${l.length}` } : {}) + panel(plural(a.length, "pickup"), addTable("mva" + y, a, false, true));
  });
  const forManager = m => need(mv => {
    const x = mv.manager(m), mine = t => t.sides.find(z => z.m === m).gain, rated = x.trades.filter(t => t.known).sort((a, b) => mine(b) - mine(a)), best = rated.find(t => mine(t) > 0), worst = [...rated].reverse().find(t => mine(t) < 0), rank = k => { const l = mv.managers.map(z => mv.manager(z)[k]); return `${l.filter(v => v > x[k]).length + 1} of ${l.length}`; };
    return panel("Trades and pickups", kv([["Trades", x.nt, "#" + rank("nt")], ["Helped his lineup", x.helped, `hurt it ${plural(x.hurt, "time")}`], ["Average effect", F.s1(x.avg), "points a trade"], ["Pickups", F.n(x.na), "#" + rank("na")], ["Pickup points", F.n(x.addPts), "#" + rank("addPts")], x.partners[0] && ["Top trade partner", mgr(x.partners[0][0]), plural(x.partners[0][1], "trade")]]), { note: FX + " Pickup points count only his starts for that manager." }) +
      (best || worst ? `<div class="two">${best ? panel("Best trade", tradeList([best])) : ""}${worst ? panel("Worst trade", tradeList([worst])) : ""}</div>` : "") +
      panel(`${name(m)}'s latest trades`, x.nt ? tradeList([...x.trades].reverse().slice(0, 5)) : "<p>No trades yet.</p>", x.nt ? { more: "moves?m=" + slug(m), moreText: `All ${x.nt}` } : {}) + panel("Pickups", addTable("mvm", x.adds, true, false));
  });
  const forPair = (a, b) => need(mv => {
    const l = mv.pair(a, b), r = l.filter(t => t.gap > 0), w = r.filter(t => t.sides[0].m === a).length;
    return panel("Trades with each other", l.length ? `<p>${plural(l.length, "trade")}. ${w * 2 === r.length ? `Each came out ahead ${plural(w, "time")}.` : `${name(w * 2 > r.length ? a : b)} came out ahead in ${Math.max(w, r.length - w)} of ${r.length}.`}</p>` + tradeList([...l].reverse().slice(0, 3)) : "<p>They've never made a trade.</p>", l.length > 3 ? { more: `moves?${new URLSearchParams({ m: slug(a), o: slug(b) })}`, moreText: `All ${l.length}` } : {});
  });
  const coverage = () => need(mv => panel("Trades and pickups", table("mvc", [{ k: "s", l: "Season", h: x => yr(x.s) }, { k: "t", l: "Trades" }, { k: "e", l: "ESPN's count" }, { k: "k", l: "With players listed" }, { k: "a", l: "Pickups" }, { k: "w", l: "Weeks of lineups" }], mv.years.map(s => { const q = mv.season.get(s), l = mv.trades.filter(t => t.s === s); return { s, t: l.length, e: q.official.trades, k: l.filter(t => t.known).length, a: q.adds.length, w: Math.max(...Object.values(q.lineups).map(w => Object.keys(w).length)) }; }), { sort: "s", csv: false }), { note: `Only completed moves are saved. Offers that were declined or withdrawn never leave ESPN. Last checked ${mv.refreshed}.` }));
  return { P, forSeason, forManager, forPair, coverage };
}
