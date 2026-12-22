{
const L = window.LEAGUE, C = window.CONFIG;
const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const alias = n => C.aliases[n] || n;
const sum = a => a.reduce((x, y) => x + y, 0);
const signed = (v, d = 1) => { const s = Math.abs(v).toFixed(d); return (+s === 0 ? "" : v > 0 ? "+" : "\u2212") + s; };
const score = v => v.toFixed(2).replace(/\.?0+$/, "");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const rec = r => `${r.w}-${r.l}${r.t ? "-" + r.t : ""}`;
const full = Array.isArray(L.teams);

/* ---------- Work out seasons, places, luck ---------- */
let teams = [], games = [], podium = {}, active, base;

if (full) {
  teams = L.teams.map(t => ({ ...t, manager: alias(t.manager) }));
  games = L.games.map(g => ({ ...g, a: alias(g.a), b: alias(g.b) }));
  active = new Set(teams.filter(t => t.season === L.year).map(t => t.manager));
  for (const yr of new Set(teams.map(t => t.season))) {
    const rows = teams.filter(t => t.season === yr);
    const inPlayoffs = new Set(games.filter(g => g.season === yr && g.type === "WINNERS_BRACKET").flatMap(g => [g.a, g.b]));
    const done = inPlayoffs.size >= C.playoffTeams;          // regular season is over
    const avg = sum(rows.map(r => r.pf)) / rows.length, high = Math.max(...rows.map(r => r.pf));
    for (const r of rows) {
      r.playoffs = done && inPlayoffs.has(r.manager);
      r.place = r.playoffs ? r.finish : null;
      r.topScorer = done && r.pf === high;
      r.vsAvg = avg ? (r.pf / avg - 1) * 100 : 0;
      r.pct = (r.w + r.t / 2) / (r.w + r.l + r.t || 1) * 100;
    }
    if (done) rows.filter(r => !r.playoffs).sort((x, y) => x.seed - y.seed).forEach((r, i) => r.place = inPlayoffs.size + i + 1);
    const last = Math.max(...rows.map(r => r.place || 0));
    for (const r of rows) {
      r.lastPlace = done && r.place === last;
      r.season_score = r.vsAvg + (r.pct - 50) / 2 + (r.place === 1 ? 15 : r.place === 2 ? 7 : 0);
    }
    const p = [1, 2, 3].map(n => rows.find(r => r.place === n)?.manager);
    if (p[0]) podium[yr] = p;
  }
} else {
  podium = Object.fromEntries(Object.entries(L.podium).map(([y, p]) => [y, p.map(alias)]));
  active = new Set(L.active.map(alias));
}
for (const [y, p] of Object.entries(C.extraSeasons)) podium[y] ||= p.map(alias);

const names = new Set([...(full ? teams.map(t => t.manager) : L.career.map(c => alias(c.manager))), ...Object.values(podium).flat().filter(Boolean)]);
base = [...names].map(m => {
  const at = i => Object.values(podium).filter(p => p[i] === m).length;
  const mine = full ? teams.filter(t => t.manager === m) : L.career.filter(c => alias(c.manager) === m);
  const add = k => sum(mine.map(r => Number(r[k]) || 0));
  return { manager: m, seasons: full ? mine.length : add("seasons"), w: add("w"), l: add("l"), t: add("t"),
    title: at(0), runnerUp: at(1), third: at(2), playoffs: add("playoffs"), topScorer: add("topScorer"), lastPlace: add("lastPlace") };
});

// Luck: actual wins minus the wins your scores would earn against the whole league each week.
const luck = {};
{
  const weeks = {};
  for (const g of games) if (g.type === "NONE") (weeks[g.season + "-" + g.week] ||= []).push(g);
  for (const list of Object.values(weeks)) {
    const all = list.flatMap(g => [[g.a, g.ap, g.bp], [g.b, g.bp, g.ap]]);
    for (const [m, me, opp] of all) {
      const deserved = sum(all.map(o => o[1] < me ? 1 : o[1] === me ? .5 : 0)) - .5;
      const cell = (luck[m] ||= {})[list[0].season] ||= { won: 0, deserved: 0 };
      cell.won += me > opp ? 1 : me === opp ? .5 : 0;
      cell.deserved += deserved / (all.length - 1);
    }
  }
}
const luckOf = (m, y) => { const c = luck[m]?.[y]; return c ? Math.round((c.won - c.deserved) * 1e4) / 1e4 : null; };

/* ---------- Saved choices ---------- */
const KEY = "league-history-v1";
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
let pts = { ...C.points, ...saved.pts };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ pts, former: $("former").checked })); } catch {} };
const shown = m => $("former").checked || active.has(m);
$("former").checked = !!saved.former;

