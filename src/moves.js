// Trades and pickups. Values come from the weekly rosters in data/moves.json, which loads only when a page needs it.
import { sum } from "./engine.js";
import { buildLineupAccuracy } from "./lineup-accuracy.js";
import { lineupPages } from "./lineup-pages.js";
import { F, esc, plural, name, mgr, yr, title, tabs, panel, kv, table, heat, lines, opt, board, gm, ord, avatar, INK } from "./ui.js";

const SPOTS = { 0: "QB", 2: "RB", 4: "WR", 6: "TE", 16: "D/ST", 17: "K" }, FLEX = new Set(["RB", "WR", "TE"]), SPOT = { ...SPOTS, 23: "FLEX", 20: "BE", 21: "IR" }, ORDER = [0, 2, 4, 6, 23, 16, 17, 20, 21], BENCH = new Set([20, 21]);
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
 *   with the trade     the real starters, keeping the new players for the rest of the season
 *   without the trade  the same lineup with the new players out and the ones he gave up back in
 * A player put back starts only if his average that season beats the starter he'd replace. The bench only fills empty spots.
 * The difference in real points is the effect of the trade alone.
 *
 * Flips are added on top. If he later traded away a player he got here, that trade's own effect (with its flips) is added too.
 * When other players went out in the same deal, only this player's share counts, by season average.
 * Effects of separate trades overlap through flips, so they're never added up across trades.
 *
 * A pickup is measured by "lineup points": what he scored as a starter for that manager before leaving his roster.
 */
