// Loads the data, then handles routing, search, forms and sharing.
import config from "../config.js";
import { build } from "./engine.js";
import { buildRecords, CATS } from "./records.js";
import { pages } from "./pages.js";
import { FEATURES } from "./features.js";
import * as I from "./insights.js";
import { GUIDE } from "./guide.js";
import { setEngine, wireTables, clearTables, mountCharts, exportChartModel, card, esc, name, when, F } from "./ui.js";

import { renderVisualImage, visualShareTarget, exportFilename } from "./share.js";

const $ = s => document.querySelector(s), main = $("#main");
const NAV = [["home","Home"],["seasons","Seasons"],["managers","Managers"],["hall","Hall of Fame"],["records","Record Book"],["goat","GOAT Debate"],["explore","Explore"]], MORE = [["analytics/rankings","Rankings"],["guide","Stats guide"],["coverage","Data coverage"]];
const ICON = { home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", managers: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-7 2-7 5v2h14v-2c0-3-3-5-7-5zm8-2a3 3 0 1 0-1-5.800M17 13c3 0 5 2 5 4.500V20h-4", records: "M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zm3 4v2h8V7zm0 4v2h8v-2z", seasons: "M4 5h3V3h2v2h6V3h2v2h3v16H4zm2 5v9h12v-9z", more: "M4 6h16v2.500H4zM4 11h16v2.500H4zM4 16h16v2.500H4z" };
let toastT; const toast = t => { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 2600); };

// Old addresses keep working.
const OLD = [[/^trophies$/, "hall"], [/^rankings$/, "analytics/rankings"], [/^charts$/, "analytics"], [/^luck$/, "analytics/luck"], [/^rivals$/, "rivalries"], [/^more$/, "home"], [/^season$/, "seasons"], [/^season-(\d+)$/, "seasons/$1"], [/^manager-(.+)$/, "managers/$1"], [/^guide-pct$/, "guide/rates"], [/^guide-vsavg$/, "guide/index"], [/^guide-(season|highs)$/, "guide/awards"], [/^guide-records$/, "guide/games"], [/^guide-h2h$/, "guide/games"], [/^guide-who$/, "guide"], [/^guide-(.+)$/, "guide/$1"]];

let E, R, P, ro, last = null;
async function start() {
  let raw;
  try { const r = await fetch("data/league.json", { cache: "no-cache" }); if (!r.ok) throw Error(r.status); raw = await r.json(); }
  catch (e) { main.innerHTML = `<div class="na"><strong>The league data didn't load</strong><p>Check your connection and try again.</p><button type="button" onclick="location.reload()">Try again</button></div>`; console.error(e); return; }
  E = build(raw, config); setEngine(E); R = buildRecords(E); P = pages(E, R);
  $("#brand span").textContent = E.L.name; document.title = E.L.name + " league history";
  $("#nav").innerHTML = NAV.map(([k, t]) => `<a href="#${k}">${t}</a>`).join("");
  $("#sheet nav").innerHTML = [...NAV, ...FEATURES.filter(f=>!NAV.some(n=>n[0]===f[0])), ...MORE].map(([k, t]) => `<a href="#${k}">${t}</a>`).join("");
  $("#foot").innerHTML = MORE.map(([k, t]) => `<a href="#${k}">${t}</a>`).join("") + `<span>Updated ${esc(E.L.refreshed)}. Unofficial fan site, not affiliated with ESPN.</span>`;
  addEventListener("hashchange", () => route(true)); route(false);
}