/* ---------- Helpers ---------- */
const slug = n => n.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const link = m => base.some(b => b.manager === m && b.seasons) ? `<a href="#manager-${slug(m)}">${esc(m)}</a>` : esc(m);
const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const points = v => v.toFixed(1).replace("-", "\u2212");
const pens = n => n ? `<span class="pens" role="img" aria-label="${plural(n, "title")}">${"<i></i>".repeat(n)}</span>` : "";
const years = [...new Set([...Object.keys(podium).map(Number), ...teams.map(t => t.season), L.year])].sort((a, b) => b - a);
const FINISH = ["Champion", "Runner-up", "Third place"];
const paint = (v, lim) => `background:color-mix(in oklab,var(--${v < 0 ? "unlucky" : "lucky"}) ${Math.round(Math.min(1, Math.abs(v) / lim) * 100)}%,var(--even))`;

/* ---------- Home ---------- */
function home() {
  const won = Object.keys(podium).map(Number), count = {};
  won.forEach(y => count[podium[y][0]] = (count[podium[y][0]] || 0) + 1);
  const most = Math.max(...Object.values(count)), lead = Object.keys(count).filter(m => count[m] === most);
  $("name").textContent = $("brand").textContent = L.name;
  $("finding").textContent = `${plural(won.length, "season")}, ${plural(Object.keys(count).length, "champion")}. ` +
    (lead.length === 1 ? `${lead[0]} has the most titles with ${most}.` : `${lead.join(" and ")} are tied with ${most} titles each.`);

  const y = Math.max(...won), [first, second] = podium[y];
  $("champ").href = "#season-" + y;
  $("champ").innerHTML = `<span>${y === L.year ? "Champion" : "Defending champion"}</span><b>${esc(first)}</b><span>${second ? `Beat ${esc(second)} in the ${y} final` : y}</span>${pens(count[first])}`;

  const top = ranked()[0];
  const about = { rankings: `${top.manager} leads with ${points(top.pts)} points`, season: `Every year from ${years.at(-1)} to ${years[0]}`,
    luck: "Who won more than their scores deserved", rivals: "Head-to-head records for any two managers", records: "Highest scores, blowouts and streaks" };
  $("sections").innerHTML = TABS.filter(([k]) => k !== "home").map(([k, t]) => `<li><a href="#${k}">${icon(k)}<span>${t}<small>${esc(about[k])}</small></span></a></li>`).join("");
  $("banners").innerHTML = years.map(v => `<li><a href="#season-${v}"><small>${v}</small><b>${podium[v] ? esc(podium[v][0]) : "In progress"}</b></a></li>`).join("");
}

/* ---------- Rankings ---------- */
const LABEL = { title: "Championship", runnerUp: "Runner-up", third: "Third place", playoffs: "Making the playoffs", topScorer: "Top scorer", lastPlace: "Last place", netWin: "Each win above losses" };
const RANGE = { title: [0, 40, 1], lastPlace: [-10, 0, 1], netWin: [0, 2, .25] };
const scored = b => ({ ...b, pts: sum(Object.keys(LABEL).map(k => k === "netWin" ? (b.w - b.l) * pts.netWin : b[k] * pts[k])) });
const ranked = () => base.filter(b => shown(b.manager) && b.seasons).map(scored).sort((a, b) => b.pts - a.pts);