export function buildMoves(raw, E) {
  const players = new Map(Object.entries(raw.players).map(([id, [n, pos]]) => [+id, { id: +id, name: n, pos }]));
  const seasons = Object.entries(raw.seasons).map(([y, s]) => [+y, s]).sort((a, b) => a[0] - b[0]);
  const trades = [], adds = [], swings = new Map(), rosters = new Map(), pos = p => players.get(p)?.pos, games = new Map((E?.reg || []).map(x => [`${x.s}:${x.p}:${x.m}`, x]));
  for (const [y, s] of seasons) {
    const on = new Map();                                        // manager -> week -> player -> [started, points, spot]
    for (const [m, weeks] of Object.entries(s.lineups)) on.set(m, new Map(Object.entries(weeks).map(([w, l]) => { const q = new Map(); for (let i = 0; i < l.length; i += 3) q.set(l[i], [!BENCH.has(l[i + 1]), l[i + 2], l[i + 1]]); return [+w, q]; })));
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
    rosters.set(y, on);
    const sent = (t, m) => t.items.filter(i => i[1] === m).map(i => i[0]), received = (t, m) => t.items.filter(i => i[2] === m).map(i => i[0]), plays = (p, k) => { const x = scored.get(p)?.get(k); return x != null && (x !== 0 || pos(p) === "D/ST"); };
    // `chain` holds the flips that came out of this trade. They're undone on both sides, so the trade is judged on the roster it was made for.
    const alone = (t, m, chain) => {
      const w = on.get(m), got = received(t, m), gave = sent(t, m), into = new Set(got), away = new Set(gave), weeks = new Map();
      let k = Math.max(1, t.w); while (k <= Math.min(last, t.w + 2) && !got.some(p => w?.get(k)?.has(p))) k++; if (k > Math.min(last, t.w + 2)) k = Math.max(1, t.w);
      const first = k;
      for (; k <= last; k++) {
        const real = w?.get(k); if (!real) continue;
        const r = new Map([...real].map(([p, [st, v]]) => [p, [st, v]]));
        for (const z of chain) if (z.w <= k) { for (const p of received(z, m)) r.delete(p); for (const p of sent(z, m)) if (!r.has(p) && plays(p, k)) r.set(p, [true, scored.get(p).get(k)]); }
        const pool = (add, drop) => [...[...r].filter(([p, [st]]) => !drop.has(p) && (st || plays(p, k))).map(([p, [st, v]]) => ({ p, x: v, w: avg(p) + (st ? 1000 : 0) })), ...add.filter(p => !r.has(p) && plays(p, k)).map(p => ({ p, x: scored.get(p).get(k), w: avg(p) + 1000 }))];
        const a = setLineup(pool(got, away), s.slots, pos), b = setLineup(pool(gave, into), s.slots, pos);
        weeks.set(k, { w: k, own: sum(a.map(q => q.x)) - sum(b.map(q => q.x)), inn: a.filter(q => !b.some(z => z.p === q.p)).map(q => [q.p, q.x]), out: b.filter(q => !a.some(z => z.p === q.p)).map(q => [q.p, q.x]) });
      }
      return { first, weeks };
    };
    const done = new Map(), cents = v => Math.round(v * 100) / 100;            // "trade:manager" -> effect, worked out from the last trade back
    const effect = (t, m) => {
      const later = s.trades.slice(s.trades.indexOf(t) + 1), steps = new Map();
      for (const p of received(t, m)) {
        const next = later.find(z => sent(z, m).includes(p) || received(z, m).includes(p));
        if (next && sent(next, m).includes(p) && !s.adds.some(a => a[2] === m && a[3] === p && a[0] > t.w && a[0] <= next.w)) steps.set(next, [...(steps.get(next) || []), p]);
      }
      const flips = [...steps].map(([z, ps]) => { const worth = p => Math.max(avg(p), .1), all = sent(z, m); return { id: z.id, share: sum(ps.map(worth)) / sum(all.map(worth)), players: ps, of: done.get(z.id + ":" + m) }; });
      const chain = [...new Set([...steps.keys()].flatMap(z => [z, ...done.get(z.id + ":" + m).chain]))].sort((a, b) => s.trades.indexOf(b) - s.trades.indexOf(a)), { first, weeks } = alone(t, m, chain);
      const list = [...weeks.values()].map(q => { const more = sum(flips.map(z => z.share * (z.of.byWeek.get(q.w) || 0))), d = cents(q.own + more), g = games.get(`${y}:${q.w}:${m}`), was = g ? Math.sign(g.d) : 0, would = g ? Math.sign(Math.round((g.d - d) * 100)) : 0; return { ...q, own: cents(q.own), more: cents(more), d, flip: was > 0 && would < 0 ? 1 : was < 0 && would > 0 ? -1 : 0 }; });
      const e = { first, chain, weeks: list, byWeek: new Map(list.map(q => [q.w, q.d])), gain: cents(sum(list.map(q => q.d))), alone: cents(sum(list.map(q => q.own))), steps: flips.map(({ id, share, players, of }) => ({ id, share, players, gain: cents(share * of.gain) })), wins: list.filter(q => q.flip > 0).length, losses: list.filter(q => q.flip < 0).length };
      done.set(t.id + ":" + m, e); return e;
    };
    for (const t of [...s.trades].reverse()) if (t.items.length) for (const m of t.m) effect(t, m);
    for (const t of s.trades) {
      const known = t.items.length > 0, sides = t.m.filter(Boolean).map(m => { const got = t.items.filter(i => i[2] === m).map(i => stay(m, i[0], t.w)).sort((a, b) => b.rest - a.rest); return { m, got, ...(known ? done.get(t.id + ":" + m) : { gain: 0, alone: 0, steps: [], weeks: [], wins: 0, losses: 0 }) }; }).sort((a, b) => b.gain - a.gain);
      trades.push({ id: t.id, s: y, w: t.w, d: t.d, known, sides, gap: known && sides.length === 2 ? sides[0].gain - sides[1].gain : null, both: known && sides.length === 2 ? sides[1].gain : null, i: trades.length }); for (const x of sides) for (const w of x.weeks) if (w.flip) { const key = `${y}:${w.w}:${x.m}`; if (!swings.has(key)) swings.set(key, []); swings.get(key).push({ id: t.id, m: x.m, w }); }
    }
    for (const [w, d, m, p, how] of s.adds) adds.push({ s: y, w, d, m, how, ...stay(m, p, w), i: adds.length });
  }
  const pair = (a, b) => trades.filter(t => t.sides.some(x => x.m === a) && t.sides.some(x => x.m === b));
  const years = seasons.map(([y]) => y), managers = [...new Set(seasons.flatMap(([, s]) => Object.keys(s.lineups)))];
  const manager = (m, y) => {
    const t = trades.filter(t => (!y || t.s === y) && t.sides.some(x => x.m === m)), a = adds.filter(x => (!y || x.s === y) && x.m === m), n = seasons.filter(([z, s]) => (!y || z === y) && s.lineups[m]).length, rated = t.filter(x => x.gap != null), won = rated.filter(x => x.gap > 0 && x.sides[0].m === m).length, lost = rated.filter(x => x.gap > 0 && x.sides[1].m === m).length, mine = t.filter(x => x.known).map(x => x.sides.find(z => z.m === m).gain), by = {};
    for (const x of t) for (const o of x.sides) if (o.m !== m) by[o.m] = (by[o.m] || 0) + 1;
    return { m, n, trades: t, adds: a, nt: t.length, na: a.length, won, lost, helped: mine.filter(v => v > 0).length, hurt: mine.filter(v => v < 0).length, avg: mine.length ? sum(mine) / mine.length : null, addPts: sum(a.map(x => x.pts)), partners: Object.entries(by).sort((x, z) => z[1] - x[1]) };
  };
  /** One manager's real roster for one week, in lineup order, plus the best score it could have made. */
  const accuracy = buildLineupAccuracy(raw, E);
  const lineup = (y, m, w) => {
    const r = rosters.get(y)?.get(m)?.get(w); if (!r) return null;
    const all = [...r].map(([p, [st, x, slot]]) => ({ p, x, st, slot })).sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot) || b.x - a.x), start = all.filter(q => q.st), total = sum(start.map(q => q.x));
    const audit = accuracy.byWeek.get(`${y}:${m}:${w}`)?.result || null;
    return { start, bench: all.filter(q => !q.st), total, best: audit?.optimal ?? null, audit };
  };
  /** Everyone a team had in one season: weeks, starts, points, and how each player came and went. */
  const roster = (y, m) => {
    const weeks = [...(rosters.get(y)?.get(m)?.keys() || [])].sort((a, b) => a - b); if (!weeks.length) return null;
    const plain = n => n.replace(/ (Jr\.|Sr\.|II|III|IV|V)$/, "");          // ESPN adds and drops suffixes over time
    const list = new Map(), end = weeks.at(-1), drafted = new Map((E?.L.draft || []).filter(d => d.s === y && d.m === m).map(d => [plain(d.player), d]));
    for (const w of weeks) for (const [p, [st, x, slot]] of rosters.get(y).get(m).get(w)) { if (!list.has(p)) list.set(p, new Map()); list.get(p).set(w, { st, x, slot }); }
    const deals = trades.filter(t => t.s === y && t.known && t.sides.some(x => x.m === m)), got = (t, p) => t.sides.find(x => x.m === m).got.some(g => g.p === p), gave = (t, p) => t.sides.some(x => x.m !== m && x.got.some(g => g.p === p));
    return { weeks, players: [...list].map(([p, by]) => {
      const q = [...by.values()], on = q.filter(z => z.st), first = Math.min(...by.keys()), last = Math.max(...by.keys()), who = players.get(p) || { name: "Unknown player" }, pick = drafted.get(plain(who.name)), inn = [];
      if (pick) inn.push({ w: 0, how: "draft", r: pick.r, o: pick.o }); for (const t of deals) if (got(t, p)) inn.push({ w: t.w, d: t.d, how: "trade", id: t.id }); for (const a of adds) if (a.s === y && a.m === m && a.p === p) inn.push({ w: a.w, d: a.d, how: a.how });
      inn.sort((a, b) => a.w - b.w || (a.d || "").localeCompare(b.d || "")); const out = last < end ? [...deals].reverse().find(t => gave(t, p) && t.w >= last && t.w <= last + 2) : null;
      return { p, name: who.name, pos: who.pos, by, weeks: q.length, starts: on.length, pts: sum(on.map(z => z.x)), bench: sum(q.filter(z => !z.st).map(z => z.x)), best: Math.max(...q.map(z => z.x)), first, last, inn, out: last < end ? (out ? { how: "trade", id: out.id } : { how: "drop" }) : null };
    }) };
  };
  return { roster, lineup, accuracy, swings, trades, byId: new Map(trades.map(t => [t.id, t])), adds, players, years, managers, pair, manager, season: new Map(seasons), refreshed: raw.refreshed };
}

