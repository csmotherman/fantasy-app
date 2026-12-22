{
const { L, C, full, teams, regular, bracket, podium, active, careers, years, luck, h2h, streaks, sum, mean, alias } = window.STATS;
const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const minus = s => s.replace("-", "\u2212");
const fix = (v, d = 1) => minus(v.toFixed(d)), signed = (v, d = 1) => { const s = Math.abs(v).toFixed(d); return (+s === 0 ? "" : v > 0 ? "+" : "\u2212") + s; };
const pts2 = v => v.toFixed(2).replace(/\.?0+$/, ""), big = v => Math.round(v).toLocaleString("en-US");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, times = n => n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;
const rec = r => `${r.w}-${r.l}${r.t ? "-" + r.t : ""}`;
const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const slug = n => n.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const career = m => careers.find(c => c.manager === m);
const link = m => career(m)?.seasons ? `<a href="#manager-${slug(m)}">${esc(m)}</a>` : esc(m);
const desc = f => (a, b) => f(b) - f(a), asc = f => (a, b) => f(a) - f(b);
const won = Object.keys(podium).map(Number).sort((a, b) => a - b), lastWon = won.at(-1);
const down = [...years].reverse();
const when = g => g.type === "NONE" ? `week ${g.week}, ${g.season}` : `${g.season} playoffs`;

/* ---------- Saved choices ---------- */
const KEY = "league-history-v1";
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
let pts = { ...C.points, ...saved.pts }, former = !!saved.former;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ pts, former })); } catch {} };
const shown = m => former || active.has(m);

const LABEL = { title: "Championship", runnerUp: "Runner-up", third: "Third place", playoffs: "Making the playoffs", topScorer: "Top scorer", lastPlace: "Last place", netWin: "Each win above losses" };
const RANGE = { title: [0, 40, 1], lastPlace: [-10, 0, 1], netWin: [0, 2, .25] };
const legacy = r => sum(Object.keys(LABEL).map(k => k === "netWin" ? (r.w - r.l) * pts.netWin : Number(r[k] || 0) * pts[k]));
const ranked = () => careers.filter(c => c.seasons && shown(c.manager)).map(c => ({ ...c, pts: legacy(c) })).sort(desc(c => c.pts));

/* ---------- Drawings ---------- */
let uid = 0;
const METAL = { gold: ["#fff0b3", "#f5c542", "#a8710f"], silver: ["#ffffff", "#c9d2d6", "#76838a"], bronze: ["#ffd9b5", "#d58d53", "#7f4520"] };
function trophy(metal = "gold") {
  const [hi, mid, lo] = METAL[metal], g = "t" + uid++;
  return `<svg class="cup" viewBox="0 0 120 150" aria-hidden="true"><defs><linearGradient id="${g}"><stop offset="0" stop-color="${mid}"/><stop offset=".28" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient></defs>
  <path d="M30 24H12c0 26 10 40 28 42M90 24h18c0 26-10 40-28 42" fill="none" stroke="${mid}" stroke-width="7" stroke-linecap="round"/><path d="M90 24h18c0 26-10 40-28 42" fill="none" stroke="${lo}" stroke-width="7" stroke-linecap="round" opacity=".55"/>
  <path d="M26 10h68c0 42-8 66-27 74v18h-14V84C34 76 26 52 26 10z" fill="url(#${g})"/><ellipse cx="60" cy="11" rx="34" ry="6" fill="${lo}"/><ellipse cx="60" cy="10" rx="34" ry="5" fill="${hi}"/><ellipse cx="60" cy="11" rx="29" ry="3.500" fill="${lo}"/>
  <g transform="rotate(-24 60 46)"><path d="M41 46q19-19 38 0q-19 19-38 0z" fill="${lo}"/><path d="M52 46h16M56 42.500v7M60 42.500v7M64 42.500v7" stroke="${hi}" stroke-width="2" stroke-linecap="round"/></g>
  <path d="M42 102h36l5 12H37z" fill="url(#${g})"/><path d="M28 114h64v26H28z" fill="#3b2314"/><path d="M28 114h64v5H28z" fill="#6b4226"/><path d="M42 123h36v11H42z" fill="${mid}"/></svg>`;
}
const spoon = `<svg class="cup" viewBox="0 0 120 150" aria-hidden="true"><g transform="rotate(18 60 75)"><path d="M55 58h10l4 82a9 9 0 0 1-18 0z" fill="#a9703c"/><path d="M61 58h4l4 82a9 9 0 0 1-6 8z" fill="#7d4e25"/><ellipse cx="60" cy="36" rx="25" ry="32" fill="#c98d52"/><ellipse cx="60" cy="37" rx="17" ry="23" fill="#8f5c2e"/><path d="M44 30q4-16 16-17" fill="none" stroke="#efc08b" stroke-width="3" stroke-linecap="round"/></g></svg>`;
const ball = `<svg class="ball" viewBox="0 0 40 24" aria-hidden="true"><path d="M1 12Q20-9 39 12Q20 33 1 12z" fill="#a4532a"/><path d="M1 12Q20 33 39 12Q20 22 1 12z" fill="#7c3a1a"/><path d="M12 11h16M15 8v6M20 8v6M25 8v6" stroke="#fff" stroke-width="1.800" stroke-linecap="round"/></svg>`;
const ICON = {
  home: "M3 11l9-8 9 8v10h-6v-6H9v6H3z", trophies: "M7 3h10v2h4c0 5-2 8-5.500 8.500A5 5 0 0 1 13 15v3h4v3H7v-3h4v-3a5 5 0 0 1-2.500-1.500C5 13 3 10 3 5h4z", rankings: "M3 21v-8h5v8zM9.500 21V4h5v17zM16 21V10h5v11z",
  records: "M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM8 7v2h8V7zm0 4v2h8v-2z", more: "M4 5h16v3H4zM4 10.500h16v3H4zM4 16h16v3H4z", charts: "M3 3h3v15h15v3H3zM8 14l4-5 3 3 4-6 2 1.500-6 8.500-3-3-2 3z",
  seasons: "M4 5h3V3h2v2h6V3h2v2h3v16H4zm2 5v9h12v-9z", rivals: "M3 5l8 7-8 7zM21 5l-8 7 8 7z", luck: "M12 2l3 6.500 7 .800-5.200 4.700 1.500 7L12 17.500 5.700 21l1.500-7L2 9.300l7-.800z", guide: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.300 15h2.600v2.500h-2.600zM8 9.500C8 7 9.700 5.500 12 5.500s4 1.500 4 3.700c0 2.700-2.700 3-2.700 5.800h-2.600c0-3.600 2.600-4 2.600-5.700 0-.900-.500-1.500-1.300-1.500s-1.400.600-1.400 1.700z" };
const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ICON[k]}"/></svg>`;
const cups = n => n ? `<span class="cups" role="img" aria-label="${plural(n, "title")}">${Array(n).fill(icon("trophies")).join("")}</span>` : "";
const how = (id, text = "How this works") => `<a class="how" href="#guide-${id}">${text}</a>`;
const head = (t, sub = "", extra = "") => `<div class="title"><h1 tabindex="-1">${t}</h1>${sub ? `<p>${sub}</p>` : ""}${extra}</div>`;
const formerBox = `<label class="toggle"><input type="checkbox" id="former"> Include former managers</label>`;