function rankings() {
  const r = ranked(), top = Math.max(1, ...r.map(x => Math.abs(x.pts)));
  const row = (x, i) => `<li><a href="#manager-${slug(x.manager)}"><span class="n">${i + 1}</span><span class="who">${esc(x.manager)}${pens(x.title)}</span><span class="pts">${points(x.pts)}</span>
    <span class="track"><span class="bar${x.pts < 0 ? " neg" : ""}" style="width:${Math.abs(x.pts) / top * 100}%"></span></span><small>${rec(x)}, ${plural(x.playoffs, "playoff trip")} in ${plural(x.seasons, "season")}</small></a></li>`;
  $("ranks").innerHTML = r.map(row).join("");
  $("top3").innerHTML = r.slice(0, 3).map(row).join("");
  if (!full) return;
  $("bestWrap").hidden = false;
  $("best").innerHTML = teams.filter(t => shown(t.manager) && t.w + t.l + t.t).sort((a, b) => b.season_score - a.season_score).slice(0, 8)
    .map(t => `<li><b>${t.season}</b><span>${link(t.manager)}<small>${rec(t)}, ${signed(t.vsAvg, 0)}% scoring${t.place === 1 ? ", champion" : t.place === 2 ? ", runner-up" : t.playoffs && !t.place ? ", playoffs not finished" : ""}</small></span></li>`).join("");
}
function sliders() {
  $("sliders").innerHTML = Object.keys(LABEL).filter(k => full || k !== "lastPlace").map(k => {
    const [lo, hi, st] = RANGE[k] || [0, 15, 1];
    return `<label for="w-${k}">${LABEL[k]}<output id="o-${k}">${pts[k]}</output><input type="range" id="w-${k}" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${pts[k]}"></label>`;
  }).join("");
}
$("sliders").addEventListener("input", e => { const k = e.target.dataset.k; pts[k] = +e.target.value; $("o-" + k).textContent = pts[k]; save(); rankings(); });
$("reset").addEventListener("click", () => { pts = { ...C.points }; save(); sliders(); rankings(); });

/* ---------- One season ---------- */
function seasonView(y) {
  $("seasonTitle").textContent = y + " season";
  $("seasonPick").innerHTML = years.map(v => `<a href="#season-${v}"${v === y ? ' aria-current="true"' : ""}>${v}</a>`).join("");
  const p = podium[y], order = t => t.place || t.seed / 100;
  const rows = teams.filter(t => t.season === y).sort((a, b) => order(a) - order(b));
  const list = rows.length
    ? rows.map(t => ({ n: t.place || "", m: t.manager, d: `${t.team}, ${rec(t)}, ${Math.round(t.pf).toLocaleString("en-US")} points` }))
    : p ? p.map((m, i) => m && { n: i + 1, m, d: FINISH[i] }).filter(Boolean)
    : (L.current || []).map(t => ({ n: "", m: alias(t.manager), d: `${t.team}, ${rec(t)}` }));
  $("seasonBody").innerHTML = (p ? "" : `<p class="lede">The playoffs aren't finished, so the top ${C.playoffTeams} don't have final places yet.</p>`) +
    `<ol class="places">${list.map(r => `<li${r.n === 1 ? ' class="champ"' : ""}><b>${r.n}</b><span>${link(r.m)}<small>${esc(r.d)}</small></span></li>`).join("")}</ol>` +
    (rows.some(r => r.place > C.playoffTeams) ? `<p class="lede">Places ${C.playoffTeams + 1} and below come from the regular season, because eliminated teams stop using waivers.</p>` : "");
}

