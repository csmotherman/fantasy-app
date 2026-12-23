// Loads the data, then handles routing, search, forms and sharing.
import config from "../config.js";
import { build } from "./engine.js";
import { buildRecords, CATS } from "./records.js";
import { pages } from "./pages.js";
import { SECTIONS, HELP, ALL, locate } from "./map.js";
import * as I from "./insights.js";
import { GUIDE } from "./guide.js";
import { setEngine, wireTables, clearTables, mountCharts, exportChartModel, card, esc, name, when, F } from "./ui.js";

import { renderVisualImage, visualShareTarget, exportFilename } from "./share.js";

const $ = s => document.querySelector(s), main = $("#main");
const NAV = [["home", "Home"], ...SECTIONS.map(s => [s.id, s.name])];
const ICON = { hall: "M6 3h12v2h3v3a5 5 0 0 1-4.300 4.900A6 6 0 0 1 13 15.900V18h4v3H7v-3h4v-2.100a6 6 0 0 1-3.700-3A5 5 0 0 1 3 8V5h3zM5 7v1a3 3 0 0 0 1 2.200V7zm14 0h-1v3.200A3 3 0 0 0 19 8z", home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", managers: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-7 2-7 5v2h14v-2c0-3-3-5-7-5zm8-2a3 3 0 1 0-1-5.800M17 13c3 0 5 2 5 4.500V20h-4", records: "M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zm3 4v2h8V7zm0 4v2h8v-2z", seasons: "M4 5h3V3h2v2h6V3h2v2h3v16H4zm2 5v9h12v-9z", more: "M4 6h16v2.500H4zM4 11h16v2.500H4zM4 16h16v2.500H4z" };
let toastT; const toast = t => { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 2600); };

// Old addresses keep working.
const OLD = [[/^trophies$/, "hall"], [/^hall\/history$/, "hall"], [/^hall\/managers$/, "personal"], [/^hall\/definitions$/, "hall/honors"], [/^rankings$/, "analytics/rankings"], [/^charts$/, "analytics"], [/^luck$/, "analytics/luck"], [/^rivals$/, "rivalries"], [/^more$/, "home"], [/^season$/, "seasons"], [/^season-(\d+)$/, "seasons/$1"], [/^manager-(.+)$/, "managers/$1"], [/^guide-pct$/, "guide/rates"], [/^guide-vsavg$/, "guide/index"], [/^guide-(season|highs)$/, "guide/awards"], [/^guide-records$/, "guide/games"], [/^guide-h2h$/, "guide/games"], [/^guide-who$/, "guide"], [/^guide-(.+)$/, "guide/$1"]];

let E, R, P, ro, last = null;
async function start() {
  let raw;
  try { const r = await fetch("data/league.json", { cache: "no-cache" }); if (!r.ok) throw Error(r.status); raw = await r.json(); }
  catch (e) { main.innerHTML = `<div class="na"><strong>The league data didn't load</strong><p>Check your connection and try again.</p><button type="button" onclick="location.reload()">Try again</button></div>`; console.error(e); return; }
  E = build(raw, config); setEngine(E); R = buildRecords(E); P = pages(E, R);
  $("#brand span").textContent = E.L.name; document.title = E.L.name + " league history";
  $("#nav").innerHTML = NAV.map(([k, t]) => `<a href="#${k}">${t}</a>`).join("");
  $("#sheet nav").innerHTML = [...SECTIONS, { name: "Help", pages: HELP }].map(s => `<section><h3>${s.name}</h3>${s.pages.map(([h, t]) => `<a href="#${h}">${t}</a>`).join("")}</section>`).join("");
  $("#foot").innerHTML = HELP.map(([k, t]) => `<a href="#${k}">${t}</a>`).join("") + `<span>Updated ${esc(E.L.refreshed)}. Unofficial fan site, not affiliated with ESPN.</span>`;
  addEventListener("hashchange", () => route(true)); route(false);
}