function route(moved) {
  let h = decodeURIComponent(location.hash.slice(1)) || "home"; const old = OLD.find(([r]) => r.test(h)); if (old) { h = h.replace(...old); history.replaceState(null, "", "#" + h); }
  const [path, query = ""] = h.split("?"), [page, a, b] = path.split("/"), q = new URLSearchParams(query); let html = null, err = false;
  clearTables(); ro?.disconnect(); $("#tip").hidden = true;
  try { html = P[page] ? P[page](a, b, q) : null; } catch (e) { console.error(e); err = true; }
  main.innerHTML = html ?? `<div class="na"><strong>${err ? "Something went wrong on this page" : "That page doesn't exist"}</strong><p>${err ? "The rest of the site still works." : "The link may be old, or the name may have changed."}</p><a class="btn" href="#home">Go home</a></div>`;
  document.querySelectorAll("#nav a,#tabs a,#sheet nav a").forEach(x => { const t = x.hash.slice(1); (t === path || t === page || (t === "explore" && FEATURES.some(f=>f[0]===page) && !NAV.some(n=>n[0]===page)) || (x.dataset.more !== undefined && !["home", "managers", "records", "seasons"].includes(page))) && !(t === "analytics" && path === "analytics/rankings" && x.closest("#sheet")) ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"); });
  const h1 = main.querySelector("h1"); document.title = (h1 && page !== "home" ? h1.textContent.trim() + " | " : "") + E.L.name;
  ro = mountCharts(main); const cur = main.querySelectorAll(".tabs [aria-current],.chips [aria-current]"); cur.forEach(c => c.parentElement.scrollLeft = c.offsetLeft - c.parentElement.offsetLeft - 40);
  if ($("#sheet").open) $("#sheet").close(); if ($("#find").open) $("#find").close();
  const same = last === path; last = path; if (!moved || same) return;
  const to = page === "guide" && a && document.getElementById("g-" + a); if (to) to.scrollIntoView(); else scrollTo(0, 0); h1?.focus({ preventScroll: true });
}

/* ---------- Filters live in the address, so they survive refresh and can be shared ---------- */
const go = (path, o) => { const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== "" && v != null)).toString(), y = scrollY, id = document.activeElement?.name; location.hash = path + (q ? "?" + q : ""); setTimeout(() => { scrollTo(0, y); if (id) { const e = main.querySelector(`[name="${id}"]`); e?.focus({ preventScroll: true }); if (e?.type === "search") e.setSelectionRange(e.value.length, e.value.length); } }); };
let typing;
const submit = f => { const o = Object.fromEntries(new FormData(f)); if (f.dataset.q) { const old = new URLSearchParams(location.hash.split("?")[1] || ""); if (f.dataset.q === "finder" && (old.get("view") || "games") === o.view && old.get("sort")) o.sort = old.get("sort"); go(f.dataset.q, o); } else if ("duo" in f.dataset) { if(o.a===o.b){toast("Choose two different managers.");return;} location.hash = `rivalries/${o.a}/${o.b}` + (location.hash.includes("?") ? "?"+location.hash.split("?")[1] : ""); } else if ("cmp" in f.dataset) { const m = [...new Set([o.m0, o.m1, o.m2, o.m3].filter(Boolean))].join(","); ["m0", "m1", "m2", "m3"].forEach(k => delete o[k]); go("compare", { m, ...o }); } };
main.addEventListener("submit", e => { e.preventDefault(); submit(e.target); });
main.addEventListener("change", e => { const f = e.target.form; if (e.target.id === "imp") return preview(e.target.files[0]); if (f && !("duo" in f.dataset) && e.target.type !== "search" && !e.target.closest(".tbl")) submit(f); });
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
function results(q) {
  index ||= [...FEATURES.map(([h,t,d,k])=>({t,k:"Feature",s:t+" "+d+" "+k,h,w:6})), ...E.managers.map(m => ({ t: m.name, k: "Manager", s: m.name + " " + m.teamNames.join(" "), h: "managers/" + m.slug, w: 5 })), ...E.seasons.map(s => ({ t: s.year + " season", k: "Season", s: `${s.year} season standings playoffs ${E.podium.get(s.year)?.map(name).join(" ") || ""}`, h: "seasons/" + s.year, w: 4 })), ...R.filter(r => r.available).map(r => ({ t: r.title, k: "Record", s: `${r.title} ${r.holders.map(x => name(x.m)).join(" ")}`, h: "records/" + r.id, w: 3 })), ...E.awards.filter(a => E.AWARDS[a.type].major).map(a => ({ t: `${E.AWARDS[a.type].short}, ${a.s}: ${name(a.m)}`, k: "Award", s: `${E.AWARDS[a.type].name} ${a.s} ${name(a.m)}`, h: "seasons/" + a.s, w: 2 })), ...GUIDE(E).map(g => ({ t: g.t, k: "Stats guide", s: g.t, h: "guide/" + g.id, w: 1 })), ...E.games.map(g => ({ t: `${name(g.a)} against ${name(g.b)}`, k: when(g), s: `${name(g.a)} ${name(g.b)} ${g.s} week ${g.p} ${g.round || ""}`, h: "matchups/" + g.id, w: 0 }))].map(x => ({ ...x, n: norm(x.s) }));
  const ws = norm(q).split(/[^a-z0-9]+/).filter(x => x && !["vs", "and", "against", "the"].includes(x)); return ws.length ? index.filter(x => ws.every(w => x.n.includes(w))).sort((a, b) => b.w + (norm(b.t).startsWith(ws[0]) ? 3 : 0) - a.w - (norm(a.t).startsWith(ws[0]) ? 3 : 0)).slice(0, 14) : [];
}
const find = $("#find"), fi = $("#findIn"), fo = $("#findOut");
const openFind = () => { if (!E) return; find.showModal(); fi.value = ""; fi.focus(); fo.innerHTML = `<li class="dim">Try GOAT Debate, a manager, a record, or two names.</li>`; };
fi.addEventListener("input", () => { const l = results(fi.value); fo.innerHTML = l.map((x, i) => `<li><a href="#${x.h}"${i ? "" : ' class="on"'}><span>${x.t}</span><small>${esc(x.k)}</small></a></li>`).join("") || (fi.value ? `<li class="dim">Nothing found.</li>` : ""); });
fi.addEventListener("keydown", e => { const l = [...fo.querySelectorAll("a")], i = l.findIndex(a => a.classList.contains("on")); if (e.key === "Enter") { e.preventDefault(); l[Math.max(0, i)]?.click(); } if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = l[(i + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length]; l[i]?.classList.remove("on"); n?.classList.add("on"); n?.scrollIntoView({ block: "nearest" }); } });
fo.addEventListener("click", e => { if (e.target.closest("a")) find.close(); });
addEventListener("keydown", e => { if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); openFind(); } });
document.querySelectorAll("[data-find]").forEach(b => b.addEventListener("click", openFind));
$("#moreBtn").addEventListener("click", e => { e.preventDefault(); if (E) location.hash="explore"; });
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
$("#tabs").innerHTML = [["home", "Home"], ["managers", "Managers"], ["records", "Records"], ["seasons", "Seasons"]].map(([k, t]) => `<a href="#${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ICON[k]}"/></svg>${t}</a>`).join(""); $("#moreBtn").innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON.more}"/></svg>Explore`; $("#tabs").append($("#moreBtn"));
start();