/* ---------- One manager ---------- */
function managerView(m) {
  const b = scored(base.find(x => x.manager === m)), r = ranked().findIndex(x => x.manager === m);
  $("mName").textContent = m;
  const finish = years.map(y => {
    const t = teams.find(t => t.season === y && t.manager === m), i = podium[y] ? podium[y].indexOf(m) : -1;
    return t ? { y, n: t.place, d: `${t.team}, ${rec(t)}`, going: t.playoffs && !t.place } : i >= 0 ? { y, n: i + 1, d: FINISH[i] } : null;
  }).filter(Boolean);
  const stats = [["Rank", r < 0 ? "Former" : ordinal(r + 1)], ["Points", points(b.pts)], ["Titles", b.title], ["Record", rec(b)], ["Playoff trips", `${b.playoffs} of ${b.seasons}`], ["Top scorer", plural(b.topScorer, "time")]];
  if (full) {
    stats.push(["Career luck", signed(sum(Object.keys(luck[m] || {}).map(y => luckOf(m, y)))) + " wins"]);
    const edge = h => (h.w - h.l) / h.list.length;
    const foes = ranked().filter(x => x.manager !== m).map(x => ({ o: x.manager, ...h2h(m, x.manager) })).filter(h => h.list.length > 3).sort((x, y) => edge(x) - edge(y));
    if (foes.length > 1) stats.push(["Toughest rival", `${foes[0].o} (${rec(foes[0])})`], ["Favorite opponent", `${foes.at(-1).o} (${rec(foes.at(-1))})`]);
  }
  $("mBody").innerHTML = `${pens(b.title)}<dl class="stats">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <h2>${full ? "Season by season" : "Top-three finishes"}</h2>` + (finish.length
    ? `<ol class="places">${finish.map(f => `<li${f.n === 1 ? ' class="champ"' : ""}><b>${f.n ? ordinal(f.n) : "\u2013"}</b><span><a href="#season-${f.y}">${f.y}</a><small>${esc(f.d)}${f.going ? ", playoffs not finished" : ""}</small></span></li>`).join("")}</ol>`
    : `<p class="lede">None yet.</p>`);
}