const FX = "Lineup effect: how many more points that manager\u2019s starters scored over the rest of the season than they would have without the trade. Flips count: if he traded those players again, what they turned into is included.";
const PTS = "Lineup points: what a player scored as a starter for his new manager, from the pickup until he left that roster.";
const who = g => `${esc(g.name)}${g.pos ? ` <small>${esc(g.pos)}</small>` : ""}`;
const say = d => d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";

const games = x => x.wins || x.losses ? `<p class="trade-games">${[x.wins && (x.wins === 1 ? "Turned a loss into a win" : `Turned ${x.wins} losses into wins`), x.losses && (x.losses === 1 ? "Turned a win into a loss" : `Turned ${x.losses} wins into losses`)].filter(Boolean).join(". ")}</p>` : "";
const effectText = x => `${x.steps.length ? `<p class="trade-sum"><span>This trade alone</span><b>${F.s1(x.alone)}</b></p>` : ""}<p class="trade-sum${x.gain > 0 ? " won" : ""}${x.steps.length ? " plus" : ""}"><span>${x.steps.length ? "With flips" : "Lineup effect"}</span><b>${F.s1(x.gain)}</b></p>${games(x)}`;
export function tradeCard(t) {
  const when = `${yr(t.s)}, ${t.w ? "week " + t.w : "preseason"}${t.d ? `, ${say(t.d)}` : ""}`;
  if (!t.known) return `<li class="trade"><p class="trade-when">${when}</p><p>${t.sides.map(x => mgr(x.m)).join(" and ")} completed a trade, but ESPN doesn't list the players.</p></li>`;
  const side = x => `<div><p class="trade-who">${mgr(x.m)} <span>got</span></p><ul>${x.got.map(g => `<li><span>${who(g)}</span>${g.left ? `<small class="flip">${g.weeks ? "kept " + plural(g.weeks, "week") : "moved on right away"}</small>` : ""}</li>`).join("") || "<li><span>Nobody</span></li>"}</ul>${effectText(x)}</div>`;
  return `<li class="trade"><p class="trade-when"><span>${when}</span><a href="#moves/trade/${t.id}">See the lineups</a></p><div class="trade-sides">${t.sides.map(side).join("")}</div></li>`;
}
export const tradeList = l => `<ul class="trades">${l.map(t => tradeCard(t)).join("")}</ul>`;