function route(moved) {
  let h = decodeURIComponent(location.hash.slice(1)) || "home"; const old = OLD.find(([r]) => r.test(h)); if (old) { h = h.replace(...old); history.replaceState(null, "", "#" + h); }
  const [path, query = ""] = h.split("?"), [page, a, b] = path.split("/"), q = new URLSearchParams(query); let html = null, err = false;
  clearTables(); ro?.disconnect(); $("#tip").hidden = true;
  try { html = P[page] ? P[page](a, b, q) : null; } catch (e) { console.error(e); err = true; }
  const at = locate(path), strip = at.section && html ? `<nav class="strip" aria-label="${at.section.name} pages">${at.section.pages.map(([k, t]) => `<a href="#${k}"${k === at.item ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>` : "";
  main.innerHTML = html != null ? strip + html : `<div class="na"><strong>${err ? "Something went wrong on this page" : "That page doesn't exist"}</strong><p>${err ? "The rest of the site still works." : "The link may be old, or the name may have changed."}</p><a class="btn" href="#home">Go home</a></div>`;
  const mark = (s, on) => document.querySelectorAll(s).forEach(x => on(x.hash.slice(1)) ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"));
  mark("#nav a,#tabs a", k => k === (at.section?.id || page)); mark("#sheet nav a", k => k === at.item);
  const h1 = main.querySelector("h1"); document.title = (h1 && page !== "home" ? h1.textContent.trim() + " | " : "") + E.L.name;
  ro = mountCharts(main); const cur = main.querySelectorAll(".chips [aria-current]"); cur.forEach(c => c.parentElement.scrollLeft = c.offsetLeft - c.parentElement.offsetLeft - 40);
  if ($("#sheet").open) $("#sheet").close(); if ($("#find").open) $("#find").close();
  const same = last === path; last = path; if (!moved || same) return;
  const to = page === "guide" && a && document.getElementById("g-" + a); if (to) to.scrollIntoView(); else scrollTo(0, 0); h1?.focus({ preventScroll: true });
}

/* ---------- Filters live in the address, so they survive refresh and can be shared ---------- */
const go = (path, o) => { const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== "" && v != null)).toString(), y = scrollY, id = document.activeElement?.name; location.hash = path + (q ? "?" + q : ""); setTimeout(() => { scrollTo(0, y); if (id) { const e = main.querySelector(`[name="${id}"]`); e?.focus({ preventScroll: true }); if (e?.type === "search") e.setSelectionRange(e.value.length, e.value.length); } }); };
let typing;
const submit = f => { const o = Object.fromEntries(new FormData(f)); if (f.dataset.q) { const old = new URLSearchParams(location.hash.split("?")[1] || ""); if (f.dataset.q === "finder" && (old.get("view") || "games") === o.view && old.get("sort")) o.sort = old.get("sort"); go(f.dataset.q, o); } else if ("duo" in f.dataset) { if(o.a===o.b){toast("Choose two different managers.");return;} location.hash = `rivalries/${o.a}/${o.b}` + (location.hash.includes("?") ? "?"+location.hash.split("?")[1] : ""); } else if ("cmp" in f.dataset) { const m = [...new Set([o.m0, o.m1, o.m2, o.m3].filter(Boolean))].join(","); ["m0", "m1", "m2", "m3"].forEach(k => delete o[k]); go("compare", { m, ...o }); } };
main.addEventListener("submit", e => { e.preventDefault(); submit(e.target); });
main.addEventListener("change", e => { const f = e.target.form; if ("jump" in e.target.dataset) return void (location.hash = e.target.value); if (e.target.id === "imp") return preview(e.target.files[0]); if (f && !("duo" in f.dataset) && e.target.type !== "search" && !e.target.closest(".tbl")) submit(f); });
main.addEventListener("input", e => { if (e.target.type === "search" && e.target.form) { clearTimeout(typing); typing = setTimeout(() => submit(e.target.form), 250); } });
wireTables(main, toast);

/* ---------- Import preview: runs the same checks as the site, saves nothing ---------- */
async function preview(file) {
  const out = $("#impOut"); if (!file) return;
  try { const n = JSON.parse(await file.text()); if (n.schema !== 2 || !Array.isArray(n.games)) throw Error("format"); const key = { teams: x => x.s + x.m, games: x => x.id, draft: x => [x.s, x.r, x.p].join() }, rows = Object.entries(key).map(([k, f]) => { const old = new Map((E.L[k] || []).map(x => [f(x), JSON.stringify(x)])), l = n[k] || []; return [k, l.filter(x => !old.has(f(x))).length, l.filter(x => old.has(f(x)) && old.get(f(x)) !== JSON.stringify(x)).length]; }), v = build({ ...n, verified: E.L.verified }, config).validate();
    out.innerHTML = `<ul class="plain">${rows.map(([k, a, u]) => `<li>${{ teams: "Team seasons", games: "Games", draft: "Draft picks" }[k]}: ${a} new, ${u} changed</li>`).join("")}</ul><p><strong>${v.issues.length ? v.issues.length + " problems to fix first" : "Passes every check"}</strong></p><ul class="plain">${v.issues.slice(0, 20).map(i => `<li class="bad">${i.s || ""} ${esc(i.t)}</li>`).join("")}</ul>`; }
  catch { out.innerHTML = "<p>That file isn't a league export this site can read.</p>"; }
}

/* ---------- Search ---------- */
let index; const norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const SKIP = new Set("vs and against the a an of in is was were are who whos what whats which how do does did for to my our has have had s season league page all time ever".split(" "));
const SAME = { blowouts: "blowout", brackets: "bracket", rival: "rivalry" };
function buildIndex() {
  const cut = t => norm(t).split(/[^a-z0-9@]+/).filter(Boolean), add = (t, k, s, h, w, also = "") => { const own = cut(t), n = [...own, ...cut(also)]; return { t, k, h, w, n, len: own.length, all: [...n, ...cut(s)] }; };
  const recent = y => (y - E.seasons[0].year) / 10, draft = y => E.L.draft?.some(d => d.s === y);
  return [
    ...ALL.map(([h, t, d, k]) => add(t, SECTIONS.find(s => s.pages.some(p => p[0] === h))?.name || "Help", d, h, SECTIONS.some(s => s.id === h) ? 7.3 : 7, k)),
    ...E.managers.filter(m => E.career(m.id).seasons).flatMap(m => [add(m.name, "Manager", m.teamNames.join(" "), "managers/" + m.slug, 6.5), ...[["trophies", "trophies", "awards cabinet titles"], ["games", "game log", "matchups results every game"], ["stats", "stats", "performance statistics"], ["playoffs", "playoffs", "postseason"], ["seasons", "season history", "years finishes"], ["records", "records and personal bests", "best"], ["draft", "draft picks", "drafted players"]].map(([k, t, s]) => add(`${m.name} ${t}`, "Manager", s, `managers/${m.slug}/${k}`, 3))]),
    ...E.seasons.flatMap(({ year: y }) => [add(y + " season", "Season", "recap champion " + (E.podium.get(y)?.map(name).join(" ") || ""), "seasons/" + y, 5 + recent(y)), ...[["standings", "standings", "table seeds final place last"], ["bracket", "playoffs", "bracket championship semifinals final"], ["weeks", "weekly results", "scores week"], ...(draft(y) ? [["draft", "draft", "draft board picks players"]] : [])].map(([k, t, s]) => add(`${y} ${t}`, "Season", s, `seasons/${y}/${k}`, 4 + recent(y)))]),
    ...R.filter(r => r.available).map(r => add(r.title, "Records, " + CATS.find(c => c[0] === r.cat)[1].toLowerCase().replace("hall of shame", "Hall of Shame"), r.desc + " " + r.holders.map(x => name(x.m)).join(" "), "records/" + r.id, 4)),
    ...E.managers.flatMap((m, i, l) => l.slice(i + 1).filter(o => E.h2h(m.id, o.id).n).map(o => add(`${m.name} vs ${o.name}`, "Rivalry", "rivalry head to head", `rivalries/${m.slug}/${o.slug}`, 5))),
    ...E.awards.filter(x => E.AWARDS[x.type].major).map(x => add(`${E.AWARDS[x.type].short}, ${x.s}: ${name(x.m)}`, "Award", E.AWARDS[x.type].name, "seasons/" + x.s, 2)),
    ...GUIDE(E).map(g => add(g.t, "Stats guide", "", "guide/" + g.id, 3)),
    ...E.games.map(g => add(`${name(g.a)} against ${name(g.b)}`, when(g), `${g.s} week ${g.p} ${g.round || ""} game matchup`, "matchups/" + g.id, 0))];
}
function results(q) {
  index ||= buildIndex(); let ws = norm(q).split(/[^a-z0-9@]+/).filter(Boolean); const keep = ws.filter(w => !SKIP.has(w)); if (keep.length) ws = keep; if (!ws.length) return [];
  const forms = ws.map(w => [w, w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w, SAME[w] || w]), hit = (l, f) => l.some(x => f.some(w => x.startsWith(w)));
  const scored = index.map(x => { let got = 0, top = 0; for (const f of forms) if (hit(x.all, f)) { got++; if (hit(x.n, f)) top++; } return { x, got, v: got * 100 + top * 4 + x.w - x.len * .1 }; }).filter(o => o.got);
  const most = Math.max(0, ...scored.map(o => o.got)); return scored.filter(o => o.got === most).sort((a, b) => b.v - a.v).slice(0, 14).map(o => o.x);
}
const find = $("#find"), fi = $("#findIn"), fo = $("#findOut");
const row = (x, on) => `<li><a href="#${x.h}"${on ? ' class="on"' : ""}><span>${esc(x.t)}</span><small>${esc(x.k)}</small></a></li>`;
const START = () => `<li class="dim">Try a name, two names, a year or a record.</li>` + [["seasons/" + E.currentYear, E.currentYear + " season", "Season"], ["hall", "Titles and awards", "Hall of Fame"], ["goat", "GOAT Debate", "Hall of Fame"], ["rivalries", "Rivalries", "Managers"], ["records", "Record Book", "Records"]].map(([h, t, k]) => row({ h, t, k })).join("");
const openFind = () => { if (!E) return; find.showModal(); fi.value = ""; fi.focus(); fo.innerHTML = START(); };
fi.addEventListener("input", () => { const l = results(fi.value); fo.innerHTML = l.map((x, i) => row(x, !i)).join("") || (fi.value.trim() ? `<li class="dim">Nothing found. Try fewer words, or <a href="#explore">see all pages</a>.</li>` : START()); });
fi.addEventListener("keydown", e => { const l = [...fo.querySelectorAll("a")], i = l.findIndex(a => a.classList.contains("on")); if (e.key === "Enter") { e.preventDefault(); l[Math.max(0, i)]?.click(); } if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = l[(i + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length]; l[i]?.classList.remove("on"); n?.classList.add("on"); n?.scrollIntoView({ block: "nearest" }); } });
fo.addEventListener("click", e => { if (e.target.closest("a")) find.close(); });
addEventListener("keydown", e => { if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); openFind(); } });
document.querySelectorAll("[data-find]").forEach(b => b.addEventListener("click", openFind));
$("#menuBtn").addEventListener("click", () => { if (E) $("#sheet").showModal(); });
$("#sheet").addEventListener("click", e => { if (e.target.closest("a")) $("#sheet").close(); });
document.querySelectorAll("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-close]")) d.close(); }));

/* ---------- Sharing ---------- */
function openShare({url,title,filename=exportFilename(title),alt=title,note=""}) {
  const dialog=$("#shareBox"), image=$("#shImg"), send=$("#shSend"), copyImage=$("#shCopy"), copyLink=$("#shLink");
  let file=null,blob=null;
  try {
    const bytes=Uint8Array.from(atob(url.split(",")[1]),x=>x.charCodeAt(0));
    blob=new Blob([bytes],{type:"image/png"});file=new File([blob],filename,{type:"image/png"});
  } catch {}
  $("#shHeading").textContent=title||"Share image";
  $("#shNote").textContent=note;$("#shNote").hidden=!note;
  image.src=url;image.alt=alt;$("#shSave").href=url;$("#shSave").download=filename;
  send.hidden=!(file&&navigator.canShare?.({files:[file]}));
  send.onclick=()=>navigator.share({title,files:[file]}).catch(e=>{if(e.name!=="AbortError")toast("Sharing failed. Save the image instead.");});
  copyImage.hidden=!(blob&&navigator.clipboard?.write&&typeof ClipboardItem==="function");
  copyImage.onclick=async()=>{try{await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);toast("Image copied.");}catch{toast("Your browser blocked copying. Save the image instead.");}};
  const pageLink=location.href;
  copyLink.onclick=async()=>{try{await navigator.clipboard.writeText(pageLink);toast("Page link copied.");}catch{toast("Your browser blocked copying. Copy the address bar instead.");}};
  if(!dialog.open)dialog.showModal();
}
document.addEventListener("click", async e => {
  const s = e.target.closest("[data-share]"), visual=e.target.closest("[data-visual-share]"), c = e.target.closest("[data-copy]"), f = e.target.closest("[data-fact]");
  if (f) { const l = I.facts(E), i = (l.findIndex(x => x.t === $("#fact").textContent) + 1) % l.length; $("#fact").textContent = l[i].t; $("#factGo").href = "#" + l[i].href; }
  if (c) { try { await navigator.clipboard.writeText(location.href); toast("Link copied."); } catch { toast("Your browser blocked copying. Copy the address bar instead."); } }
  if(visual){
    const target=visualShareTarget(visual);
    if(!target||visual.disabled)return;
    visual.disabled=true;visual.setAttribute("aria-busy","true");
    try{const result=await renderVisualImage(target,{league:E.L.name,updated:E.L.refreshed,chartModel:exportChartModel(target)});openShare(result);}
    catch(error){console.error(error);toast("Couldn't generate this image. Try again.");}
    finally{visual.disabled=false;visual.removeAttribute("aria-busy");}
  } else if(s){
    try{const o=JSON.parse(s.dataset.share),url=await card(o);openShare({url,title:o.title,alt:[o.title,o.big,...o.rows.map(r=>r.l+" "+r.t)].filter(Boolean).join(", ")});}
    catch(error){console.error(error);toast("Couldn't generate this image. Try again.");}
  }
});

const tip = $("#tip"), show = e => { const t = e.target.closest?.("[data-tip]"); if (!t) return tip.hidden = true; tip.textContent = t.dataset.tip; tip.hidden = false; const r = t.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px"; tip.style.top = (r.top > 60 ? r.top - tip.offsetHeight - 8 : r.bottom + 8) + "px"; };
addEventListener("pointerover", show); addEventListener("click", show); addEventListener("scroll", () => tip.hidden = true, { passive: true });
$("#tabs").innerHTML = NAV.map(([k, t]) => `<a href="#${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ICON[k]}"/></svg>${t}</a>`).join("");
$("#menuBtn").innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON.more}"/></svg><span>Menu</span>`;
start();
