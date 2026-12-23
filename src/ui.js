// Shared pieces: formatting, links, tables, charts, award art.
import { slug } from "./engine.js";
import { installVisualShares } from "./share.js";
export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const mi = s => s.replace("-", "\u2212"), D = "\u2013";
export const F = { n: v => v == null ? D : mi(Math.round(v).toLocaleString("en-US")), i: v => v == null ? D : mi(String(v)), d1: v => v == null ? D : mi(v.toFixed(1)), d2: v => v == null ? D : mi(v.toFixed(2)), d3: v => v == null ? D : mi(v.toFixed(3)), p: v => v == null ? D : (v * 100).toFixed(1) + "%", s1: v => v == null ? D : (v > 0 ? "+" : "") + mi(v.toFixed(1)), s2: v => v == null ? D : (v > 0 ? "+" : "") + mi(v.toFixed(2)), rec: r => r == null || r.w == null ? D : `${r.w}-${r.l}${r.t ? "-" + r.t : ""}` };
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
let E; export const setEngine = e => E = e;
const hue = id => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export const avatar = (m, size = 28) => { if (E.activeOnly && !E.active(m)) return ""; const n = E.manager.get(m)?.name || "?", p = n.replace(".", "").split(" "); return `<span class="av" style="--h:${hue(m)};--z:${size}px" aria-hidden="true">${esc((p[0][0] + (p.at(-1)[0] || "")).toUpperCase())}</span>`; };
export const name = m => esc(E.manager.get(m)?.name || m);
export const mgr = (m, av = false) => { const q = E.manager.get(m); if (E.activeOnly && q && !E.active(m)) return `<span class="dim">Former manager</span>`; return q ? `<a class="mg" href="#managers/${q.slug}">${av ? avatar(m, av === true ? 26 : av) : ""}<span>${esc(q.name)}</span></a>` : esc(m); };
export const yr = y => `<a href="#seasons/${y}">${y}</a>`;
export const gm = (id, t) => E?.activeOnly && E.gameById.has(id) && !E.involvesActive(E.gameById.get(id)) ? `<span class="dim">${t === "Matchup page" ? "Historical matchup" : t}</span>` : `<a href="#matchups/${id}">${t}</a>`;
export const when = g => g.type === "REG" ? `Week ${g.p}, ${g.s}` : `${g.round}, ${g.s}`;
export const tip = (id, t) => `<a class="tip" href="#guide/${id}" aria-label="What is ${esc(t || id)}?">?</a>`;
export const panel = (t, body, o = {}) => `<section class="panel ${o.cls || ""}"${o.id ? ` id="${o.id}"` : ""}>${t ? `<div class="ph"><h2>${t}${o.tip ? tip(o.tip, t) : ""}</h2>${o.more ? `<a class="more" href="#${o.more}">${o.moreText || "See all"}</a>` : ""}</div>` : ""}${o.note ? `<p class="note">${o.note}</p>` : ""}${body}</section>`;
export const na = (need, what = "This") => `<div class="na"><strong>${what === "This" ? "" : what + ": "}${what === "This" ? "Not" : "not"} available yet</strong><p>Needs ${need}. <a href="#coverage">See what's loaded</a></p></div>`;
export const kv = rows => `<dl class="kv">${rows.filter(Boolean).map(([k, v, s]) => `<div><dt>${k}</dt><dd>${v}</dd>${s ? `<small>${s}</small>` : ""}</div>`).join("")}</dl>`;
export const title = (t, sub = "", extra = "") => `<div class="title"><div><h1 tabindex="-1">${t}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${extra ? `<div class="acts">${extra}</div>` : ""}</div>`;
// Phones get one dropdown that shows every choice; wider screens get the row of tabs.
export const jump = (groups, cur) => `<label class="jump"><span>View</span><select data-jump>${groups.map(([g, l]) => { const o = l.map(([h, t]) => `<option value="${h}"${h === cur ? " selected" : ""}>${t}</option>`).join(""); return g ? `<optgroup label="${g}">${o}</optgroup>` : o; }).join("")}</select></label>`;
export const tabs = (base, list, cur, alone) => { const at = k => [base, k].filter(Boolean).join("/"), small = list.length < 4 || alone; return (small ? "" : jump([["", list.map(([k, t]) => [at(k), t])]], at(cur))) + `<nav class="tabs${small ? "" : " wide"}" aria-label="Sections">${list.map(([k, t]) => `<a href="#${at(k)}"${k === cur ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>`; };
export const board = (rows, o = {}) => `<ol class="board">${rows.map((r, i) => `<li><span class="rk r${r.rank ?? i + 1}">${r.rank ?? i + 1}</span>${r.label || mgr(r.m, 24)}<span class="c">${r.ctx || ""}</span><b>${r.v}</b></li>`).join("")}</ol>`;
export const opt = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(t)}</option>`).join("");

/* ---------- Award art: one shape per award ---------- */
const G = ["#f3dc9b", "#d9b24c", "#8a6414"], S = ["#f4f7f8", "#b9c4c9", "#6d7a80"], B = ["#f0c19a", "#c5814a", "#754522"], N = ["#a9e0c4", "#3f9f72", "#1b5a3f"];
let u = 0;
export function art(type, size = 44) {
  const c = { title: G, scoring: G, runnerUp: S, third: B, regTitle: N, weekly: G, poScoring: G }[type] || N, g = "a" + u++, f = `url(#${g})`;
  const shape = { title: `<path d="M9 9H4c0 8 4 12 10 13M39 9h5c0 8-4 12-10 13" fill="none" stroke="${c[1]}" stroke-width="2.500"/><path d="M11 5h26c0 15-3 24-10 27v5h-6v-5C14 29 11 20 11 5z" fill="${f}"/><path d="M15 9c0 8 1 13 4 17" stroke="${c[0]}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M17 37h14l2 6H15z" fill="${c[2]}"/>`,
    regTitle: `<path d="M24 3l17 5v14c0 11-7 18-17 23C14 40 7 33 7 22V8z" fill="${f}"/><path d="M24 11l3.500 7.500 8 .900-6 5.600 1.700 8L24 29l-7.200 4 1.700-8-6-5.600 8-.900z" fill="#0c1a13"/>`,
    scoring: `<path d="M4 24Q24-6 44 24Q24 54 4 24z" fill="${f}" transform="rotate(-28 24 24)"/><g transform="rotate(-28 24 24)" stroke="#1a1406" stroke-width="2.200" stroke-linecap="round"><path d="M15 24h18M19 20.500v7M24 20.500v7M29 20.500v7"/></g>`,
    weekly: `<circle cx="24" cy="24" r="20" fill="#1c2a22" stroke="${c[1]}" stroke-width="2.500"/><path d="M27 7L13 27h9l-2 14 15-21h-9z" fill="${f}"/>`,
    poScoring: `<path d="M25 3c3 9 14 13 14 26 0 10-7 16-15 16S9 39 9 30c0-7 5-10 6-17 4 2 6 5 6 9 4-5 6-11 4-19z" fill="${f}"/><path d="M24 26c2 5 7 6 7 11 0 4-3 7-7 7s-7-3-7-7c0-5 5-6 7-11z" fill="#101512"/>` }[type]
    || (type === "runnerUp" || type === "third" ? `<path d="M14 2h8l4 16h-7zM34 2h-8l-4 16h7z" fill="#2c6b4d"/><circle cx="24" cy="30" r="15" fill="${f}"/><circle cx="24" cy="30" r="11" fill="none" stroke="${c[2]}" stroke-width="1.500"/><text x="24" y="36" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="17" fill="#14100a">${type === "third" ? 3 : 2}</text>` : `<circle cx="24" cy="24" r="18" fill="#18231d" stroke="${c[1]}" stroke-width="2"/><path d="M24 13l3.400 7.200 7.600.900-5.600 5.300 1.500 7.700-6.900-3.900-6.900 3.900 1.500-7.700L13 21.100l7.600-.900z" fill="${f}"/>`);
  return `<svg class="art" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="${g}"><stop offset="0" stop-color="${c[1]}"/><stop offset=".35" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient></defs>${shape}</svg>`;
}

/* ---------- Tables: sort, search, columns, pages, CSV ---------- */
const store = new Map(), KEY = "bhs-tables";
let prefs = {}; try { prefs = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} };
export const clearTables = () => store.clear();
// cols: { k: key, l: label, v: row => sort value, h: row => html, g: glossary id, off: hidden at first, asc: sorts low to high first }
export function table(id, cols, rows, o = {}) {
  const p = prefs[id] || {}, st = { id, cols, rows, o, sort: cols.some(c => c.k === p.sort) ? p.sort : o.sort || null, dir: p.dir || o.dir || -1, page: 0, q: "", hidden: new Set(p.hidden || cols.filter(c => c.off).map(c => c.k)) };
  if (!cols.some(c => c.k === p.sort)) st.dir = o.dir || -1; store.set(id, st); return `<div class="tbl" data-t="${id}">${draw(st)}</div>`;
}
// Match the compact navigation breakpoint, including landscape phones and tablets.
const mobileTables = typeof matchMedia === "function" ? matchMedia("(max-width: 1079px)") : null;
// Put the identity column first on narrow screens, even when rank, date or draft
// pick precedes it on desktop. Keep the identity visible if columns were hidden.
export function visibleTableColumns(cols, hidden = new Set(), mobile = false) {
  const visible = cols.filter(c => !hidden.has(c.k));
  if (!mobile) return visible;
  const identity = cols.find(c => c.k === "m" || c.l === "Manager")
    || cols.find(c => c.l === "Opponent")
    || cols.find(c => c.l === "Champion")
    || cols.find(c => c.k === "player")
    || visible[0] || cols[0];
  return identity ? [identity, ...visible.filter(c => c !== identity)] : visible;
}
const val = (c, r) => c.v ? c.v(r) : r[c.k];
function pick(st) {
  let rows = st.rows; if (st.q) { const q = st.q.toLowerCase(); rows = rows.filter(r => (st.o.text ? st.o.text(r) : "").toLowerCase().includes(q)); }
  const c = st.cols.find(c => c.k === st.sort); if (c) rows = [...rows].sort((a, b) => { const x = val(c, a), y = val(c, b); if (x == null) return y == null ? 0 : 1; if (y == null) return -1; return st.dir * (typeof x === "string" ? x.localeCompare(y) : x - y); }); return rows;
}
function draw(st) {
  const { cols, o } = st, rows = pick(st), size = o.size || 25, pages = Math.ceil(rows.length / size), mobile = mobileTables?.matches ?? false, cs = visibleTableColumns(cols, st.hidden, mobile), show = rows.slice(st.page * size, (st.page + 1) * size), tools = [];
  if (o.text && st.rows.length > 8) tools.push(`<input type="search" id="q-${st.id}" data-q placeholder="${o.find || "Filter by name"}" aria-label="${o.find || "Filter by name"}" value="${esc(st.q)}">`);
  if (cols.length > 7) tools.push(`<details class="cols"><summary>Columns</summary><div>${cols.slice(1).filter(c => !mobile || c !== cs[0]).map(c => `<label><input type="checkbox" data-col="${c.k}"${st.hidden.has(c.k) ? "" : " checked"}> ${c.l}</label>`).join("")}</div></details>`);
  if (o.csv !== false) tools.push(`<button type="button" class="quiet" data-csv>Copy as CSV</button>`);
  const txt = new Set(cs.filter(c => st.rows.length > 0 && typeof val(c, st.rows.find(r => val(c, r) != null) || st.rows[0]) === "string").map(c => c.k)), al = c => txt.has(c.k) ? ' class="l"' : "";
  return `${tools.length ? `<div class="tt">${tools.join("")}</div>` : ""}<div class="scroll" tabindex="0" role="region" aria-label="${esc(o.label || "Table")}"><table class="data-table"><thead><tr>${cs.map(c => `<th scope="col"${al(c)}${st.sort === c.k ? ` aria-sort="${st.dir > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-s="${c.k}"${c.d ? ` title="${esc(c.d)}"` : ""}>${c.l}</button></th>`).join("")}</tr></thead><tbody>${show.map(r => `<tr${o.cls ? ` class="${o.cls(r)}"` : ""}>${cs.map((c, i) => i ? `<td${al(c)}>${c.h ? c.h(r) : F.i(val(c, r))}</td>` : `<th scope="row">${c.h ? c.h(r) : esc(val(c, r))}</th>`).join("")}</tr>`).join("") || `<tr><td class="none" colspan="${cs.length}">Nothing matches.</td></tr>`}</tbody></table></div>${pages > 1 ? `<div class="pg"><button type="button" data-p="-1"${st.page ? "" : " disabled"}>Previous</button><span>${st.page * size + 1} to ${Math.min(rows.length, (st.page + 1) * size)} of ${rows.length}</span><button type="button" data-p="1"${st.page + 1 < pages ? "" : " disabled"}>Next</button></div>` : ""}`;
}
const redraw = (box, st, focus) => { const x = box.querySelector(".scroll").scrollLeft, open = box.querySelector(".cols")?.open; box.innerHTML = draw(st); installVisualShares(box); box.querySelector(".scroll").scrollLeft = x; if (open) box.querySelector(".cols").open = true; if (focus) box.querySelector(focus)?.focus({ preventScroll: true }); };
const strip = h => { const d = document.createElement("div"); d.innerHTML = h; d.querySelectorAll(".av,svg").forEach(e => e.remove()); return d.textContent.trim().replace(/\u2212/g, "-"); };
export function wireTables(root, toast) {
  // On orientation changes, re-render just the tables. Sorting, filtering,
  // pagination and saved column preferences remain in the existing state.
  mobileTables?.addEventListener("change", () => {
    root.querySelectorAll(".tbl[data-t]").forEach(box => {
      const st = store.get(box.dataset.t);
      if (!st) return;
      redraw(box, st);
      box.querySelector(".scroll").scrollLeft = 0;
    });
  });
  const at = e => { const box = e.target.closest?.(".tbl"); return box && store.has(box.dataset.t) ? [box, store.get(box.dataset.t)] : []; };
  root.addEventListener("click", async e => { const [box, st] = at(e), b = e.target.closest("button"); if (!st || !b) return;
    if (b.dataset.s) { const k = b.dataset.s, c = st.cols.find(c => c.k === k); if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = c.asc ? 1 : -1; } st.page = 0; prefs[st.id] = { ...prefs[st.id], sort: st.sort, dir: st.dir }; keep(); redraw(box, st, `[data-s="${k}"]`); }
    else if (b.dataset.p) { st.page += +b.dataset.p; redraw(box, st); box.scrollIntoView({ block: "nearest" }); }
    else if ("csv" in b.dataset) { const cs = st.cols, q = v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v, text = [cs.map(c => q(strip(c.l))), ...pick(st).map(r => cs.map(c => q(strip(String(c.h ? c.h(r) : val(c, r) ?? "")))))].map(r => r.join(",")).join("\n"); try { await navigator.clipboard.writeText(text); toast("Copied. Paste it into a spreadsheet."); } catch { toast("Your browser blocked copying."); } } });
  root.addEventListener("input", e => { const [box, st] = at(e); if (!st || !("q" in e.target.dataset)) return; st.q = e.target.value; st.page = 0; const p = e.target.selectionStart; redraw(box, st, "[data-q]"); try { box.querySelector("[data-q]").setSelectionRange(p, p); } catch {} });
  root.addEventListener("change", e => { const [box, st] = at(e), k = e.target.dataset?.col; if (!st || !k) return; st.hidden.has(k) ? st.hidden.delete(k) : st.hidden.add(k); prefs[st.id] = { ...prefs[st.id], hidden: [...st.hidden] }; keep(); redraw(box, st, `[data-col="${k}"]`); });
}

/* ---------- Charts: drawn at the width they are given ---------- */
export const INK = ["#5b9cf0", "#e98a4b", "#35b597", "#d9b24c"];
const queue = new Map(); let cid = 0;
export const chart = (draw, h = 260, label = "Chart", legend = []) => { const id = "c" + cid++; queue.set(id, { draw, h, label, legend }); return `<div class="chart" id="${id}" style="min-height:${h}px"></div>`; };
export function exportChartModel(el) {
  const c = queue.get(el?.id);
  if (!c) return null;
  const width=1000,height=Math.max(360,c.h);
  return {width,height,markup:c.draw(width,height),legend:c.legend};
}
export function mountCharts(root) { installVisualShares(root); const ro = new ResizeObserver(es => es.forEach(e => paint(e.target))); root.querySelectorAll(".chart").forEach(el => ro.observe(el)); for (const id of [...queue.keys()]) if (!root.querySelector("#" + id)) queue.delete(id); return ro; }
function paint(el) { const c = queue.get(el.id), w = Math.floor(el.clientWidth); if (!c || !w || el.dataset.w === String(w)) return; el.dataset.w = w; el.innerHTML = `<svg width="${w}" height="${c.h}" role="img" aria-label="${esc(c.label)}">${c.draw(w, c.h)}</svg>`; }
const nice = (lo, hi, n = 5) => { const raw = (hi - lo) / n || 1, m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(k => k * m >= raw) * m, a = []; for (let v = Math.floor(lo / s) * s; v < hi + s * .999; v += s) a.push(Math.round(v * 1e6) / 1e6); return a; };
// series: [{ name, v: [], color, on }]. With more than four lines, one is highlighted and the rest stay grey.
export const lines = (xs, series, o = {}) => (series.length > 1 && series.length <= 4 ? `<div class="legend">${series.map((s, i) => `<span><i style="background:${s.color || INK[i]}"></i>${esc(s.name)}</span>`).join("")}</div>` : "") + chart((w, h) => {
  const all = series.flatMap(s => s.v).filter(v => v != null), f = o.fmt || (v => v), t = o.flip ? Array.from({ length: Math.max(...all) }, (_, i) => i + 1) : nice(o.lo ?? Math.min(...all), o.hi ?? Math.max(...all)), lo = t[0], hi = t.at(-1), l = 44, r = 14, T = 14, b = 26, X = i => l + (w - l - r) * (xs.length < 2 ? .5 : i / (xs.length - 1)), Y = v => T + (h - T - b) * (o.flip ? (v - lo) / (hi - lo || 1) : (hi - v) / (hi - lo || 1)), every = Math.ceil(xs.length / Math.max(2, (w - 60) / (Math.max(...xs.map(x => String(x).length)) * 7 + 18)));
  return t.map(v => `<path class="g" d="M${l} ${Y(v)}H${w - r}"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${f(v)}</text>`).join("") + (o.mark != null ? `<path class="g mk" d="M${l} ${Y(o.mark)}H${w - r}"/>` : "") + xs.map((x, i) => i % every ? "" : `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${esc(x)}</text>`).join("") +
    [...series].map((s, i) => ({ ...s, c: s.color || (series.length > 4 ? s.on ? "#d9b24c" : "#4a5a51" : INK[i]) })).sort((a, b) => !!a.on - !!b.on).map(s => { let d = "", pen = 0; s.v.forEach((v, i) => { if (v == null) { if (!o.join) pen = 0; } else { d += `${pen ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = 1; } }); return `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="${s.on || series.length <= 4 ? 2.500 : 1.500}" stroke-linejoin="round"/>` + s.v.map((v, i) => v == null || (o.dots === false && !s.on) ? `` : `<circle cx="${X(i)}" cy="${Y(v)}" r="${xs.length > 30 ? 2 : 4}" fill="${s.c}" data-tip="${esc(s.name)}, ${esc(xs[i])}: ${esc(f(v))}"/>`).join(""); }).join("");
}, o.h || 260, o.label, series.length>4?[...series.filter(s=>s.on).map(s=>({name:s.name,color:s.color||"#d9b24c"})),{name:"Other series",color:"#4a5a51"}]:series.length>1?series.map((s,i)=>({name:s.name,color:s.color||INK[i]})):[]);
export const hist = (vals, o = {}) => chart((w, h) => { const t = nice(Math.min(...vals), Math.max(...vals), 12), n = t.slice(0, -1).map((a, i) => vals.filter(v => v >= a && (v < t[i + 1] || (i === t.length - 2 && v === t[i + 1]))).length), m = Math.max(...n), bw = (w - 20) / n.length, every = Math.ceil(t.length / (w / 44)); return n.map((c, i) => { const H = c / m * (h - 48); return `<rect x="${10 + i * bw + 1}" y="${h - 26 - H}" width="${Math.max(1, bw - 2)}" height="${H}" rx="2" fill="#3f9f72" data-tip="${t[i]} to ${t[i + 1]}: ${plural(c, o.unit || "week")}"/>${c && bw > 20 ? `<text x="${10 + (i + .5) * bw}" y="${h - 31 - H}" text-anchor="middle">${c}</text>` : ""}`; }).join("") + t.map((v, i) => i % every ? "" : `<text x="${10 + i * bw}" y="${h - 8}" text-anchor="middle">${v}</text>`).join(""); }, o.h || 200, o.label || "Distribution");
export const scatter = (pts, o) => chart((w, h) => { const xs = pts.map(p => p.x), ys = pts.map(p => p.y), tx = nice(Math.min(...xs), Math.max(...xs), Math.max(3, w / 120)), ty = nice(Math.min(...ys), Math.max(...ys)), l = 48, r = 14, T = 12, b = 42, X = v => l + (w - l - r) * (v - tx[0]) / (tx.at(-1) - tx[0]), Y = v => T + (h - T - b) * (ty.at(-1) - v) / (ty.at(-1) - ty[0]), used = pts.map(p => [X(p.x) - 6, Y(p.y) - 6, X(p.x) + 6, Y(p.y) + 6]);
  return ty.map(v => `<path class="g" d="M${l} ${Y(v)}H${w - r}"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${o.fy(v)}</text>`).join("") + tx.map(v => `<text x="${X(v)}" y="${h - 22}" text-anchor="middle">${o.fx(v)}</text>`).join("") + `<text x="${(w + l) / 2}" y="${h - 4}" text-anchor="middle">${o.xl}</text>` + (o.diag ? `<path class="g mk" d="M${X(Math.max(tx[0], ty[0]))} ${Y(Math.max(tx[0], ty[0]))}L${X(Math.min(tx.at(-1), ty.at(-1)))} ${Y(Math.min(tx.at(-1), ty.at(-1)))}"/>` : "") +
    pts.map(p => { const cx = X(p.x), cy = Y(p.y), tw = p.name.length * 6.800; let at; if (pts.length < 20) for (const [dx, dy] of [[9, 4], [-9 - tw, 4], [-tw / 2, -10], [-tw / 2, 19]]) { const q = [cx + dx, cy + dy - 11, cx + dx + tw, cy + dy + 3]; if (q[0] < l || q[2] > w || used.some(u => q[0] < u[2] && q[2] > u[0] && q[1] < u[3] && q[3] > u[1])) continue; used.push(q); at = [cx + dx, cy + dy]; break; } return `<circle cx="${cx}" cy="${cy}" r="5.500" fill="${p.hot ? "#d9b24c" : "#5f8f78"}" data-tip="${esc(p.tip || p.name)}"/>${at ? `<text class="nm" x="${at[0]}" y="${at[1]}">${esc(p.name)}</text>` : ""}`; }).join(""); }, o.h || 340, o.label);