export function movesPages(E) {
  const P = {}, slug = m => E.manager.get(m)?.slug, id = s => E.bySlug.get(s)?.id, active = m => !E.activeOnly || E.active(m);
  /** Runs f once the moves are loaded; shows a loading or missing message until then. */
  const need = f => { if (E.moves) return f(E.moves); if (E.movesFailed) return `<div class="na"><strong>Roster and transaction data didn't load</strong><p>Check your connection and refresh the page. The rest of the site still works.</p></div>`; E.loadMoves?.(); return `<p class="loading" role="status">Loading rosters and transactions</p>`; };
  const LA = lineupPages(E, need); P.lineups = LA.page;
  const M = { k: "m", l: "Manager", v: x => name(x.m), h: x => mgr(x.m, true), asc: 1 };
  const addCols = (season, person) => [{ k: "player", l: "Player", v: x => x.name, h: who, asc: 1 }, person && M, season && { k: "s", l: "Season", h: x => yr(x.s) }, { k: "w", l: "Week", asc: 1, h: x => x.w || "Pre" }, { k: "how", l: "How", v: x => x.how === "W" ? "Waivers" : "Free agent", asc: 1 }, { k: "pts", l: "Lineup points", h: x => F.d1(x.pts), d: PTS }, { k: "starts", l: "Starts" }, { k: "weeks", l: "Weeks kept" }].filter(Boolean);
  const addTable = (key, l, season, person, size = 15) => table(key, addCols(season, person), l, { sort: "pts", size, text: x => `${x.name} ${name(x.m)} ${x.s}`, find: person ? "Filter by player, manager or year" : "Filter by player or year", label: "Pickups" });
  const record = x => `${x.won}-${x.lost}`, pl = p => E.moves.players.get(p) || { name: "Unknown player" };
  const rows = (l, mark = new Set(), bench, audit) => `<ul class="lineup">${l.map(q => `<li${audit?.[bench ? "start" : "sit"].includes(q.p) ? ' class="lineup-change"' : mark.has(q.p) ? ' class="new"' : ""}><small>${bench && q.slot === 20 ? esc(pl(q.p).pos || "") : SPOT[q.slot] || ""}</small><span>${esc(pl(q.p).name)}${q.slot === 23 && pl(q.p).pos ? ` <small>${pl(q.p).pos}</small>` : ""}${audit?.[bench ? "start" : "sit"].includes(q.p) ? `<small class="decision">${bench?"Should start":"Should sit"}</small>` : ""}</span><b>${F.d1(q.x)}</b></li>`).join("")}</ul>`;
  const auditText = a => a ? `<p class="trade-sum plus"><span>Start accuracy</span><b>${F.p(a.rate)} (${a.correct}/${a.opportunities})</b></p><p class="trade-sum plus"><span>Points left on bench</span><b>${F.d2(a.left)}</b></p><p class="trade-sum plus"><span>Optimal score</span><b>${F.d2(a.optimal)}</b></p>` : `<p class="note">Start accuracy unavailable until a final, verifiable weekly score is recorded.</p>`;
  const lopsided = l => l.filter(t => t.gap != null).sort((a, b) => b.gap - a.gap);

  /** One trade: who started before and after, then every week with and without it. */
  function tradePage(mv, t) {
    const head = title(t.sides.map(x => name(x.m)).join(" and "), `Trade, ${t.w ? "week " + t.w + ", " : "preseason, "}${t.s}`, `<button type="button" class="quiet" data-copy>Copy link</button>`);
    if (!t.known) return head + tradeList([t]);
    const lineup = (m, w, mark) => { const l = w > 0 && mv.lineup(t.s, m, w); return l ? rows(l.start, mark) + `<p class="trade-sum"><span>Total</span><b>${F.d2(l.total)}</b></p>` : `<p class="dim">No lineup yet. This trade came before week 1.</p>`; };
    const names = l => l.map(([p, x]) => `${esc(pl(p).name)} ${F.d1(x)}`).join(", ") || "\u2013";
    return head + `<p><a href="#moves?${new URLSearchParams(t.sides.length === 2 && t.sides.every(x=>active(x.m)) ? { m: slug(t.sides[0].m), o: slug(t.sides[1].m) } : { y: t.s })}">All trades between them</a></p>` + tradeList([t]).replace(/<a href="#moves\/trade[^>]*>[^<]*<\/a>/, "") +
      t.sides.filter(x=>active(x.m)).map(x => { const other = t.sides.find(z => z !== x), got = new Set(x.got.map(g => g.p)), gave = new Set((other?.got || []).map(g => g.p)), n = x.weeks.length;
        return panel(`${name(x.m)}'s lineup`, `<div class="two"><div><h3>${x.first > 1 ? `Before: week ${x.first - 1}` : "Before"}</h3>${lineup(x.m, x.first - 1, gave)}</div><div><h3>After: week ${x.first}</h3>${lineup(x.m, x.first, got)}</div></div>`, { note: "Actual starters and what they scored. Players in the trade are highlighted." }) +
          (x.steps.length ? panel("Flips that followed", `<ul class="plain flips">${x.steps.map(z => { const f = mv.byId.get(z.id), me = f.sides.find(q => q.m === x.m), o = f.sides.find(q => q.m !== x.m), rest = o.got.filter(g => !z.players.includes(g.p)); return `<li><a href="#moves/trade/${f.id}">${z.players.map(p => esc(pl(p).name)).join(", ")}${rest.length ? `, with ${rest.map(g => esc(g.name)).join(", ")},` : ""} to ${name(o.m)} for ${me.got.map(g => esc(g.name)).join(", ")}</a> <b>${F.s1(z.gain)}</b> <small>${f.w ? "week " + f.w : "preseason"}${z.share < .995 ? `, ${Math.round(z.share * 100)}% of that trade` : ""}</small></li>`; }).join("")}</ul>`, { note: "What he turned these players into, including any flips after that. When others went out in the same deal, only these players' share counts." }) : "") +
          panel(`What it did for ${name(x.m)}`, `<p>${Math.abs(x.gain) < .05 ? "No change to the starting lineup." : `${F.s1(x.gain)} points over ${plural(n, "week")}, or ${F.s1(x.gain / n)} a week${x.steps.length ? `, flips included. This trade alone: ${F.s1(x.alone)}` : ""}.`}</p>` + table("tr" + x.m, [{ k: "w", l: "Week", asc: 1 }, ...(x.steps.length ? [{ k: "own", l: "This trade", h: q => F.s1(q.own) }, { k: "more", l: "Flips", h: q => F.s1(q.more) }] : []), { k: "d", l: x.steps.length ? "Total" : "Effect", h: q => F.s1(q.d) }, { k: "inn", l: "Started because of the trade", v: q => names(q.inn), h: q => names(q.inn), asc: 1 }, { k: "out", l: "Would have started instead", v: q => names(q.out), h: q => names(q.out), asc: 1 }, { k: "flip", l: "Result", h: q => q.flip > 0 ? "Turned a loss into a win" : q.flip < 0 ? "Turned a win into a loss" : "\u2013" }], x.weeks, { sort: "w", dir: 1, csv: false, label: "Week by week" })); }).join("") +
      `<p class="note">${FX}  <a href="#guide/moves">How this works</a></p>`;
  }

  P.moves = (tab = "", _, q) => {
    if (tab === "trade") return need(mv => { const t = mv.byId.get(_); return t && t.sides.some(x=>active(x.m)) ? tradePage(mv, t) : `<div class="na"><h1 tabindex="-1">That trade isn't here</h1><p>The link may be old.</p><a class="btn" href="#moves">All trades</a></div>`; });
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
        return panel("By manager", table("mv", [M, { k: "nt", l: "Trades" }, { k: "per", l: "Trades a season", v: x => x.nt / x.n, h: x => F.d1(x.nt / x.n) }, { k: "won", l: "Trades won-lost", h: record }, { k: "helped", l: "Helped" }, { k: "hurt", l: "Hurt" }, { k: "avg", l: "Average effect", h: x => F.s1(x.avg), d: FX }, { k: "na", l: "Pickups" }, { k: "pera", l: "Pickups a season", v: x => x.na / x.n, h: x => F.d1(x.na / x.n) }, { k: "addPts", l: "Pickup points", h: x => F.n(x.addPts), d: PTS }, { k: "partner", l: E.activeOnly ? "Top active trade partner" : "Top trade partner", v: x => x.partners[0]?.[1] || 0, h: x => x.partners[0] ? `${mgr(x.partners[0][0])} (${x.partners[0][1]})` : "\u2013" }], all, { sort: "nt", text: x => name(x.m), label: "Trades and pickups by manager" }), { note: "A trade is won by the side whose starting lineup gained more, flips included. Helped and hurt count trades that made that manager\u2019s starting lineup better or worse. Average effect is points per trade, over the rest of the season." }) +
          panel("Who trades with whom", heat(ids.map(m => ({ l: mgr(m), m })), ids.map(m => ({ l: name(m), m })), (r, c) => { if (r.m === c.m) return null; const k = n(r.m, c.m); return { h: k ? `<a href="#moves?${new URLSearchParams({ m: slug(r.m), o: slug(c.m) })}">${k}</a>` : "\u2013", a: k / top }; }, { label: "Trades between each pair" }), { note: "Completed trades between each pair. Pick a number to see them." });
      }
      const y = mv.years.includes(+q.get("y")) ? +q.get("y") : null, m = id(q.get("m")), o = id(q.get("o")), txt = (q.get("q") || "").toLowerCase().trim(), sort = ["gap", "both"].includes(q.get("sort")) ? q.get("sort") : "new", show = Math.min(400, Math.max(12, +q.get("n") || 12));
      const hit = t => (!y || t.s === y) && (!m || t.sides.some(x => x.m === m)) && (!o || t.sides.some(x => x.m === o)) && (!txt || t.sides.some(x => x.got.some(g => g.name.toLowerCase().includes(txt))));
      const l = mv.trades.filter(hit).sort((a, b) => sort === "new" ? b.s - a.s || (b.d || "").localeCompare(a.d || "") || b.i - a.i : (b[sort] ?? -1e9) - (a[sort] ?? -1e9)), people = [["", "Any manager"], ...mv.managers.map(k => [slug(k), E.manager.get(k).name]).sort((a, b) => a[1].localeCompare(b[1]))], filtered = y || m || o || txt || sort !== "new";
      const count = {}; for (const t of mv.trades) count[t.s] = (count[t.s] || 0) + 1; const big = lopsided(mv.trades)[0], pairs = {}; for (const t of mv.trades) if (t.sides.length === 2 && t.sides.every(x=>active(x.m))) { const k = t.sides.map(x => x.m).sort().join("|"); pairs[k] = (pairs[k] || 0) + 1; }
      const [busy, bn] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] || ["",0], [duo, dn] = Object.entries(pairs).sort((a, b) => b[1] - a[1])[0] || ["",0], [da, db] = duo.split("|"), more = new URLSearchParams(q); more.set("n", show + 24);
      return (filtered ? "" : panel("At a glance", kv([["Completed trades", F.n(mv.trades.length)], busy && ["Busiest season", yr(busy), plural(bn, "trade")], duo && ["Most frequent partners", `<a href="#moves?${new URLSearchParams({ m: slug(da), o: slug(db) })}">${name(da)} and ${name(db)}</a>`, plural(dn, "trade")], big && ["Most lopsided", mgr(big.sides[0].m), `${F.s1(big.sides[0].gain)} to ${F.s1(big.sides[1].gain)} against <a href="#moves/trade/${big.id}">${name(big.sides[1].m)}, ${big.s}</a>`]]))) +
        `<form class="filters" data-q="moves"><input type="search" name="q" value="${esc(q.get("q") || "")}" placeholder="Find a player" aria-label="Find a player"><select name="y" aria-label="Season">${opt([["", "All seasons"], ...[...mv.years].reverse().map(v => [v, v])], y || "")}</select><select name="m" aria-label="Manager">${opt(people, q.get("m") || "")}</select><select name="o" aria-label="Traded with">${opt([["", "With anyone"], ...people.slice(1).map(([k, t]) => [k, "With " + t])], q.get("o") || "")}</select><select name="sort" aria-label="Order">${opt([["new", "Newest first"], ["gap", "Most lopsided"], ["both", "Best for both sides"]], sort)}</select></form>` +
        panel(plural(l.length, "trade"), l.length ? tradeList(l.slice(0, show)) + (l.length > show ? `<div class="row"><a class="btn quiet" href="#moves?${esc(more.toString())}">Show more</a></div>` : "") : "<p>No trades match.</p>", { note: `${FX}${mv.trades.some(t => t.s === E.currentYear) && !E.season.get(E.currentYear)?.complete ? ` ${E.currentYear} is still being played.` : ""}` });
    });
  };

  const forSeason = y => need(mv => {
    const l = mv.trades.filter(t => t.s === y), a = mv.adds.filter(x => x.s === y), rows = [...Object.keys(mv.season.get(y)?.lineups || {})].filter(active).map(m => mv.manager(m, y)); if (!rows.length) return `<div class="na"><strong>Trades and pickups for ${y} aren't loaded</strong></div>`;
    return panel("By manager", table("mvs" + y, [M, { k: "nt", l: "Trades" }, { k: "won", l: "Trades won-lost", h: record }, { k: "helped", l: "Helped" }, { k: "hurt", l: "Hurt" }, { k: "na", l: "Pickups" }, { k: "addPts", l: "Pickup points", h: x => F.n(x.addPts) }], rows, { sort: "nt" }), { note: FX + " Pickup points count only his starts for that manager." }) + panel(plural(l.length, "trade"), l.length ? tradeList(lopsided(l).slice(0, 6)) : "<p>No trades that year.</p>", l.length > 6 ? { note: "The six most lopsided.", more: "moves?y=" + y, moreText: `All ${l.length}` } : {}) + panel(plural(a.length, "pickup"), addTable("mva" + y, a, false, true));
  });
  const forManager = m => need(mv => {
    const x = mv.manager(m), mine = t => t.sides.find(z => z.m === m).gain, rated = x.trades.filter(t => t.known).sort((a, b) => mine(b) - mine(a)), best = rated.find(t => mine(t) > 0), worst = [...rated].reverse().find(t => mine(t) < 0), rank = k => { const l = mv.managers.map(z => mv.manager(z)[k]); return `${l.filter(v => v > x[k]).length + 1} of ${l.length}`; };
    return panel("Trades and pickups", kv([["Trades", x.nt, "#" + rank("nt")], ["Trades won-lost", record(x)], ["Helped his lineup", x.helped, `hurt it ${plural(x.hurt, "time")}`], ["Average effect", F.s1(x.avg), "points a trade"], ["Pickups", F.n(x.na), "#" + rank("na")], ["Pickup points", F.n(x.addPts), "#" + rank("addPts")], x.partners[0] && [E.activeOnly ? "Top active trade partner" : "Top trade partner", mgr(x.partners[0][0]), plural(x.partners[0][1], "trade")]]), { note: FX + " Pickup points count only his starts for that manager." }) +
      (best || worst ? `<div class="two">${best ? panel("Best trade", tradeList([best])) : ""}${worst ? panel("Worst trade", tradeList([worst])) : ""}</div>` : "") +
      panel(`${name(m)}'s latest trades`, x.nt ? tradeList([...x.trades].reverse().slice(0, 5)) : "<p>No trades yet.</p>", x.nt ? { more: "moves?m=" + slug(m), moreText: `All ${x.nt}` } : {}) + panel("Pickups", addTable("mvm", x.adds, true, false));
  });
  const forPair = (a, b) => need(mv => {
    const l = mv.pair(a, b), r = l.filter(t => t.gap > 0), w = r.filter(t => t.sides[0].m === a).length;
    return panel("Trades with each other", l.length ? `<p>${plural(l.length, "trade")}. ${w * 2 === r.length ? `Each came out ahead ${plural(w, "time")}.` : `${name(w * 2 > r.length ? a : b)} came out ahead in ${Math.max(w, r.length - w)} of ${r.length}.`}</p>` + tradeList([...l].reverse().slice(0, 3)) : "<p>They've never made a trade.</p>", l.length > 3 ? { more: `moves?${new URLSearchParams({ m: slug(a), o: slug(b) })}`, moreText: `All ${l.length}` } : {});
  });
  /** Both real lineups for a finished matchup, week by week. */
  const forGame = g => need(mv => {
    const ws = g.weeks && g.len > 1 ? g.weeks.map(w => w[0]) : (g.len || 1) === 1 ? [g.p] : [], got = ws.map(w => [w, [g.a, g.b].filter(active).map(m => [m, mv.lineup(g.s, m, w)])]); if (!got.length || got.some(([, l]) => l.some(([, x]) => !x))) return `<div class="na"><strong>ESPN doesn't have these lineups</strong></div>`;
    const col = ([m, l]) => `<div><h3>${mgr(m)}</h3>${l.start.length ? rows(l.start, undefined, false, l.audit) : `<p class="dim">Nobody started.</p>`}<p class="trade-sum"><span>Total</span><b>${F.d2(l.total)}</b></p>${auditText(l.audit)}<details><summary>Bench (${l.bench.length})</summary>${rows(l.bench, undefined, true, l.audit)}</details></div>`;
    const sw = [g.a, g.b].filter(active).flatMap(m => ws.flatMap(w => mv.swings.get(`${g.s}:${w}:${m}`) || []));
    return got.map(([w, l]) => panel(got.length > 1 ? `Lineups, week ${w}` : "Lineups", `<div class="two lineups">${l.map(col).join("")}</div>`, { note: "Left on the bench is how many more points the best possible lineup would have scored." })).join("") +
      (sw.length ? panel("Trades that decided it", `<ul class="plain flips">${sw.map(q => { const t = mv.byId.get(q.id), o = t.sides.find(z => z.m !== q.m), x = t.sides.find(z => z.m === q.m); return `<li><a href="#moves/trade/${t.id}">${name(q.m)} got ${x.got.map(p => esc(p.name)).join(", ")} from ${name(o.m)}</a> <small>${t.w ? "week " + t.w : "preseason"}, ${F.s1(q.w.d)} that week. ${q.w.flip > 0 ? "He'd have lost without it." : "He'd have won without it."}</small></li>`; }).join("")}</ul>`, { note: "An estimate: each one compares the real lineup with the one he'd have had without that trade and its flips." }) : "");
  });
  /** One team in one season: who was on it, what they scored each week, and the lineup for any week. */
  P.teams = (a, b, q) => {
    const y = +a, m = id(b), t = m && E.teamOf.get(y + ":" + m); if (!t) return null;
    const s = E.season.get(y), at = (z, k) => `teams/${z}/${slug(k)}`, mine = E.teams.filter(x => x.m === m).map(x => x.s).sort((x, z) => x - z), i = mine.indexOf(y), league = E.teams.filter(x => x.s === y).sort((x, z) => x.seed - z.seed);
    const head = `<div class="step">${i > 0 ? `<a href="#${at(mine[i - 1], m)}">${mine[i - 1]}</a>` : "<span></span>"}<a href="#managers/${slug(m)}/seasons">All of ${name(m)}'s seasons</a>${i < mine.length - 1 ? `<a href="#${at(mine[i + 1], m)}">${mine[i + 1]}</a>` : "<span></span>"}</div>` +
      title(esc(t.name || name(m)), `${mgr(m)}, ${yr(y)} season`, `<button type="button" class="quiet" data-copy>Copy link</button>`) + `<label class="team-pick"><span>Team</span><select data-jump>${opt(league.map(x => [at(y, x.m), `${E.manager.get(x.m).name}, ${x.name}`]), at(y, m))}</select></label>` +
      panel("Season", kv([["Record", F.rec(t), F.p(t.pct)], ["Regular-season rank", ord(t.seed), `of ${s.size || league.length}`], ["Finish", s.complete ? ord(t.place) : "Not decided", t.result], ["Points", F.n(t.pf), t.scoreRank ? ord(t.scoreRank) + " in scoring" : ""], ["Points per game", F.d1(t.ppg)], t.a && ["Luck", F.s1(t.a.luck), "wins above expected"]]));
    return head + need(mv => {
      const r = mv.roster(y, m); if (!r) return `<div class="na"><strong>ESPN doesn't have this roster</strong></div>`;
      const games = E.sides.filter(x => x.m === m && x.s === y), all = Object.keys(mv.season.get(y).lineups), avg = w => { const l = all.map(k => mv.lineup(y, k, w)?.total).filter(v => v != null); return l.length ? sum(l) / l.length : null; };
      const wk = r.weeks.map(w => { const l = mv.lineup(y, m, w), g = games.find(x => x.g.weeks && x.g.len > 1 ? x.g.weeks.some(k => k[0] === w) : x.p === w), top = l.start.reduce((x, z) => !x || z.x > x.x ? z : x, null); return { w, l, g, x: l.total, avg: avg(w), left: l.audit?.left ?? null, accuracy: l.audit?.rate ?? null, top, rank: 1 + all.filter(k => (mv.lineup(y, k, w)?.total ?? -1) > l.total).length }; });
      const pick = wk.find(x => x.w === +q.get("w")) || wk.at(-1), here = `#${at(y, m)}?w=`, event = e => e.how === "draft" ? `Drafted, round ${e.r}` : e.how === "trade" ? `<a href="#moves/trade/${e.id}">Trade${e.w ? ", week " + e.w : ""}</a>` : `${e.how === "W" ? "Waivers" : "Free agent"}${e.w ? ", week " + e.w : ""}`, came = x => x.inn[0] ? event(x.inn[0]) + (x.inn.length > 1 ? ` <small>and ${x.inn.length - 1} more</small>` : "") : `Week ${x.first} roster`;
      const PO = ["QB", "RB", "WR", "TE", "K", "D/ST"], starters = r.players.filter(x => x.starts).sort((x, z) => PO.indexOf(x.pos) - PO.indexOf(z.pos) || z.pts - x.pts), top = Math.max(1, ...starters.map(x => x.best));
      const versus = x => x.g ? gm(x.g.g.id, `${name(x.g.o)}`) : "No game";
      return LA.forTeam(mv,m,y) + panel("Scoring by week", lines(wk.map(x => "Wk " + x.w), [{ name: name(m), v: wk.map(x => x.x), color: INK[3] }, { name: "League average", v: wk.map(x => x.avg), color: "#5f8f78" }], { h: 260, fmt: v => Math.round(v) }) +
          table("tw", [{ k: "w", l: "Week", asc: 1, h: x => `<a href="${here}${x.w}">Week ${x.w}</a>` }, { k: "x", l: "Score", h: x => F.d2(x.x) }, { k: "op", l: "Against", v: x => x.g ? name(x.g.o) : "No game", h: versus, asc: 1 }, { k: "r", l: "Result", v: x => x.g?.r || "", h: x => x.g ? `<span class="res ${x.g.r}">${x.g.r}</span>${x.g.g.len > 1 ? " <small>over two weeks</small>" : ""}` : "\u2013" }, { k: "rank", l: "Week rank", asc: 1, h: x => `${ord(x.rank)} of ${all.length}` }, { k: "accuracy", l: "Start accuracy", h: x => F.p(x.accuracy) }, { k: "left", l: "Left on the bench", h: x => F.d2(x.left) }, { k: "top", l: "Top starter", v: x => x.top ? pl(x.top.p).name : "", h: x => x.top ? `${esc(pl(x.top.p).name)} ${F.d1(x.top.x)}` : "\u2013", asc: 1 }], wk, { sort: "w", dir: 1, label: "Scoring by week" })) +
        panel(`Week ${pick.w} lineup`, `<nav class="chips" aria-label="Week">${wk.map(x => `<a href="${here}${x.w}"${x === pick ? ' aria-current="true"' : ""}>${x.w}</a>`).join("")}</nav><p class="team-week">${F.d2(pick.x)} points, ${pick.g ? "against " + versus(pick) : "no game that week"}</p>${auditText(pick.l.audit)}<div class="two lineups"><div><h3>Starters</h3>${pick.l.start.length ? rows(pick.l.start, undefined, false, pick.l.audit) : `<p class="dim">Nobody started.</p>`}</div><div><h3>Bench</h3>${rows(pick.l.bench, undefined, true, pick.l.audit)}</div></div>`) +
        panel(`Roster (${r.players.length})`, table("tr-roster", [{ k: "player", l: "Player", v: x => x.name, h: who, asc: 1 }, { k: "pts", l: "Points started", h: x => F.d1(x.pts), d: "What he scored while in the starting lineup" }, { k: "starts", l: "Starts" }, { k: "per", l: "Per start", v: x => x.starts ? x.pts / x.starts : null, h: x => F.d1(x.starts ? x.pts / x.starts : null) }, { k: "bench", l: "Points benched", h: x => F.d1(x.bench) }, { k: "best", l: "Best week", h: x => F.d1(x.best) }, { k: "weeks", l: "Weeks on team" }, { k: "inn", l: "How he got here", v: x => x.inn[0]?.w ?? 0, h: came, asc: 1 }, { k: "out", l: "Left", v: x => x.out ? x.last : 99, h: x => !x.out ? (s.complete ? "Finished here" : "Still here") : x.out.how === "trade" ? `<a href="#moves/trade/${x.out.id}">Traded after week ${x.last}</a>` : `Dropped after week ${x.last}`, asc: 1 }], r.players, { sort: "pts", size: 20, text: x => x.name + " " + (x.pos || ""), find: "Filter by player or position", label: "Roster" }), { note: "Everyone who was on the team in any week." }) +
        panel("Player scores by week", heat(starters.map(x => ({ l: who(x), x })), r.weeks.map(w => ({ l: String(w), w })), (row, c) => { const z = row.x.by.get(c.w); return z ? { h: F.d1(z.x), a: z.st ? Math.max(.12, z.x / top) : null, cls: z.st ? "" : "sat", tip: `${row.x.name}, week ${c.w}: ${z.x.toFixed(1)}${z.st ? "" : " on the bench"}` } : null; }, { label: "Player scores by week" }), { note: "Everyone who started at least once. Green is a start, darker for more points. Gray was on the bench, and blank means not on the team." });
    });
  };
  const coverage = () => need(mv => panel("Trades and pickups", table("mvc", [{ k: "s", l: "Season", h: x => yr(x.s) }, { k: "t", l: "Trades" }, { k: "e", l: "ESPN's count" }, { k: "k", l: "With players listed" }, { k: "a", l: "Pickups" }, { k: "w", l: "Weeks of lineups" }], mv.years.map(s => { const q = mv.season.get(s), l = (mv.allTrades||mv.trades).filter(t => t.s === s); return { s, t: l.length, e: q.official.trades, k: l.filter(t => t.known).length, a: q.adds.length, w: Math.max(...Object.values(q.lineups).map(w => Object.keys(w).length)) }; }), { sort: "s", csv: false }), { note: `Only completed moves are saved. Offers that were declined or withdrawn never leave ESPN. Last checked ${mv.refreshed}.` }));
  return { P, forGame, forSeason, forManager, forPair, coverage, startForManager: LA.forManager, startForSeason: LA.forSeason };
}