/* ---------- Luck ---------- */
let luckYear = "career", luckRows = [];
function luckView() {
  const ys = [...new Set(games.map(g => g.season))].sort((a, b) => b - a), all = Object.keys(luck).filter(shown);
  const total = m => sum(Object.keys(luck[m]).map(y => luckOf(m, y)));
  const cells = all.flatMap(m => Object.keys(luck[m]).map(y => ({ m, y, v: luckOf(m, y) }))).sort((a, b) => b.v - a.v);
  const say = (c, w) => { const k = luck[c.m][c.y]; return `<div><dt>${w}</dt><dd>${esc(c.m)}, ${c.y}</dd><small>Won ${score(k.won)}, deserved ${k.deserved.toFixed(1)}</small></div>`; };
  luckRows = all.map(m => ({ m, v: luckYear === "career" ? total(m) : luckOf(m, luckYear) })).filter(r => r.v !== null).sort((a, b) => b.v - a.v);
  const lim = Math.max(.1, ...luckRows.map(r => Math.abs(r.v))), peak = Math.max(...cells.map(c => Math.abs(c.v)));
  const up = [...ys].reverse(), rows = all.map(m => ({ m, v: total(m) })).sort((a, b) => b.v - a.v);
  $("luckBody").innerHTML = `<dl class="stats two">${say(cells[0], "Luckiest season")}${say(cells.at(-1), "Unluckiest season")}</dl>
    <div class="chips" role="group" aria-label="Year">${["career", ...ys].map(y => `<button type="button" data-y="${y}" aria-pressed="${String(y) === String(luckYear)}">${y === "career" ? "Career" : y}</button>`).join("")}</div>
    <ol class="diverge">${luckRows.map(r => `<li><span class="who">${link(r.m)}</span><span class="axis"><i class="${r.v < 0 ? "neg" : ""}" style="width:${Math.abs(r.v) / lim * 50}%"></i></span><b>${signed(r.v)}</b></li>`).join("")}</ol>
    <button type="button" id="saveLuck">Share image</button>
    <div class="wide"><h2>Every year at once</h2><table><thead><tr><th></th>${up.map(y => `<th scope="col">${y}</th>`).join("")}<th scope="col">Career</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r.m)}</th>${up.map(y => { const v = luckOf(r.m, y); return v === null ? "<td></td>" : `<td style="${paint(v, peak)}">${signed(v)}</td>`; }).join("")}<td><b>${signed(r.v)}</b></td></tr>`).join("")}</tbody></table></div>`;
}
$("luckBody").addEventListener("click", e => {
  if (e.target.dataset.y) {
    const x = document.querySelector("#luckBody .chips").scrollLeft;
    luckYear = e.target.dataset.y; luckView();
    const c = document.querySelector("#luckBody .chips"); c.scrollLeft = x; c.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
  } else if (e.target.id === "saveLuck") shareCard("Who got lucky", `${L.name}, ${luckYear === "career" ? "all years" : luckYear}, wins above or below deserved`, luckRows.map(r => ({ l: r.m, v: r.v, t: signed(r.v) })));
});

/* ---------- Rivals ---------- */
let duo = [];
const real = g => g.type !== "LOSERS_CONSOLATION_LADDER";      // consolation games don't count
function h2h(a, b) {
  const list = games.filter(g => real(g) && ((g.a === a && g.b === b) || (g.a === b && g.b === a)))
    .map(g => g.a === a ? { ...g, me: g.ap, opp: g.bp } : { ...g, me: g.bp, opp: g.ap });
  return { list, w: list.filter(g => g.me > g.opp).length, l: list.filter(g => g.me < g.opp).length, t: list.filter(g => g.me === g.opp).length };
}
function rivalView() {
  const who = ranked().map(r => r.manager);
  if (duo.length < 2 || !duo.every(m => who.includes(m))) duo = who.slice(0, 2);
  [0, 1].forEach(i => $("r" + i).innerHTML = who.map(m => `<option${m === duo[i] ? " selected" : ""}>${esc(m)}</option>`).join(""));
  duel();
}
function duel() {
  const [a, b] = duo, h = h2h(a, b), share = f => (f.w + f.t / 2) / f.list.length;
  const foes = ranked().map(r => r.manager).filter(m => m !== a).map(m => ({ m, ...h2h(a, m) })).filter(x => x.list.length).sort((x, y) => share(y) - share(x));
  $("allTitle").textContent = `${a} against everyone`;
  $("allRivals").innerHTML = foes.map(f => `<li><button type="button" data-m="${esc(f.m)}"${f.m === b ? ' aria-pressed="true"' : ""}><span>${esc(f.m)}</span><span class="split"><i style="width:${share(f) * 100}%"></i></span><b>${rec(f)}</b></button></li>`).join("");
  if (a === b || !h.list.length) return $("duel").innerHTML = `<div class="empty">${a === b ? "Pick two different managers." : "These two have never played."}</div>`;
  const gap = g => Math.abs(g.me - g.opp), by = f => [...h.list].sort(f)[0], post = h.list.filter(g => g.type !== "NONE");
  const line = g => g.me === g.opp ? `Tied at ${score(g.me)}, ${g.season}` : `${esc(g.me > g.opp ? a : b)}, ${score(Math.max(g.me, g.opp))} to ${score(Math.min(g.me, g.opp))}, week ${g.week} of ${g.season}`;
  $("duel").innerHTML = `<div class="versus"><div><b>${h.w}</b><span>${esc(a)}</span></div><span>${h.t ? plural(h.t, "tie") : "wins"}</span><div><b>${h.l}</b><span>${esc(b)}</span></div></div>
    <dl class="facts"><div><dt>Biggest win</dt><dd>${line(by((x, y) => gap(y) - gap(x)))}</dd></div><div><dt>Closest game</dt><dd>${line(by((x, y) => gap(x) - gap(y)))}</dd></div>
    <div><dt>Last meeting</dt><dd>${line(by((x, y) => y.season - x.season || y.week - x.week))}</dd></div>
    <div><dt>Playoff meetings</dt><dd>${post.length ? `${post.length}, ${post.filter(g => g.me > g.opp).length}-${post.filter(g => g.me < g.opp).length} for ${esc(a)}` : "None yet"}</dd></div></dl>`;
}
["r0", "r1"].forEach(id => $(id).addEventListener("change", () => { duo = [$("r0").value, $("r1").value]; duel(); }));
$("allRivals").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  duo[1] = b.dataset.m; $("r1").value = duo[1]; duel(); scrollTo(0, 0);
});

/* ---------- Records ---------- */
function recordView() {
  const sides = games.filter(g => g.type === "NONE").flatMap(g => [{ ...g, m: g.a, o: g.b, me: g.ap, opp: g.bp }, { ...g, m: g.b, o: g.a, me: g.bp, opp: g.ap }]).filter(g => shown(g.m));
  const pick = (list, f) => list.reduce((x, y) => !x || f(y) > f(x) ? y : x, null);
  const when = g => `week ${g.week} of ${g.season}`, wins = sides.filter(g => g.me > g.opp), losses = sides.filter(g => g.me < g.opp);
  const streak = win => { let best = { n: 0 }; const run = {};
    for (const g of [...sides].sort((x, y) => x.season - y.season || x.week - y.week)) {
      const s = run[g.m] ||= { n: 0 }; const hit = win ? g.me > g.opp : g.me < g.opp;
      if (hit) { if (!s.n) s.from = g; s.n++; if (s.n > best.n) best = { n: s.n, m: g.m, from: s.from, to: g }; } else s.n = 0; } return best; };
  const w = streak(true), l = streak(false), span = s => `${esc(s.m)}, ${when(s.from)} to ${when(s.to)}`;
  const hi = pick(sides, g => g.me), lo = pick(sides, g => -g.me), blow = pick(wins, g => g.me - g.opp), close = pick(wins, g => g.opp - g.me), robbed = pick(losses, g => g.me), ugly = pick(wins, g => -g.me);
  const vs = g => `${esc(g.m)} against ${esc(g.o)}, ${when(g)}`;
  $("recordBody").innerHTML = `<div class="book">` + [
    ["Highest score", score(hi.me), vs(hi)], ["Lowest score", score(lo.me), vs(lo)],
    ["Biggest blowout", "by " + score(blow.me - blow.opp), vs(blow)], ["Closest win", "by " + score(close.me - close.opp), vs(close)],
    ["Most points in a loss", score(robbed.me), vs(robbed)], ["Fewest points in a win", score(ugly.me), vs(ugly)],
    ["Longest winning streak", plural(w.n, "game"), span(w)], ["Longest losing streak", plural(l.n, "game"), span(l)],
  ].map(([t, v, d]) => `<div><h3>${t}</h3><b>${v}</b><p>${d}</p></div>`).join("") + "</div>";
}

/* ---------- Share image ---------- */
async function shareCard(title, sub, rows) {
  try { await Promise.all([document.fonts.load("700 40px Geist"), document.fonts.load("500 30px Geist")]); } catch {}
  const W = 1080, H = 250 + rows.length * 78, c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = W; c.height = H;
  x.fillStyle = "#2447e6"; x.fillRect(0, 0, W, H);
  x.fillStyle = "#fff"; x.font = "700 64px Geist, system-ui, sans-serif"; x.fillText(title, 60, 112, W - 120);
  x.font = "400 28px Geist, system-ui, sans-serif"; x.fillText(sub, 60, 162, W - 120);
  const top = Math.max(...rows.map(r => Math.abs(r.v))) || 1;
  rows.forEach((r, i) => {
    const y = 214 + i * 78;
    x.fillStyle = "#fff"; x.textAlign = "left"; x.font = "500 30px Geist, system-ui, sans-serif"; x.fillText(r.l, 60, y + 38, 330);
    x.fillStyle = r.v < 0 ? "#ffb3a8" : "#ffffff"; const w = Math.max(3, Math.abs(r.v) / top * 420); x.fillRect(410, y + 10, w, 38);
    x.fillStyle = "#ffd166"; for (let n = 0; n < (r.pens || 0); n++) { const px = 424 + w + n * 24; if (px > 885) break; x.beginPath(); x.moveTo(px, y + 17); x.lineTo(px + 20, y + 29); x.lineTo(px, y + 41); x.fill(); }
    x.fillStyle = "#fff"; x.textAlign = "right"; x.font = "600 34px Geist, system-ui, sans-serif"; x.fillText(r.t, W - 60, y + 42);
  });
  const url = c.toDataURL("image/png");
  $("shareImg").src = url; $("shareImg").alt = `${title}: ` + rows.map(r => `${r.l} ${r.t}`).join(", "); $("shareSave").href = url;
  let file = null;                                             // phones can send it straight to a chat
  try {
    file = new File([Uint8Array.from(atob(url.split(",")[1]), ch => ch.charCodeAt(0))], "league.png", { type: "image/png" });
    if (!navigator.canShare?.({ files: [file] })) file = null;
  } catch { file = null; }
  $("shareSend").hidden = !file;
  $("shareSend").onclick = () => navigator.share({ files: [file] }).catch(() => {});
  $("share").showModal();
}
$("saveRank").addEventListener("click", () => shareCard("All-time managers", L.name + ", legacy points", ranked().map(r => ({ l: r.manager, v: r.pts, t: points(r.pts), pens: r.title }))));
$("shareClose").addEventListener("click", () => $("share").close());

/* ---------- Pages ---------- */
const ICON = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", rankings: "M4 20v-7h4v7zM10 20V5h4v15zM16 20V10h4v10z", season: "M5 4h14v11l-7 6-7-6z",
  luck: "M12 3l2.600 6.200 6.400.5-4.900 4.200 1.500 6.500-5.600-3.500-5.600 3.500 1.500-6.500L3 9.700l6.400-.5z", rivals: "M4 5l7 7-7 7zM20 5l-7 7 7 7z", records: "M6 3h12v7a6 6 0 0 1-5 5.900V18h4v3H7v-3h4v-2.100A6 6 0 0 1 6 10z" };
// Luck, rivals and records need every game, so they appear once the full export is loaded.
const TABS = [["home", "Home"], ["rankings", "Rankings"], ["season", "Seasons"], ...(full ? [["luck", "Luck"], ["rivals", "Rivals"], ["records", "Records"]] : [])];
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
const DRAW = { home, rankings, luck: luckView, rivals: rivalView, records: recordView };
function route(first) {
  const h = location.hash.slice(1), who = h.startsWith("manager-") && base.find(b => b.seasons && slug(b.manager) === h.slice(8));
  let view = h in DRAW && (full || TABS.some(t => t[0] === h)) ? h : "home", tab = view;
  if (h === "season" || h.startsWith("season-")) {
    const y = +h.slice(7); view = tab = "season";
    seasonView(years.includes(y) ? y : years.find(v => podium[v]));
  } else if (who) { view = "manager"; tab = "rankings"; managerView(who.manager); }
  else DRAW[view]();
  document.querySelectorAll(".view").forEach(v => v.hidden = v.id !== "v-" + view);
  document.querySelectorAll("#tabs a").forEach(a => a.hash === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (view === "season") { const p = $("seasonPick"), c = p.querySelector("[aria-current]"); p.scrollLeft = c.offsetLeft - p.offsetLeft - 60; }
  if (!first) { scrollTo(0, 0); document.querySelector(`#v-${view} h1`).focus({ preventScroll: true }); }
}
$("tabs").innerHTML = TABS.map(([k, t]) => `<a href="#${k}">${icon(k)}${t}</a>`).join("");
$("former").addEventListener("change", () => { save(); rankings(); });
addEventListener("hashchange", () => route());
sliders(); rankings(); route(true);
$("updated").textContent = full ? `Scores updated ${L.updated}.` : "Results through 2025. Career totals through the 2026 regular season.";
}