export const bars = (rows, o = {}) => { const m = o.max ?? Math.max(...rows.map(r => Math.abs(r.v)), 1e-9), two = rows.some(r => r.v < 0); return `<ol class="bars${two ? " two" : ""}">${rows.map(r => `<li><span>${r.label || mgr(r.m)}</span><span class="tr"><i class="${r.v < 0 ? "neg" : r.hot ? "hot" : ""}" style="width:${Math.abs(r.v) / m * (two ? 50 : 100)}%"></i></span><b>${r.t}</b></li>`).join("")}</ol>`; };
export const heat = (rows, cols, cell, o = {}) => `<div class="scroll" tabindex="0" role="region" aria-label="${esc(o.label || "Heatmap")}"><table class="heat"><thead><tr><th></th>${cols.map(c => `<th scope="col">${c.l ?? c}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${r.l}</th>${cols.map(c => { const q = cell(r, c); return q ? `<td class="${q.cls || ""}" style="${q.a != null ? `--a:${Math.round(Math.min(1, Math.abs(q.a)) * 75)}%;--c:var(--${q.a < 0 ? "bad" : "good"})` : ""}"${q.tip ? ` data-tip="${esc(q.tip)}"` : ""}>${q.h}</td>` : `<td class="nil"></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;

/* ---------- Share images ---------- */
export async function card({ title, sub = "", rows, big }) {
  try { await Promise.all([document.fonts.load("700 40px 'Barlow Condensed'"), document.fonts.load("600 30px Barlow")]); } catch {}
  const c = document.createElement("canvas"), x = c.getContext("2d"), W = c.width = 1080, H = c.height = Math.max(560, (big ? 470 : 260) + rows.length * 76 + 90), fit = (t, px, y, wt, fam, max, X = 64) => { let s = px; do x.font = `${wt} ${s}px ${fam}`; while (x.measureText(t).width > max && --s > 18); x.fillText(t, X, y); }, BC = "'Barlow Condensed', sans-serif", BR = "Barlow, sans-serif";
  x.fillStyle = "#0d1310"; x.fillRect(0, 0, W, H); x.fillStyle = "#17382a"; x.fillRect(0, 0, W, 12); x.fillStyle = "#d9b24c"; x.fillRect(64, 0, 120, 12); x.strokeStyle = "#ffffff14"; x.lineWidth = 2; for (let i = 64; i < W; i += 34) { x.beginPath(); x.moveTo(i, H - 26); x.lineTo(i, H - (((i - 64) / 34) % 5 ? 16 : 6)); x.stroke(); }
  x.fillStyle = "#f1f4f0"; fit(title, 72, 118, 700, BC, W - 128); x.fillStyle = "#9fb0a6"; fit(sub, 30, 168, 500, BR, W - 128); let y = 214; if (big) { x.fillStyle = "#d9b24c"; fit(big, 190, 372, 700, BC, W - 128); y = 424; }
  rows.forEach((r, i) => { const Y = y + i * 76; if (i) { x.fillStyle = "#ffffff1a"; x.fillRect(64, Y - 8, W - 128, 2); } x.textAlign = "right"; x.fillStyle = r.hot ? "#d9b24c" : "#f1f4f0"; x.font = `700 40px ${BC}`; x.fillText(r.t, W - 64, Y + 42); const tw = x.measureText(r.t).width; x.textAlign = "left"; x.fillStyle = "#d5ddd7"; fit(r.l, 32, Y + 40, 600, BR, W - 160 - tw); }); x.fillStyle = "#7f9187"; x.font = `500 24px ${BR}`; x.fillText(E.L.name + " fantasy football history", 64, H - 44); return c.toDataURL("image/png");
}