/* ---------- Charts ---------- */
const width = () => Math.min(1160, document.documentElement.clientWidth) - (innerWidth < 760 ? 64 : 104);
let star = null;                                                  // the manager picked out on line charts
const starPick = who => `<label class="pickone">Highlight <select id="star">${who.map(m => `<option${m === star ? " selected" : ""}>${esc(m)}</option>`).join("")}</select></label>`;
function lines(series, xs, { flip = false, lo, hi, step, fmt = v => v, h = 320 }) {
  const w = width(), l = 38, r = 24, t = 16, b = 30, x = i => l + (w - l - r) * (xs.length < 2 ? .5 : i / (xs.length - 1)), y = v => t + (h - t - b) * (flip ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo));
  let grid = ""; for (let v = lo; v <= hi + 1e-9; v += step) grid += `<path d="M${l} ${y(v)}H${w - r}" class="g"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  const draw = s => { let d = "", pen = false; s.v.forEach((v, i) => { if (v === null) pen = false; else { d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; } });
    const on = s.m === star; return `<g class="ln${on ? " on" : ""}"><path d="${d}"/>${s.v.map((v, i) => v === null ? "" : `<circle cx="${x(i)}" cy="${y(v)}" r="${on ? 6 : 4}" data-tip="${esc(s.m)}, ${xs[i]}: ${fmt(v)}"/>${on ? `<text class="val" x="${x(i)}" y="${y(v) + (y(v) < 40 ? 22 : -12)}" text-anchor="middle">${fmt(v)}</text>` : ""}`).join("")}</g>`; };
  return `<svg class="plot" width="${w}" height="${h}" role="img" aria-label="Line chart, ${esc(star)} highlighted">${grid}${xs.map((v, i) => `<text x="${x(i)}" y="${h - 8}" text-anchor="middle">${w < 460 ? "\u2019" + String(v).slice(2) : v}</text>`).join("")}${[...series].sort((a, b) => (a.m === star) - (b.m === star)).map(draw).join("")}</svg>`;
}
function scatter(rows) {
  const w = width(), h = Math.min(460, Math.max(330, w * .55)), l = 42, r = 18, t = 16, b = 44, xs = rows.map(c => c.ppg), ys = rows.map(c => c.pct);
  const pad = (a, p) => [Math.min(...a) - p, Math.max(...a) + p], [x0, x1] = pad(xs, 1.500), [y0, y1] = pad(ys, 4), X = v => l + (w - l - r) * (v - x0) / (x1 - x0), Y = v => t + (h - t - b) * (y1 - v) / (y1 - y0), mx = mean(xs), boxes = rows.map(c => [X(c.ppg) - 8, Y(c.pct) - 8, X(c.ppg) + 8, Y(c.pct) + 8]);
  const marks = rows.map(c => { const cx = X(c.ppg), cy = Y(c.pct), tw = c.manager.length * 7.500; let best;
    for (const [dx, dy] of [[12, 5], [-12 - tw, 5], [-tw / 2, -13], [-tw / 2, 24], [12, -10], [12, 20], [-12 - tw, -10], [-12 - tw, 20]]) { const q = [cx + dx, cy + dy - 12, cx + dx + tw, cy + dy + 3]; if (q[0] < l || q[2] > w || boxes.some(o => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1])) continue; best = [cx + dx, cy + dy]; boxes.push(q); break; }
    return `<circle cx="${cx}" cy="${cy}" r="7" class="${c.title ? "gold" : "dot"}" data-tip="${esc(c.manager)}: ${fix(c.ppg)} points a game, ${fix(c.pct, 0)}% wins"/>${best ? `<text class="nm" x="${best[0]}" y="${best[1]}">${esc(c.manager)}</text>` : ""}`; }).join("");
  return `<svg class="plot" width="${w}" height="${h}" role="img" aria-label="Scoring against winning"><path d="M${X(mx)} ${t}V${h - b}M${l} ${Y(50)}H${w - r}" class="g mid"/><text x="${l}" y="${h - 10}">Fewer points a game</text><text x="${w - r}" y="${h - 10}" text-anchor="end">More points a game</text><text x="${l - 6}" y="${Y(50) + 4}" text-anchor="end">50%</text><text x="${l - 6}" y="${t + 8}" text-anchor="end">Wins</text>${marks}</svg>`;
}
const bars = (rows, max = Math.max(...rows.map(r => r.v))) => `<ol class="bars">${rows.map(r => `<li><span>${link(r.m)}</span><span class="yard"><i style="width:${Math.max(0, r.v) / (max || 1) * 100}%"></i></span><b>${r.t}</b></li>`).join("")}</ol>`;
const panel = (title, body, note = "", cls = "") => `<section class="panel ${cls}"><h2>${title}</h2>${note ? `<p class="note">${note}</p>` : ""}${body}</section>`;

/* ---------- Facts for the home page ---------- */
function facts() {
  const f = [], c = careers.filter(x => x.seasons), byPct = c.filter(x => x.n > 40).sort(desc(x => x.pct));
  const noTitle = c.filter(x => !x.title).sort(desc(x => x.w))[0];
  if (noTitle) f.push(`${noTitle.manager} has the most wins without a title: ${noTitle.w}, and still waiting.`);
  const under = c.filter(x => x.title && x.pct < 50).sort(desc(x => x.title))[0];
  if (under) f.push(`${under.manager} has won the title ${times(under.title)} despite a losing career record of ${rec(under)}.`);
  f.push(`${byPct[0].manager} has the best winning percentage of anyone with 40 games: ${fix(byPct[0].pct)}%.`);
  const never = c.filter(x => !x.playoffs && x.seasons > 2)[0];
  if (never) f.push(`${never.manager} has played ${never.seasons} seasons and never made the playoffs.`);
  won.forEach((y, i) => { if (i && podium[y][0] === podium[won[i - 1]][0]) f.push(`${podium[y][0]} won back-to-back titles in ${won[i - 1]} and ${y}.`); });
  const lost = [...c].sort(desc(x => x.runnerUp))[0];
  if (lost.runnerUp > 1) f.push(`Nobody has lost more finals than ${c.filter(x => x.runnerUp === lost.runnerUp).map(x => x.manager).join(" and ")}, with ${lost.runnerUp}${c.filter(x => x.runnerUp === lost.runnerUp).length > 1 ? " each" : ""}.`);
  if (full) {
    const rob = regular.filter(g => g.me < g.opp).sort(desc(g => g.me))[0], close = regular.filter(g => g.me > g.opp).sort(asc(g => g.me - g.opp))[0], hs = [...c].sort(desc(x => x.highs))[0];
    f.push(`${rob.m} once scored ${pts2(rob.me)} and lost, against ${rob.o} in ${when(rob)}.`, `${close.m} beat ${close.o} by just ${pts2(close.me - close.opp)} in ${when(close)}.`, `${hs.manager} has had the top score of the week ${hs.highs} times, more than anyone.`);
  }
  return f;
}
let factAt = 0;

/* ---------- Pages ---------- */
const PAGES = {
  home: ["Home", ""], trophies: ["Trophies", "Every champion, runner-up and award"], rankings: ["Rankings", "All-time managers and career stats"], records: ["Records", "The best and worst ever"],
  charts: ["Charts", "The league's history in pictures"], seasons: ["Seasons", "Standings and results by year"], ...(full ? { rivals: ["Rivals", "Head-to-head records"], luck: ["Luck", "Who the schedule helped and hurt"] } : {}), guide: ["Stats guide", "What every number means"] };
const VIEW = {};

const lane = (n, w) => 600 + n * w;
VIEW.home = () => {
  const [a, b] = podium[lastWon], t = teams.find(t => t.season === lastWon && t.title), r = ranked(), n = careers.filter(c => c.seasons).length, f = facts(), played = full ? regular.length / 2 : sum(careers.map(c => c.n)) / 2;
  const nums = [["Seasons", years.length], ["Regular-season games", big(played)], ["Managers", n], ["Different champions", new Set(won.map(y => podium[y][0])).size]];
  if (full) nums.push(["Points scored", big(sum(regular.map(g => g.me)))], ["Average score", fix(mean(regular.map(g => g.me)))]);
  return `<div class="hero"><svg class="field" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 185h1200v235H0z" fill="#17684a"/>${[...Array(14)].map((_, i) => i % 2 ? "" : `<path d="M${lane(i - 7, 95)} 185H${lane(i - 6, 95)}L${lane(i - 6, 330)} 420H${lane(i - 7, 330)}z" fill="#1c7553"/>`).join("")}${[...Array(15)].map((_, i) => `<path d="M${lane(i - 7, 95)} 185L${lane(i - 7, 330)} 420" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>`).join("")}<path d="M0 185h1200" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>${[120, 1010].map(x => `<ellipse cx="${x + 36}" cy="44" rx="190" ry="70" fill="#fff6cf" opacity=".09"/><path d="M${x + 36} 60V185" stroke="#0a2230" stroke-width="7"/>${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<circle cx="${x + (n % 4) * 24}" cy="${32 + (n >> 2) * 22}" r="8" fill="#fff9dd"/>`).join("")}`).join("")}</svg>
    <div class="in"><div><h1 tabindex="-1">${esc(L.name)}</h1><p class="champ">${esc(a)}</p><p>${lastWon === L.year ? "Champion" : "Defending champion"}${b ? `. Beat ${esc(b)} in the ${lastWon} final` : ""}${t ? ` after a ${rec(t)} season` : ""}.</p><p class="go"><a class="btn" href="#trophies">See the trophy room</a><a class="btn ghost" href="#records">Open the record book</a></p></div>${trophy()}</div></div>
  <div class="board"><dl class="in">${nums.map(([k, v]) => `<div><dd>${v}</dd><dt>${k}</dt></div>`).join("")}</dl></div>
  <div class="in page"><div class="duo">${panel("Top of the all-time rankings", `<ol class="podium">${[1, 0, 2].map(i => r[i] && `<li class="p${i + 1}"><a href="#manager-${slug(r[i].manager)}"><strong>${esc(r[i].manager)}</strong><span>${fix(r[i].pts)}</span></a><i>${i + 1}</i></li>`).filter(Boolean).join("")}</ol><a class="how" href="#rankings">Full rankings</a>`)}
    ${panel("Did you know?", `<p id="fact">${esc(f[factAt % f.length])}</p><button type="button" id="nextFact">Another one</button>`, "", "fact")}</div>
    <h2 class="gap">Explore the league</h2><ul class="tiles">${tiles()}</ul>
    ${panel("Titles by manager", titleChart())}</div>`;
};
const tiles = () => Object.entries(PAGES).filter(([k]) => k !== "home").map(([k, [t, d]]) => `<li><a href="#${k}">${icon(k)}<strong>${t}</strong><span>${d}</span></a></li>`).join("");
const titleChart = () => { const c = careers.filter(x => x.title).sort((a, b) => b.title - a.title || b.runnerUp - a.runnerUp); return `<ol class="titles">${c.map(x => `<li><span>${link(x.manager)}</span><span class="shelfrow">${x.titleYears.map(y => `<a href="#season-${y}">${trophy()}<b>${y}</b></a>`).join("")}</span></li>`).join("")}</ol>`; };

VIEW.more = () => head("All sections") + `<ul class="tiles">${tiles()}</ul>`;

VIEW.trophies = () => {
  const medals = careers.filter(c => c.title + c.runnerUp + c.third).sort((a, b) => b.title - a.title || b.runnerUp - a.runnerUp || b.third - a.third);
  const award = (title, note, key, art, val) => { const rows = down.map(y => { const t = teams.filter(t => t.season === y && t.done && key(t, y)); return t.length && { y, t }; }).filter(Boolean);
    return rows.length ? panel(title, `<div class="award">${art}<ol class="rows">${rows.map(({ y, t }) => `<li><a class="yr" href="#season-${y}">${y}</a><span>${t.map(x => link(x.manager)).join(", ")}</span><b>${val(t[0])}</b></li>`).join("")}</ol></div>`, note) : ""; };
  const edge = (f, k) => (t, y) => t[k] !== null && t[k] === f(...teams.filter(x => x.season === y).map(x => x[k] ?? 0));
  return head("Trophy room", "Every championship this league has handed out. Tap a trophy for that season.") +
    `<div class="case">${down.filter(y => podium[y]).map(y => { const [a, b, c] = podium[y], t = teams.find(t => t.season === y && t.title), fin = bracket.filter(g => g.season === y && g.m === a).sort(desc(g => g.week))[0];
      return `<a class="slot" href="#season-${y}">${trophy()}<span class="plaque"><b>${y}</b><strong>${esc(a)}</strong>${t ? `<small>${esc(t.team)}, ${rec(t)}</small>` : ""}<small>${fin && b ? `${pts2(fin.me)} to ${pts2(fin.opp)} over ${esc(b)}` : b ? `Beat ${esc(b)}` : ""}</small></span></a>`; }).join("")}</div>` +
    panel("Medal table", `<div class="scroll"><table class="medals"><thead><tr><th scope="col">Manager</th>${[["gold", "Titles"], ["silver", "Second"], ["bronze", "Third"]].map(([m, t]) => `<th scope="col">${trophy(m)}${t}</th>`).join("")}</tr></thead><tbody>${medals.map(c => `<tr><th scope="row">${link(c.manager)}</th>${["title", "runnerUp", "third"].map(k => `<td class="${c[k] ? "" : "zero"}">${c[k]}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`, "Former managers are included here, because titles last forever.") +
    `<div class="duo">${award("Best regular season", "The top seed heading into the playoffs.", t => t.seed === 1, trophy("silver"), rec)}${award("Scoring title", "Most points in the regular season.", t => t.topScorer, trophy("bronze"), t => fix(t.ppg) + " a game")}
    ${award("Luckiest season", "Most wins above what their scores deserved. " + how("luck"), edge(Math.max, "luck"), icon("luck"), t => signed(t.luck))}${award("The wooden spoon", "Last in the regular season.", t => t.lastPlace, spoon, rec)}</div>`;
};

let sortBy = "pts";
const COLS = [["pts", "Legacy", c => fix(c.pts)], ["seasons", "Seasons", c => c.seasons], ["w", "Record", rec], ["pct", "Win %", c => fix(c.pct)], ["title", "Titles", c => c.title], ["playoffs", "Playoffs", c => c.playoffs],
  ...(full ? [["pw", "Playoff W-L", c => `${c.pw}-${c.pl}`], ["ppg", "Points a game", c => fix(c.ppg)], ["papg", "Against", c => fix(c.papg)], ["vsAvg", "Scoring vs average", c => signed(c.vsAvg) + "%"], ["high", "Best game", c => pts2(c.high)], ["low", "Worst game", c => pts2(c.low)], ["highs", "Weekly highs", c => c.highs], ["luck", "Luck", c => signed(c.luck)], ["lastPlace", "Last places", c => c.lastPlace]] : []), ["topScorer", "Scoring titles", c => c.topScorer]];
const drive = r => { const top = Math.max(1, ...r.map(x => x.pts)); return `<ol class="drive">${r.map((x, i) => `<li><a href="#manager-${slug(x.manager)}"><span class="n">${i + 1}</span><strong>${esc(x.manager)}${cups(x.title)}</strong><b>${fix(x.pts)}</b><span class="yard">${x.pts > 0 ? `<i style="width:${x.pts / top * 92}%">${ball}</i>` : `<i class="sack">${ball}</i>`}</span></a></li>`).join("")}</ol>`; };
const statTable = () => { const col = COLS.find(c => c[0] === sortBy) || COLS[0]; return `<div class="scroll"><table class="stats-t"><thead><tr><th scope="col">Manager</th>${COLS.map(([k, t]) => `<th scope="col"${k === col[0] ? ' aria-sort="descending"' : ""}><button type="button" data-sort="${k}">${t}</button></th>`).join("")}</tr></thead><tbody>${ranked().sort(desc(c => c[col[0]])).map(c => `<tr><th scope="row">${link(c.manager)}</th>${COLS.map(([k, , f]) => `<td class="${k === col[0] ? "on" : ""}">${f(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; };
VIEW.rankings = () => head("All-time rankings", "Each manager's career as a drive down the field. Titles, playoffs and wins move the ball forward.", `<div class="tools"><button type="button" id="saveRank">Share image</button>${formerBox}${how("legacy", "How points work")}</div>`) +
  panel("Legacy points", `<div id="drive">${drive(ranked())}</div><details><summary>Change what counts</summary><div id="sliders">${sliders()}</div><button type="button" id="reset">Reset to league points</button></details>`) +
  panel("Career stats", `<div id="statTable">${statTable()}</div>`, "Tap a column to sort by it. Swipe sideways for more.") +
  (full ? panel("Best single seasons", `<ol class="rows">${teams.filter(t => shown(t.manager) && t.n).sort(desc(t => t.season_score)).slice(0, 10).map(t => `<li><a class="yr" href="#season-${t.season}">${t.season}</a><span>${link(t.manager)}<small>${rec(t)}, ${signed(t.vsAvg, 0)}% scoring${t.title ? ", champion" : t.runnerUp ? ", runner-up" : ""}</small></span><b>${fix(t.season_score)}</b></li>`).join("")}</ol>`, how("season")) : "");
const sliders = () => Object.keys(LABEL).filter(k => full || k !== "lastPlace").map(k => { const [lo, hi, st] = RANGE[k] || [0, 15, 1]; return `<label for="w-${k}">${LABEL[k]}<output id="o-${k}">${pts[k]}</output><input type="range" id="w-${k}" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${pts[k]}"></label>`; }).join("");

VIEW.records = () => {
  const c = careers.filter(x => x.seasons && shown(x.manager)), g = regular.filter(x => shown(x.m)), t = teams.filter(x => shown(x.manager) && x.done), wins = g.filter(x => x.me > x.opp), losses = g.filter(x => x.me < x.opp);
  const card = (title, rows) => rows.length ? `<div class="rec"><h3>${title}</h3><p class="top"><b>${rows[0].v}</b><span>${rows[0].who}<small>${rows[0].d}</small></span></p>${rows.length > 1 ? `<ol>${rows.slice(1, 5).map(r => `<li><b>${r.v}</b><span>${r.who}<small>${r.d}</small></span></li>`).join("")}</ol>` : ""}</div>` : "";
  const game = (list, by, v, d = x => `against ${esc(x.o)}, ${when(x)}`) => [...list].sort(by).slice(0, 5).map(x => ({ v: v(x), who: link(x.m), d: d(x) }));
  const seas = (by, v, d) => [...t].sort(by).slice(0, 5).map(x => ({ v: v(x), who: link(x.manager), d: `${x.season}, ${d(x)}` }));
  const life = (f, v, d, low) => c.filter(x => low || f(x) > 0).sort(low ? asc(f) : desc(f)).slice(0, 5).map(x => ({ v: v(x), who: link(x.manager), d: d(x) }));
  const run = win => streaks(win).filter(s => shown(s.m)).slice(0, 5).map(s => ({ v: s.n, who: link(s.m), d: `${when(s.from)} to ${when(s.to)}` })), span = x => plural(x.seasons, "season");
  const group = (id, title, note, cards) => cards.some(Boolean) ? `<section class="recs"><h2 id="r-${id}">${title}</h2>${note ? `<p class="note">${note}</p>` : ""}<div class="recgrid">${cards.join("")}</div></section>` : "";
  const wait = c.map(x => { const from = full ? Math.min(...teams.filter(q => q.manager === x.manager).map(q => q.season)) : null; const last = x.titleYears.at(-1); return { m: x.manager, n: last ? lastWon - last : x.seasons - (years.includes(L.year) && !podium[L.year] ? 1 : 0), last, from }; }).sort(desc(x => x.n)).slice(0, 5);
  return head("Record book", "The highs, the lows and the ones people would rather forget.", `<div class="tools">${formerBox}${how("records", "What counts")}</div>`) +
    group("game", "Single games", "Regular season only.", full ? [card("Highest score", game(g, desc(x => x.me), x => pts2(x.me))), card("Biggest blowout", game(wins, desc(x => x.me - x.opp), x => "+" + pts2(x.me - x.opp), x => `${pts2(x.me)} to ${pts2(x.opp)} over ${esc(x.o)}, ${when(x)}`)), card("Closest win", game(wins, asc(x => x.me - x.opp), x => pts2(x.me - x.opp), x => `over ${esc(x.o)}, ${when(x)}`)), card("Most points in a loss", game(losses, desc(x => x.me), x => pts2(x.me)))] : []) +
    group("season", "Single seasons", "", full ? [card("Best record", seas((a, b) => b.pct - a.pct || b.pf - a.pf, rec, x => esc(x.team))), card("Most points a game", seas(desc(x => x.ppg), x => fix(x.ppg), rec)), card("Best scoring against the league", seas(desc(x => x.vsAvg), x => signed(x.vsAvg) + "%", rec)), card("Most weekly high scores", seas(desc(x => x.highs), x => x.highs, rec))] : []) +
    group("streak", "Streaks", "Regular season, carrying over from one year to the next.", full ? [card("Longest winning streak", run(true)), card("Longest losing streak", run(false))] : []) +
    group("career", "Careers", "", [card("Most titles", life(x => x.title, x => x.title, x => x.titleYears.join(", "))), card("Most finals", life(x => x.title + x.runnerUp, x => x.title + x.runnerUp, x => `won ${x.title}, lost ${x.runnerUp}`)), card("Most wins", life(x => x.w, x => x.w, x => `${rec(x)} in ${span(x)}`)), card("Best winning percentage", life(x => x.pct, x => fix(x.pct) + "%", x => rec(x))), card("Most playoff trips", life(x => x.playoffs, x => x.playoffs, x => `in ${span(x)}`)), card("Most scoring titles", life(x => x.topScorer, x => x.topScorer, x => `in ${span(x)}`)),
      ...(full ? [card("Most points a game", life(x => x.ppg, x => fix(x.ppg), x => `${big(x.points)} in all`)), card("Most weekly high scores", life(x => x.highs, x => x.highs, x => `in ${plural(x.n, "game")}`))] : [])]) +
    (full ? group("playoffs", "Playoffs", "Championship bracket only.", [card("Most playoff wins", life(x => x.pw, x => x.pw, x => `${x.pw}-${x.pl} in the bracket`)), card("Biggest playoff win", game(bracket.filter(x => shown(x.m) && x.me > x.opp), desc(x => x.me - x.opp), x => "+" + pts2(x.me - x.opp), x => `over ${esc(x.o)}, ${x.season}`))]) : "") +
    group("shame", "Hall of shame", "", [...(full ? [card("Lowest score", game(g, asc(x => x.me), x => pts2(x.me))), card("Fewest points in a win", game(wins, asc(x => x.me), x => pts2(x.me), x => `beat ${esc(x.o)}, ${when(x)}`)), card("Worst record", seas((a, b) => a.pct - b.pct || a.pf - b.pf, rec, x => esc(x.team))), card("Most last places", life(x => x.lastPlace, x => x.lastPlace, x => `in ${span(x)}`))] : []), card("Most losses", life(x => x.l, x => x.l, x => rec(x))), card("Longest wait for a title", wait.map(x => ({ v: plural(x.n, "year"), who: link(x.m), d: x.last ? `last won in ${x.last}` : "never won" })))]);
};

VIEW.charts = () => {
  const r = ranked(), who = r.map(c => c.manager); if (!who.includes(star)) star = who[0];
  const cell = (m, y) => { const t = teams.find(t => t.manager === m && t.season === y), i = podium[y]?.indexOf(m) ?? -1; return t ? t.place : i >= 0 ? i + 1 : null; };
  const grid = `<div class="scroll"><table class="finish"><thead><tr><th></th>${years.map(y => `<th scope="col">${innerWidth < 760 ? "\u2019" + String(y).slice(2) : y}</th>`).join("")}</tr></thead><tbody>${who.map(m => `<tr><th scope="row">${link(m)}</th>${years.map(y => { const p = cell(m, y); return `<td class="${p ? p < 4 ? "f" + p : p <= C.playoffTeams ? "f4" : "fx" : "none"}">${p || ""}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
  let out = head("Charts", full ? "Pick a manager to light up their line." : "Titles, wins and playoff trips at a glance.", `<div class="tools">${full ? starPick(who) : ""}${formerBox}</div>`);
  if (full) {
    const race = who.map(m => { let s = 0; return { m, v: years.map(y => { const t = teams.find(t => t.manager === m && t.season === y); if (t) s += legacy(t); return t || s ? Math.round(s * 10) / 10 : null; }) }; }), all = race.flatMap(s => s.v).filter(v => v !== null), st = 20, lo = Math.floor(Math.min(0, ...all) / st) * st, hi = Math.ceil(Math.max(...all) / st) * st;
    const ny = years.filter(y => teams.some(t => t.season === y && t.place)), most = Math.max(...teams.map(t => t.place || 0));
    out += panel("The all-time race", lines(race, years, { lo, hi, step: st, fmt: v => minus(String(v)) }), "Legacy points building up season by season. " + how("legacy")) +
      panel("Where they finished", lines(who.map(m => ({ m, v: ny.map(y => cell(m, y)) })), ny, { flip: true, lo: 1, hi: most, step: 1, h: 380 }), "Final place each season, with first at the top.") +
      panel("Good, lucky or neither", scatter(r), "High and left means winning without scoring much. Low and right means scoring plenty and losing anyway. Gold dots have won a title.");
    const seasons = years.map(y => ({ y, v: mean(regular.filter(g => g.season === y).map(g => g.me)) })).filter(s => s.v), top = Math.max(...seasons.map(s => s.v));
    const lowAll = Math.min(...r.map(c => c.low)), highAll = Math.max(...r.map(c => c.high)), pos = v => (v - lowAll) / (highAll - lowAll) * 100;
    out += `<div class="duo">${panel("Average score by season", `<div class="cols">${seasons.map(s => `<div><b>${fix(s.v, 0)}</b><i style="height:${s.v / top * 150}px"></i><span>\u2019${String(s.y).slice(2)}</span></div>`).join("")}</div>`, "League-wide points per team per game.")}
      ${panel("Weekly high scores", bars([...r].sort(desc(c => c.highs)).map(c => ({ m: c.manager, v: c.highs, t: c.highs }))), "How often each manager had the best score of the week.")}</div>` +
      panel("Boom or bust", `<ol class="range">${[...r].sort(desc(c => c.ppg)).map(c => `<li><span>${link(c.manager)}</span><span class="rail"><i style="left:${pos(c.low)}%;right:${100 - pos(c.high)}%"></i><u style="left:${pos(c.ppg)}%"></u><em style="left:${pos(c.low)}%">${fix(c.low, 0)}</em><em style="left:${pos(c.high)}%">${fix(c.high, 0)}</em></span><b>${fix(c.ppg)}</b></li>`).join("")}</ol>`, "Worst game to best game, with a gold mark at the average.");
  }
  return out + panel("Finish by year", grid, full ? "Gold, silver and bronze are the top three. Outlined numbers made the playoffs." : "Top-three finishes. Every other place fills in with the full scores.") +
    `<div class="duo">${panel("Winning percentage", bars([...r].sort(desc(c => c.pct)).map(c => ({ m: c.manager, v: c.pct, t: fix(c.pct) + "%" })), 100), "Regular season.")}
    ${panel("How often they make the playoffs", bars([...r].sort(desc(c => c.playoffs / c.seasons)).map(c => ({ m: c.manager, v: c.playoffs / c.seasons * 100, t: `${c.playoffs} of ${c.seasons}` })), 100))}</div>`;
};

VIEW.seasons = VIEW.season = arg => {
  const y = years.includes(+arg) ? +arg : lastWon, rows = teams.filter(t => t.season === y).sort(asc(t => t.place || t.seed / 100)), p = podium[y];
  const list = rows.length ? rows.map(t => ({ n: t.place || "", m: t.manager, d: esc(t.team), r: rec(t), x: fix(t.ppg) })) : p ? p.map((m, i) => m && { n: i + 1, m, d: ["Champion", "Runner-up", "Third place"][i], r: "", x: "" }).filter(Boolean) : (L.current || []).map(t => ({ n: "", m: alias(t.manager), d: esc(t.team), r: rec(t), x: "" }));
  const b = bracket.filter(g => g.season === y && g.me > g.opp).sort(asc(g => g.week)), fin = b.length > 2 ? b.at(-1) : null, semis = fin ? b.slice(0, -1) : b, g = regular.filter(x => x.season === y);
  const tie = (x, t) => `<div class="tie"><small>${t}</small><p><strong>${link(x.m)}</strong><b>${pts2(x.me)}</b></p><p><span>${link(x.o)}</span><b>${pts2(x.opp)}</b></p></div>`;
  let extra = "";
  if (g.length) { const hi = [...g].sort(desc(x => x.me))[0], lo = [...g].sort(asc(x => x.me))[0], bl = [...g].sort(desc(x => x.me - x.opp))[0], lk = [...rows].sort(desc(t => t.luck)), top = [...rows].sort(desc(t => t.ppg))[0];
    extra = panel("Season awards", `<dl class="facts">${[["Most points", `${link(top.manager)}, ${fix(top.ppg)} a game`], ["Highest score", `${link(hi.m)}, ${pts2(hi.me)} in week ${hi.week}`], ["Lowest score", `${link(lo.m)}, ${pts2(lo.me)} in week ${lo.week}`], ["Biggest blowout", `${link(bl.m)} over ${link(bl.o)} by ${pts2(bl.me - bl.opp)}`], ["Luckiest", `${link(lk[0].manager)}, ${signed(lk[0].luck)} wins`], ["Unluckiest", `${link(lk.at(-1).manager)}, ${signed(lk.at(-1).luck)} wins`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`); }
  return head(`${y} season`, p ? `${esc(p[0])} won it all${p[1] ? `, beating ${esc(p[1])} in the final` : ""}.` : `The playoffs aren't finished, so the top ${C.playoffTeams} don't have final places yet.`) +
    `<div class="chips" role="group" aria-label="Season">${down.map(v => `<a href="#season-${v}"${v === y ? ' aria-current="true"' : ""}>${v}</a>`).join("")}</div>` +
    (semis.length ? panel("Playoff bracket", `<div class="bracket"><div>${semis.map((x, i) => tie(x, "Semifinal " + (i + 1))).join("")}</div><div class="last">${fin ? tie(fin, "Final") + `<div class="winner">${trophy()}<strong>${esc(fin.m)}</strong></div>` : `<p class="note">The final hasn't been played yet.</p>`}</div></div>`) : "") +
    panel(p ? "Final standings" : "Regular-season standings", `<ol class="rows wide">${list.map(r => `<li class="${r.n && r.n < 4 ? "f" + r.n : ""}"><b class="yr">${r.n}</b><span>${link(r.m)}<small>${r.d}</small></span><b>${r.r}${r.x ? `<small>${r.x} a game</small>` : ""}</b></li>`).join("")}</ol>`, rows.some(r => r.place > C.playoffTeams) ? `Places ${C.playoffTeams + 1} and below come from the regular season. ` + how("place", "Why") : "") + extra;
};

VIEW.manager = m => {
  const r = ranked(), c = career(m), at = r.findIndex(x => x.manager === m), mine = teams.filter(t => t.manager === m).sort(desc(t => t.season)), g = regular.filter(x => x.m === m);
  const s = [["All-time rank", at < 0 ? "Former" : ordinal(at + 1)], ["Legacy points", fix(legacy(c))], ["Record", rec(c)], ["Winning percentage", fix(c.pct) + "%"], ["Playoff trips", `${c.playoffs} of ${c.seasons}`], ["Finals", `${c.title + c.runnerUp}, won ${c.title}`]];
  if (full) s.push(["Playoff record", `${c.pw}-${c.pl}`], ["Points a game", fix(c.ppg)], ["Career luck", signed(c.luck) + " wins"], ["Weekly highs", c.highs], ["Best game", pts2(c.high)], ["Worst game", pts2(c.low)]);
  const foes = full ? r.filter(x => x.manager !== m).map(x => ({ o: x.manager, ...h2h(m, x.manager) })).filter(h => h.list.length).sort(desc(h => (h.w + h.t / 2) / h.list.length)) : [];
  const p = Object.keys(podium).filter(y => podium[y].includes(m)).reverse(); let line = "";
  if (mine.filter(t => t.place).length > 1) { star = m; const ys = years.filter(y => teams.some(t => t.season === y && t.place)); line = panel("Finish by season", lines([{ m, v: ys.map(y => mine.find(t => t.season === y)?.place || null) }], ys, { flip: true, lo: 1, hi: Math.max(...teams.map(t => t.place || 0)), step: 1, h: 300 }), "First place is at the top."); }
  return head(esc(m), c.title ? `Champion in ${c.titleYears.join(", ").replace(/, (\d+)$/, " and $1")}.` : "Still looking for a first title.", c.title ? `<div class="shelfrow">${c.titleYears.map(y => `<a href="#season-${y}">${trophy()}<b>${y}</b></a>`).join("")}</div>` : "") +
    panel("Career", `<dl class="facts nums">${s.map(([k, v]) => `<div><dd>${v}</dd><dt>${k}</dt></div>`).join("")}</dl>`) + line +
    (foes.length ? panel("Against everyone", `<ol class="bars split">${foes.map(f => `<li><span>${link(f.o)}</span><span class="yard"><i style="width:${(f.w + f.t / 2) / f.list.length * 100}%"></i></span><b>${rec(f)}</b></li>`).join("")}</ol>`) : "") +
    panel("Every season", mine.length ? `<ol class="rows wide">${mine.map(t => `<li class="${t.place && t.place < 4 ? "f" + t.place : ""}"><b class="yr">${t.place ? ordinal(t.place) : "\u2013"}</b><span><a href="#season-${t.season}">${t.season}</a><small>${esc(t.team)}</small></span><b>${rec(t)}<small>${fix(t.ppg)} a game</small></b></li>`).join("")}</ol>` : p.length ? `<ol class="rows">${p.map(y => `<li class="f${podium[y].indexOf(m) + 1}"><b class="yr">${ordinal(podium[y].indexOf(m) + 1)}</b><span><a href="#season-${y}">${y}</a></span></li>`).join("")}</ol>` : `<p>No top-three finishes yet.</p>`, mine.length ? "" : "Top-three finishes.");
};

let duo = [];
VIEW.rivals = () => {
  const who = ranked().map(r => r.manager); if (duo.length < 2 || !duo.every(m => who.includes(m))) duo = who.slice(0, 2);
  const [a, b] = duo, h = h2h(a, b), sel = i => `<select id="r${i}" aria-label="${i ? "Second" : "First"} manager">${who.map(m => `<option${m === duo[i] ? " selected" : ""}>${esc(m)}</option>`).join("")}</select>`;
  const gap = g => Math.abs(g.me - g.opp), pick = f => [...h.list].sort(f)[0], line = g => g.me === g.opp ? `Tied at ${pts2(g.me)}, ${when(g)}` : `${esc(g.me > g.opp ? a : b)}, ${pts2(Math.max(g.me, g.opp))} to ${pts2(Math.min(g.me, g.opp))}, ${when(g)}`, post = h.list.filter(g => g.type !== "NONE");
  const card = a === b ? `<p class="panel">Pick two different managers.</p>` : !h.list.length ? `<p class="panel">These two have never played.</p>` : `<div class="versus"><div><b>${h.w}</b><strong>${esc(a)}</strong></div><span>${h.t ? plural(h.t, "tie") : "wins"}</span><div><b>${h.l}</b><strong>${esc(b)}</strong></div></div>` +
    panel("The rivalry", `<dl class="facts">${[["Average score", `${fix(mean(h.list.filter(g => g.type === "NONE").map(g => g.me)))} to ${fix(mean(h.list.filter(g => g.type === "NONE").map(g => g.opp)))}`], ["Biggest win", line(pick(desc(gap)))], ["Closest game", line(pick(asc(gap)))], ["Playoff meetings", post.length ? `${post.length}, ${esc(a)} won ${post.filter(g => g.me > g.opp).length}` : "None yet"]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <h3>Every meeting</h3><ol class="meet">${[...h.list].sort((x, y) => x.season - y.season || x.week - y.week).map(g => `<li class="${g.me > g.opp ? "w" : g.me < g.opp ? "l" : ""}" data-tip="${esc(line(g))}">${g.me > g.opp ? "W" : g.me < g.opp ? "L" : "T"}</li>`).join("")}</ol>`, `From ${esc(a)}'s side. Tap a result for the score.`);
  const cell = (x, y) => { if (x === y) return "<td></td>"; const q = h2h(x, y), n = q.list.length; if (!n) return "<td>\u2013</td>"; const d = (q.w - q.l) / n; return `<td style="background:color-mix(in oklab,var(--${d < 0 ? "cold" : "gold"}) ${Math.round(Math.abs(d) * 80)}%,var(--deep));${d > .7 ? "color:#0a2a1e" : ""}"><button type="button" data-a="${esc(x)}" data-b="${esc(y)}" aria-label="${esc(x)} against ${esc(y)}, ${rec(q)}">${rec(q)}</button></td>`; };
  return head("Rivals", "Pick any two managers to settle it.", how("h2h", "What counts")) + `<div class="versuspick">${sel(0)}<span>against</span>${sel(1)}</div>` + card +
    panel("Everyone against everyone", `<div class="scroll"><table class="heat"><thead><tr><th></th>${who.map(m => `<th scope="col">${esc(m)}</th>`).join("")}</tr></thead><tbody>${who.map(x => `<tr><th scope="row">${esc(x)}</th>${who.map(y => cell(x, y)).join("")}</tr>`).join("")}</tbody></table></div>`, "Read across. Each row is that manager's record. Tap one to open the rivalry.");
};

let luckYear = "career", luckRows = [];
VIEW.luck = () => {
  const c = ranked(), ts = teams.filter(t => shown(t.manager) && t.luck !== null).sort(desc(t => t.luck)), hi = ts[0], lo = ts.at(-1), up = years.filter(y => regular.some(g => g.season === y));
  luckRows = (luckYear === "career" ? c.map(x => ({ m: x.manager, v: x.luck })) : ts.filter(t => t.season === +luckYear).map(t => ({ m: t.manager, v: t.luck }))).sort(desc(r => r.v));
  const lim = Math.max(.1, ...luckRows.map(r => Math.abs(r.v))), peak = Math.max(...ts.map(t => Math.abs(t.luck))), say = (t, k) => `<div><small>${k}</small><b>${signed(t.luck)}</b><strong>${link(t.manager)}, ${t.season}</strong><small>Won ${pts2(luck[t.manager][t.season].won)}, deserved ${fix(luck[t.manager][t.season].deserved)}</small></div>`;
  return head("Luck", "Some schedules are kinder than others. This is how many wins each manager got above, or below, what their scores deserved.", how("luck")) + `<div class="versus calm">${say(hi, "Luckiest season ever")}<span></span>${say(lo, "Unluckiest season ever")}</div>` +
    panel(luckYear === "career" ? "Career luck" : luckYear + " luck", `<div class="chips" role="group" aria-label="Year">${["career", ...[...up].reverse()].map(y => `<button type="button" data-y="${y}" aria-pressed="${String(y) === String(luckYear)}">${y === "career" ? "Career" : y}</button>`).join("")}</div><ol class="diverge">${luckRows.map(r => `<li><span>${link(r.m)}</span><span class="axis"><i class="${r.v < 0 ? "neg" : ""}" style="width:${Math.abs(r.v) / lim * 50}%"></i></span><b>${signed(r.v)}</b></li>`).join("")}</ol><button type="button" id="saveLuck">Share image</button>`) +
    panel("Every year", `<div class="scroll"><table class="heat"><thead><tr><th></th>${up.map(y => `<th scope="col">${y}</th>`).join("")}</tr></thead><tbody>${[...c].sort(desc(x => x.luck)).map(x => `<tr><th scope="row">${link(x.manager)}</th>${up.map(y => { const v = teams.find(t => t.manager === x.manager && t.season === y)?.luck; return v == null ? "<td></td>" : `<td style="background:color-mix(in oklab,var(--${v < 0 ? "cold" : "gold"}) ${Math.round(Math.abs(v) / peak * 85)}%,var(--deep));${v / peak > .7 ? "color:#0a2a1e" : ""}">${signed(v)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`);
};

VIEW.guide = arg => {
  const c = ranked()[0], parts = Object.keys(LABEL).filter(k => full || k !== "lastPlace").map(k => ({ k, n: k === "netWin" ? c.w - c.l : c[k], p: (k === "netWin" ? c.w - c.l : c[k]) * pts[k] }));
  const items = [
    ["legacy", "Legacy points", `<p>One number for a whole career. Managers earn points for what they do each season, and the points add up over time.</p><table class="calc"><thead><tr><th scope="col">What</th><th scope="col">Worth</th><th scope="col">${esc(c.manager)}</th><th scope="col">Points</th></tr></thead><tbody>${parts.map(x => `<tr><th scope="row">${LABEL[x.k]}</th><td>${signed(pts[x.k], x.k === "netWin" ? 2 : 0) || 0}</td><td>${minus(String(x.n))}</td><td>${fix(x.p, 2).replace(/\.?0+$/, "")}</td></tr>`).join("")}<tr class="sum"><th scope="row">Total</th><td></td><td></td><td>${fix(c.pts, 2).replace(/\.?0+$/, "")}</td></tr></tbody></table><p>A champion also gets the playoff points for that year. Longer careers have an edge, because points only build up. You can change the values on the <a href="#rankings">rankings page</a>.</p>`],
    ["place", "Final place", `<p>The top ${C.playoffTeams} come from the playoffs. Everyone else is placed by the regular season, because eliminated teams stop picking up players and consolation games don't mean much.</p>`],
    ["pct", "Winning percentage", `<p>Wins divided by games, with a tie counting as half a win. Regular season only. ${esc(c.manager)} is ${rec(c)}, which is ${fix(c.pct)}%.</p>`],
    ...(full ? [["vsavg", "Scoring vs average", `<p>How a team's points compare with the average team that same year. +10% means they scored a tenth more than average. This makes it fair to compare a high-scoring year with a low-scoring one.</p>`]] : []),
    ["luck", "Deserved wins and luck", `<p>You can score well and still lose if you run into the best team that week. To strip that out, each week your score is compared with every other team's.</p><p>If you outscore 6 of the other 9 teams, you deserved 6 out of 9, or 0.67 of a win. Add that up over the season to get deserved wins. <strong>Luck is actual wins minus deserved wins.</strong> Win 9 when you deserved 7 and your luck is +2.</p>`],
    ["season", "Best season score", `<p>Ranks single seasons. It adds scoring vs average, half of how far the winning percentage is above 50, and a bonus of 15 for the title or 7 for second place. For example, scoring 10% above average with a 70% record and a title is 10 + 10 + 15 = 35.</p>`],
    ["highs", "Weekly highs and scoring titles", `<p>A weekly high is the best score in the league that week. The scoring title goes to whoever has the most points over the whole regular season.</p>`],
    ["records", "What counts as a record", `<p>Single-game records and streaks use regular-season games only. Playoff rounds can run longer than a week, so their scores are kept separate. Consolation games never count.</p>`],
    ["h2h", "Head-to-head records", `<p>Regular-season games plus playoff games, including the third-place game. Consolation games between eliminated teams are left out.</p>`],
    ["who", "Who is included", `<p>Most pages show managers who are in the league this year. Use the "Include former managers" box to see everyone. Former managers always count toward league averages and past results.</p>`]];
  return head("Stats guide", "What every number on this site means, in plain English.") + `<nav class="chips" aria-label="Stats">${items.map(([id, t]) => `<a href="#guide-${id}"${id === arg ? ' aria-current="true"' : ""}>${t}</a>`).join("")}</nav>` + items.map(([id, t, b]) => `<section class="panel guide" id="g-${id}"><h2>${t}</h2>${b}</section>`).join("");
};

/* ---------- Share image ---------- */
async function shareCard(title, sub, rows) {
  try { await Promise.all([document.fonts.load("800 40px 'Barlow Condensed'"), document.fonts.load("600 30px Barlow")]); } catch {}
  const W = 1080, H = 260 + rows.length * 78, c = document.createElement("canvas"), x = c.getContext("2d"), top = Math.max(...rows.map(r => Math.abs(r.v))) || 1;
  c.width = W; c.height = H; x.fillStyle = "#0b3526"; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? "#0f4330" : "#0b3526"; x.fillRect(i * 120, 0, 120, H); }
  x.fillStyle = "#f5c542"; x.font = "800 84px 'Barlow Condensed', sans-serif"; x.fillText(title, 60, 120, W - 120);
  x.fillStyle = "#c3d6ca"; x.font = "500 29px Barlow, sans-serif"; x.fillText(sub, 60, 168, W - 120);
  rows.forEach((r, i) => { const y = 210 + i * 78, w = Math.max(4, Math.abs(r.v) / top * 440);
    x.textAlign = "left"; x.fillStyle = "#fff"; x.font = "600 32px Barlow, sans-serif"; x.fillText(r.l, 60, y + 38, 310);
    x.fillStyle = r.v < 0 ? "#ff8b6b" : r.gold ? "#f5c542" : "#f4f6ee"; x.fillRect(390, y + 10, w, 38); x.fillStyle = "#fff"; x.textAlign = "right"; x.font = "800 42px 'Barlow Condensed', sans-serif"; x.fillText(r.t, W - 60, y + 43); });
  const url = c.toDataURL("image/png"); let file = null;
  try { file = new File([Uint8Array.from(atob(url.split(",")[1]), ch => ch.charCodeAt(0))], "league.png", { type: "image/png" }); if (!navigator.canShare?.({ files: [file] })) file = null; } catch { file = null; }
  $("#shareImg").src = url; $("#shareImg").alt = `${title}: ` + rows.map(r => `${r.l} ${r.t}`).join(", "); $("#shareSave").href = url;
  $("#shareSend").hidden = !file; $("#shareSend").onclick = () => navigator.share({ files: [file] }).catch(() => {});
  $("#share").showModal();
}
$("#shareClose").addEventListener("click", () => $("#share").close());

/* ---------- Moving around ---------- */
const TABS = [["home", "Home"], ["trophies", "Trophies"], ["rankings", "Rankings"], ["records", "Records"], ["more", "More"]];
$("#tabs").innerHTML = TABS.map(([k, t]) => `<a href="#${k}">${icon(k)}${t}</a>`).join("");
$("#menu").innerHTML = Object.entries(PAGES).map(([k, [t]]) => `<a href="#${k}">${t}</a>`).join("");
$("#brand").textContent = L.name; document.title = `${L.name} league history`;
$("#updated").textContent = full ? `${L.sample ? "Preview with made-up scores." : `Scores updated ${L.updated}.`}` : "Results through 2025. Career totals through the 2026 regular season.";
if (L.sample) $("#sample").hidden = false;

function route(move) {
  const h = location.hash.slice(1), i = h.indexOf("-"), key = i < 0 ? h : h.slice(0, i); let arg = i < 0 ? "" : h.slice(i + 1), view = VIEW[key] && (key in PAGES || ["season", "manager", "more"].includes(key)) ? key : "home";
  if (view === "manager") { arg = careers.find(c => c.seasons && slug(c.manager) === arg)?.manager; if (!arg) view = "rankings"; }
  const m = $("#main"); m.className = view === "home" ? "" : "in page"; m.innerHTML = VIEW[view](arg);
  const page = view === "season" ? "seasons" : view === "manager" ? "rankings" : view, tab = TABS.some(t => t[0] === page) ? page : "more";
  for (const [box, on] of [["#tabs", tab], ["#menu", page]]) document.querySelectorAll(box + " a").forEach(a => a.hash === "#" + on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  document.querySelectorAll("#former").forEach(b => b.checked = former);
  document.querySelectorAll(".chips").forEach(c => { const a = c.querySelector("[aria-current],[aria-pressed=true]"); if (a) c.scrollLeft = a.offsetLeft - c.offsetLeft - 60; });
  tip.hidden = true;
  if (!move) return;
  const to = view === "guide" && arg && document.getElementById("g-" + arg);
  if (to) to.scrollIntoView(); else scrollTo(0, 0);
  m.querySelector("h1").focus({ preventScroll: true });
}
const stay = f => { const y = scrollY; f(); route(false); scrollTo(0, y); };
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (b.id === "nextFact") { const f = facts(); $("#fact").textContent = f[++factAt % f.length]; }
  else if (d.sort) { sortBy = d.sort; const s = $("#statTable .scroll").scrollLeft; $("#statTable").innerHTML = statTable(); $("#statTable .scroll").scrollLeft = s; $(`[data-sort="${sortBy}"]`).focus({ preventScroll: true }); }
  else if (b.id === "reset") { pts = { ...C.points }; save(); $("#sliders").innerHTML = sliders(); $("#drive").innerHTML = drive(ranked()); $("#statTable").innerHTML = statTable(); }
  else if (d.y) stay(() => luckYear = d.y);
  else if (d.a) { duo = [d.a, d.b]; route(true); }
  else if (b.id === "saveRank") shareCard("All-time rankings", L.name + ", legacy points", ranked().map(r => ({ l: r.manager, v: r.pts, t: fix(r.pts), gold: r.title })));
  else if (b.id === "saveLuck") shareCard("Luck", `${L.name}, ${luckYear === "career" ? "all years" : luckYear}, wins above or below deserved`, luckRows.map(r => ({ l: r.m, v: r.v, t: signed(r.v), gold: 1 })));
});
document.addEventListener("input", e => { const k = e.target.dataset?.k; if (!k) return; pts[k] = +e.target.value; $("#o-" + k).textContent = pts[k]; save(); $("#drive").innerHTML = drive(ranked()); $("#statTable").innerHTML = statTable(); });
document.addEventListener("change", e => { const t = e.target;
  if (t.id === "former") stay(() => { former = t.checked; save(); }); else if (t.id === "star") stay(() => star = t.value);
  else if (t.id === "r0" || t.id === "r1") stay(() => duo[+t.id[1]] = t.value); });

const tip = $("#tip");
const showTip = e => { const t = e.target.closest?.("[data-tip]"); if (!t) return tip.hidden = true; tip.textContent = t.dataset.tip; tip.hidden = false; const r = t.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px"; tip.style.top = (r.top > 60 ? r.top - tip.offsetHeight - 8 : r.bottom + 8) + "px"; };
addEventListener("pointerover", showTip); addEventListener("click", showTip); addEventListener("scroll", () => tip.hidden = true, { passive: true });
addEventListener("hashchange", () => route(true));
let wide = innerWidth, timer; addEventListener("resize", () => { if (innerWidth === wide) return; wide = innerWidth; clearTimeout(timer); timer = setTimeout(() => stay(() => {}), 150); });
route(false);
}
