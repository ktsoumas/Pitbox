/* Pitbox: εφαρμογή αθλητή (τρίαθλο, ποδήλατο, τρέξιμο, γυμναστήριο)
   Συμπλήρωμα του Training Tilt: επιδόσεις από Strava, γυμναστήριο, αγώνες,
   εξοπλισμός, ιδιωτικά έξοδα, read-only πρόσβαση προπονητή. */
"use strict";

let CFG = window.PITBOX_CONFIG || {};
// Προεπισκόπηση από τον οδηγό εγκατάστασης (μόνο σε αυτόν τον browser, πριν το commit του config.js)
try { if ((!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY) && localStorage.getItem("pitbox_preview")) { const d = JSON.parse(localStorage.getItem("pitbox_setup") || "{}"); CFG = { SUPABASE_URL: d.url, SUPABASE_ANON_KEY: d.key, STRAVA_CLIENT_ID: d.strava }; } } catch (_) {}
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const main = () => $("#main");

// ------------------------------------------------------------ λεξικά
const SPORTS = {
  swim: { n: "Κολύμβηση", ic: "🏊", c: "var(--swim)", hex: "#1c7ed6" },
  bike: { n: "Ποδήλατο", ic: "🚴", c: "var(--bike)", hex: "#e8590c" },
  run: { n: "Τρέξιμο", ic: "🏃", c: "var(--run)", hex: "#2b8a3e" },
  gym: { n: "Δύναμη", ic: "🏋️", c: "var(--gym)", hex: "#7048e8" },
  other: { n: "Άλλο", ic: "⚡", c: "var(--other)", hex: "#868e96" },
};
const sportOf = (t) => {
  t = t || "";
  if (/Swim/i.test(t)) return "swim";
  if (/Ride|Bike|Velomobile|Handcycle|Cycl/i.test(t)) return "bike";
  if (/Run/i.test(t)) return "run";
  if (/WeightTraining|Workout|Crossfit|HighIntensity|Pilates|Yoga|Strength/i.test(t)) return "gym";
  return "other";
};
const GEAR_CATS = {
  swim: "🏊 Κολύμβηση", bike: "🚴 Ποδήλατο", run: "🏃 Τρέξιμο",
  electronics: "⌚ Ηλεκτρονικά", apparel: "👕 Ένδυση", other: "📦 Λοιπά",
};
const EXP_CATS = {
  equipment: { n: "Εξοπλισμός", ic: "🧰", subs: ["Ποδήλατο", "Παπούτσια", "Στολή/wetsuit", "Ρούχα", "Κράνος", "Ηλεκτρονικά", "Αξεσουάρ"] },
  maintenance: { n: "Συντήρηση", ic: "🔧", subs: ["Service", "Ανταλλακτικά", "Ελαστικά", "Αλυσίδα/μετάδοση", "Αναρτήσεις"] },
  entries: { n: "Συμμετοχές", ic: "🎟️", subs: ["Παράβολο αγώνα", "Άδεια/κάρτα ομοσπονδίας", "Ασφάλεια"] },
  travel: { n: "Μετακινήσεις", ic: "🚗", subs: ["Καύσιμα", "Διόδια", "Πλοίο", "Αεροπλάνο", "Τρένο/ΚΤΕΛ", "Μεταφορά ποδηλάτου", "Στάθμευση"] },
  lodging: { n: "Διαμονή", ic: "🏨", subs: ["Ξενοδοχείο", "Ενοικιαζόμενο", "Camping"] },
  nutrition: { n: "Διατροφή", ic: "🍌", subs: ["Συμπληρώματα", "Τζελ/μπάρες", "Φαγητό αγώνα"] },
  training: { n: "Προπόνηση", ic: "🏊", subs: ["Συνδρομή πισίνας", "Γυμναστήριο", "Προπονητής", "Camp"] },
  subscriptions: { n: "Συνδρομές", ic: "📱", subs: ["Strava", "Training Tilt", "Zwift", "Άλλη εφαρμογή"] },
  other: { n: "Λοιπά", ic: "📦", subs: [] },
};
const METRICS = {
  weight: { n: "Βάρος", u: "kg", grp: "body" },
  bodyfat: { n: "Λίπος", u: "%", grp: "body" },
  waist: { n: "Μέση", u: "cm", grp: "body" },
  rhr: { n: "ΗΡ ηρεμίας", u: "bpm", grp: "body" },
  hrmax: { n: "Μέγιστοι παλμοί", u: "bpm", grp: "body" },
  ftp: { n: "FTP", u: "W", grp: "perf" },
  css: { n: "CSS κολύμβησης", u: "s/100m", grp: "perf" },
  run_threshold: { n: "Ρυθμός κατωφλίου", u: "s/km", grp: "perf" },
  vo2max: { n: "VO₂max", u: "ml/kg/min", grp: "perf" },
};
const RACE_SPORTS = { triathlon: "Τρίαθλο", duathlon: "Δίαθλο", aquathlon: "Ακουάθλο", mtb: "MTB", road: "Δρόμου ποδήλατο", gravel: "Gravel", run: "Τρέξιμο δρόμου", trail: "Ορεινό τρέξιμο", swim: "Κολύμβηση ανοιχτής θάλασσας", other: "Άλλο" };
const RACE_DIST = { triathlon: ["Super sprint", "Sprint", "Olympic", "70.3", "Ironman", "Ultra"], duathlon: ["Sprint", "Standard", "Long"], run: ["5K", "10K", "Ημιμαραθώνιος", "Μαραθώνιος"], trail: ["<25K", "25-50K", "50K+", "100K+"], mtb: ["XCO", "XCM", "Stage race", "Enduro"] };
const RACE_STATUS = { idea: "Ιδέα", registered: "Εγγραφή", done: "Ολοκληρώθηκε", dnf: "DNF", dns: "DNS" };
const MUSCLES = { legs: "Πόδια", glutes: "Γλουτοί", posterior: "Οπίσθια αλυσίδα", chest: "Στήθος", back: "Πλάτη", shoulders: "Ώμοι", arms: "Χέρια", core: "Κορμός", full: "Ολόσωμο" };
const EQUIP = { barbell: "Μπάρα", dumbbell: "Αλτήρες", kettlebell: "Kettlebell", machine: "Μηχάνημα", cable: "Τροχαλία", bodyweight: "Σωματικό βάρος", band: "Λάστιχο" };
const KINDS = { strength: "Δύναμη", power: "Ισχύς", plyo: "Πλειομετρικά", core: "Κορμός", mobility: "Κινητικότητα" };
const PHASES = { base: "Βάση", strength: "Δύναμη", power: "Ισχύς", maintenance: "Συντήρηση (σεζόν)" };

// ------------------------------------------------------------ μορφοποίηση
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("el-GR", { day: "numeric", month: "short", year: "numeric" }) : "";
const fmtDay = (d) => new Date(d).toLocaleDateString("el-GR", { weekday: "short", day: "numeric", month: "short" });
const km = (m) => (Number(m || 0) / 1000).toLocaleString("el-GR", { maximumFractionDigits: 1 });
const hm = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}ω ${String(m).padStart(2, "0")}′` : `${m}′`; };
const hms = (s) => { if (s == null || s === "") return ""; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
const parseHms = (v) => { v = String(v || "").trim().replace(",", "."); if (!v) return null; const p = v.split(":").map(Number); if (p.some(isNaN)) return null; return p.reduce((a, b) => a * 60 + b, 0); };
const eur = (v) => Number(v || 0).toLocaleString("el-GR", { style: "currency", currency: "EUR" });
const n1 = (v) => Number(v || 0).toLocaleString("el-GR", { maximumFractionDigits: 1 });
const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const today = () => iso(new Date());
const mondayOf = (d) => { const x = new Date(d); const k = (x.getDay() + 6) % 7; x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - k); return x; };
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const pace = (secPerKm) => secPerKm ? `${Math.floor(secPerKm / 60)}:${String(Math.round(secPerKm % 60)).padStart(2, "0")}` : "";
const e1rm = (w, r) => (w && r) ? w * (1 + r / 30) : 0; // Epley

// ------------------------------------------------------------ UI helpers
function toast(msg, ms = 2600) { const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add("hidden"), ms); }
// ------------------------------------------------------------ εγκατάσταση στο κινητό (PWA)
let installEvt = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
window.addEventListener("appinstalled", () => { installEvt = null; toast("✓ Το Pitbox εγκαταστάθηκε"); });
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInApp = () => /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|WhatsApp/i.test(navigator.userAgent);
const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || isIOS();
function installHelp() {
  if (isStandalone()) return `<p>✅ Το Pitbox είναι εγκατεστημένο σε αυτή τη συσκευή.</p>`;
  if (isInApp()) return `<p>Είσαι μέσα στον browser του Messenger/Instagram, από όπου δεν γίνεται εγκατάσταση. Πάτα <b>⋯</b> πάνω δεξιά → <b>Άνοιγμα σε ${isIOS() ? "Safari" : "Chrome"}</b> και ξανάνοιξε αυτή τη σελίδα.</p>`;
  if (isIOS()) return `<ol style="margin:6px 0;padding-left:20px;line-height:1.9"><li>Άνοιξε τη σελίδα στο <b>Safari</b></li><li>Πάτα το κουμπί <b>Κοινοποίηση</b> (τετράγωνο με βελάκι ⬆️)</li><li>Επίλεξε <b>«Προσθήκη στην οθόνη Αφετηρίας»</b> → <b>Προσθήκη</b></li></ol>`;
  if (installEvt) return `<p>Πάτα για να μπει το Pitbox στην αρχική οθόνη, με δικό του εικονίδιο και πλήρη οθόνη.</p><button class="btn acc" data-install>📲 Εγκατάσταση</button>`;
  return `<ol style="margin:6px 0;padding-left:20px;line-height:1.9"><li>Άνοιξε τη σελίδα στο <b>Chrome</b></li><li>Πάτα <b>⋮</b> πάνω δεξιά</li><li>Επίλεξε <b>«Εγκατάσταση εφαρμογής»</b> ή <b>«Προσθήκη στην αρχική οθόνη»</b></li></ol>`;
}
function bindInstall(root = document) {
  $$("[data-install]", root).forEach((b) => b.onclick = async () => { if (!installEvt) return; installEvt.prompt(); const r = await installEvt.userChoice; installEvt = null; if (r.outcome === "accepted") toast("✓ Εγκαταστάθηκε"); route(); });
}
function installBanner() {
  try { if (!isMobile() || isStandalone() || localStorage.getItem("pitbox_nobanner")) return; } catch (_) { return; }
  const b = document.createElement("div");
  b.className = "note"; b.style.cssText = "margin-bottom:14px;display:flex;gap:10px;align-items:flex-start;background:var(--acc-soft);border-color:#bfe5cd;color:var(--ink)";
  b.innerHTML = `<img src="icon-192.png" style="width:40px;height:40px;border-radius:10px;flex:none" alt=""><div style="flex:1"><b>Βάλε το Pitbox στο κινητό σου</b><div style="font-size:13px">${installHelp()}</div></div><button class="icon" data-nob aria-label="Κλείσιμο">✕</button>`;
  main().prepend(b); bindInstall(b);
  $("[data-nob]", b).onclick = () => { try { localStorage.setItem("pitbox_nobanner", "1"); } catch (_) {} b.remove(); };
}

function openSheet(title, html, onMount) {
  $("#sheetTitle").textContent = title; $("#sheetBody").innerHTML = html;
  $("#sheet").classList.remove("hidden"); onMount && onMount($("#sheetBody"));
}
function closeSheet() { $("#sheet").classList.add("hidden"); $("#sheetBody").innerHTML = ""; }
document.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
const opts = (obj, sel, blank) => (blank ? `<option value="">${blank}</option>` : "") + Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}" ${String(k) === String(sel ?? "") ? "selected" : ""}>${esc(typeof v === "string" ? v : v.n)}</option>`).join("");
const formData = (form) => { const o = {}; new FormData(form).forEach((v, k) => { o[k] = v === "" ? null : v; }); $$("input[type=checkbox]", form).forEach((c) => { if (c.name) o[c.name] = c.checked; }); delete o[""]; return o; };
function guard(res) { if (res.error) { toast("Σφάλμα: " + res.error.message, 4500); throw res.error; } return res.data; }
async function fetchAll(build) { let out = [], from = 0; for (;;) { const d = guard(await build().range(from, from + 999)); out = out.concat(d); if (d.length < 1000) break; from += 1000; } return out; }

// ------------------------------------------------------------ γραφήματα (SVG)
function stackedBars(data, keys, { h = 190, fmt = (v) => v } = {}) {
  const W = Math.max(320, data.length * 34), pad = 26, max = Math.max(1, ...data.map((d) => keys.reduce((a, k) => a + (d[k] || 0), 0)));
  const bw = (W - pad) / data.length;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${h + 22}" width="100%" preserveAspectRatio="none" style="max-height:${h + 22}px">`;
  [0, .5, 1].forEach((f) => { const y = h - f * (h - 10); s += `<line x1="${pad}" x2="${W}" y1="${y}" y2="${y}" stroke="#eceee9"/><text x="0" y="${y + 4}">${fmt(max * f)}</text>`; });
  data.forEach((d, i) => {
    let y = h; const x = pad + i * bw + bw * 0.15, w = bw * 0.7;
    keys.forEach((k) => { const v = d[k] || 0; if (!v) return; const bh = (v / max) * (h - 10); y -= bh; s += `<rect x="${x}" y="${y}" width="${w}" height="${Math.max(bh - 1, 0.5)}" rx="2" fill="${SPORTS[k]?.hex || "#999"}"><title>${esc(d.label)} · ${esc(SPORTS[k]?.n || k)}: ${fmt(v)}</title></rect>`; });
    if (data.length <= 16 || i % 2 === 0) s += `<text x="${x + w / 2}" y="${h + 16}" text-anchor="middle">${esc(d.label)}</text>`;
  });
  return s + "</svg>";
}
function lineChart(points, { h = 170, color = "#7048e8", fmt = (v) => n1(v) } = {}) {
  if (points.length < 2) return `<div class="empty">Χρειάζονται τουλάχιστον 2 καταγραφές για γράφημα.</div>`;
  const W = 600, pad = 58, xs = points.map((p) => +new Date(p.x)), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1, lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const X = (x) => pad + ((x - x0) / (x1 - x0 || 1)) * (W - pad - 8), Y = (y) => 8 + (1 - (y - lo) / span) * (h - 20);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${h + 16}" width="100%">`;
  [lo, lo + span / 2, hi].forEach((v) => s += `<line x1="${pad}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eceee9"/><text x="0" y="${Y(v) + 4}">${fmt(v)}</text>`);
  s += `<polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" points="${points.map((p) => X(+new Date(p.x)) + "," + Y(p.y)).join(" ")}"/>`;
  points.forEach((p) => s += `<circle cx="${X(+new Date(p.x))}" cy="${Y(p.y)}" r="3.5" fill="#fff" stroke="${color}" stroke-width="2"><title>${fmtDate(p.x)}: ${fmt(p.y)}</title></circle>`);
  s += `<text x="${pad}" y="${h + 14}">${fmtDate(x0)}</text><text x="${W}" y="${h + 14}" text-anchor="end">${fmtDate(x1)}</text>`;
  return s + "</svg>";
}
const legend = (keys) => `<div class="legend">${keys.map((k) => `<span><i class="dot" style="background:${SPORTS[k].hex}"></i>${SPORTS[k].n}</span>`).join("")}</div>`;

// ------------------------------------------------------------ κατάσταση
let sb = null, me = null, profile = null, coachOf = []; // coachOf: αθλητές που προπονώ
const cache = {};
async function loadLinks() {
  const d = guard(await sb.rpc("linked_profiles"));
  coachOf = d.filter((x) => x.i_am === "coach");
  cache.myCoaches = d.filter((x) => x.i_am === "athlete");
  try { const r = await sb.from("athletes").select("id,coach_id,first_name,last_name").eq("user_id", me.id); cache.myRecords = r.data || []; } catch (_) { cache.myRecords = []; }
  // «νέο» από τον προπονητή: τεστ, αγώνες, κοινές σημειώσεις μετά την τελευταία επίσκεψη
  cache.newCount = 0;
  if (cache.myRecords.length) {
    try {
      const ids = cache.myRecords.map((x) => x.id); let seen = null; try { seen = localStorage.getItem("pitbox_seen_" + me.id); } catch (_) {}
      seen = seen || new Date(Date.now() - 14 * 86400000).toISOString();
      const q = (t, extra) => { let b = sb.from(t).select("id", { count: "exact", head: true }).in("athlete_id", ids).gt("created_at", seen); if (extra) b = extra(b); return b; };
      const [t1, t2, t3] = await Promise.all([q("tests"), q("athlete_races"), q("diary_entries", (b) => b.eq("private", false))]);
      cache.newCount = (t1.count || 0) + (t2.count || 0) + (t3.count || 0);
    } catch (_) {}
  }
}

// ------------------------------------------------------------ πλοήγηση
const NAV = [
  { grp: null, items: [["home", "🏠", "Αρχική"]] },
  { grp: "Επιδόσεις", items: [["perf", "📈", "Προπόνηση"], ["gym", "🏋️", "Γυμναστήριο"], ["races", "🏁", "Αγώνες"]] },
  { grp: "🔒 Ιδιωτικά", items: [["gear", "🧰", "Εξοπλισμός"], ["exp", "💶", "Έξοδα"]] },
  { grp: null, items: [["settings", "⚙️", "Ρυθμίσεις"]] },
];
const getMode = () => { try { return profile?.is_coach && localStorage.getItem("pitbox_mode") === "coach" ? "coach" : "athlete"; } catch (_) { return "athlete"; } };
function setMode(m) { try { localStorage.setItem("pitbox_mode", m); } catch (_) {} location.hash = m === "coach" ? "#/team" : "#/home"; route(); }
function renderNav(route) {
  const top = route.split("/")[0];
  const coach = getMode() === "coach";
  const nav = coach ? (window.COACH_NAV || NAV) : NAV.map((g) => g.grp === "Επιδόσεις" && cache.myRecords?.length ? { ...g, items: [...g.items, ["mytests", "🧪", "Τεστ & ζώνες" + (cache.newCount ? ` <span class="newb">${cache.newCount} νέα</span>` : "")]] } : g);
  let html = (profile?.is_coach ? `<div class="modesw"><button class="${coach ? "" : "on"}" data-mode="athlete">Αθλητής</button><button class="${coach ? "on" : ""}" data-mode="coach">Προπονητής</button></div>` : "") + nav.map((g) => (g.grp ? `<div class="grp">${g.grp}</div>` : "") + g.items.map(([r, ic, n]) => `<a href="#/${r}" class="${top === r ? "on" : ""}"><span class="ic">${ic}</span>${n}</a>`).join("")).join("");
  if (coachOf.length && !coach && !window.COACH_VIEWS) {
    html += `<div class="grp">👥 Οι αθλητές μου</div>` + coachOf.map((a) => `<a href="#/coach/${a.other_id}" class="${route.startsWith("coach/" + a.other_id) ? "on" : ""}"><span class="ic">👤</span>${esc(a.full_name || "Αθλητής")}</a>`).join("");
  }
  $("#nav").innerHTML = html;
  $$("[data-mode]").forEach((b) => b.onclick = () => setMode(b.dataset.mode));
  $("#sideFoot").innerHTML = `${esc(profile?.full_name || me?.email || "")}<br><button id="logout">Αποσύνδεση</button><div style="font-size:11px;opacity:.5;margin-top:6px">έκδοση ${esc(window.PITBOX_VERSION || "1")}</div>`;
  $("#logout").onclick = async () => { await sb.auth.signOut(); location.hash = ""; location.reload(); };
  const tb = coach ? [["team", "🏠", "Ομάδα"], ["athletes", "👥", "Αθλητές"], ["tests", "🧪", "Τεστ"], ["teamraces", "🏁", "Αγώνες"], ["menu", "☰", "Μενού"]]
    : [["home", "🏠", "Αρχική"], ["perf", "📈", "Προπόνηση"], ["gym", "🏋️", "Γυμν/ριο"], ["races", "🏁", "Αγώνες"], ["menu", "☰", "Μενού"]];
  $("#tabbar").innerHTML = tb.map(([r, ic, n]) => `<a href="${r === "menu" ? "javascript:void 0" : "#/" + r}" data-r="${r}" class="${top === r ? "on" : ""}"><span class="ic">${ic}</span>${n}</a>`).join("");
  $('#tabbar [data-r="menu"]').onclick = () => $("#side").classList.toggle("open");
  $$("#nav a").forEach((a) => a.addEventListener("click", () => $("#side").classList.remove("open")));
}
const tabs = (base, list, cur) => `<div class="tabs">${list.map(([k, n]) => `<a href="#/${base}/${k}" class="${cur === k ? "on" : ""}">${n}</a>`).join("")}</div>`;

async function route() {
  const r = (location.hash.replace(/^#\/?/, "") || (getMode() === "coach" ? "team" : "home"));
  renderNav(r);
  const [a, b, c] = r.split("/");
  main().innerHTML = `<div class="loading">Φόρτωση…</div>`;
  window.scrollTo(0, 0);
  try {
    const views = { home: vHome, perf: vPerf, gym: vGym, races: vRaces, gear: vGear, exp: vExp, settings: vSettings, coach: vCoach, ...(window.COACH_VIEWS || {}) };
    await (views[a] || (getMode() === "coach" && views.team) || vHome)(b, c);
    if (["home", "team"].includes(a) || !a) installBanner();
  } catch (e) { console.error(e); main().innerHTML = `<div class="card">Κάτι πήγε στραβά: ${esc(e.message || e)}</div>`; }
}
window.addEventListener("hashchange", route);

// ============================================================ ΑΡΧΙΚΗ
async function vHome() {
  const mon = mondayOf(new Date()), start = iso(mon);
  const monthStart = today().slice(0, 8) + "01", yearStart = today().slice(0, 4) + "-01-01";
  const [acts, races, exps, gear, comps, gymS] = await Promise.all([
    sb.from("activities").select("*").eq("user_id", me.id).gte("start_date", iso(new Date(+mon - 7 * 86400000))).order("start_date", { ascending: false }).then(guard),
    sb.from("races").select("*").eq("user_id", me.id).gte("date", today()).neq("status", "dns").order("date").limit(3).then(guard),
    sb.from("expenses").select("amount,date").eq("user_id", me.id).gte("date", yearStart).then(guard),
    loadGearWithKm(me.id, true),
    sb.from("gear_components").select("*").eq("user_id", me.id).eq("done", false).then(guard),
    sb.from("gym_sessions").select("id,duration_min").eq("user_id", me.id).gte("date", start).then(guard),
  ]);
  const wk = {}, prev = {};
  acts.forEach((a) => { const s = sportOf(a.sport_type); const tgt = a.start_date >= start ? wk : prev; tgt[s] = tgt[s] || { t: 0, d: 0, n: 0 }; tgt[s].t += a.moving_time_s; tgt[s].d += +a.distance_m; tgt[s].n++; });
  const tot = Object.values(wk).reduce((x, v) => x + v.t, 0), totPrev = Object.values(prev).reduce((x, v) => x + v.t, 0);
  const monthExp = exps.filter((e) => e.date >= monthStart).reduce((x, e) => x + +e.amount, 0), yearExp = exps.reduce((x, e) => x + +e.amount, 0);
  const alerts = componentAlerts(comps, gear).concat(gearAlerts(gear));
  const nr = races[0];

  main().innerHTML = `
    ${cache.newCount ? `<a href="#/mytests" class="note" style="display:block;text-decoration:none;margin-bottom:14px;background:var(--acc-soft);border-color:#bfe5cd;color:var(--ink)">🧪 <b>${cache.newCount} νέα</b> από τον προπονητή σου (τεστ, αγώνες ή σημειώσεις) → Δες τα</a>` : ""}
    <h1>Η εβδομάδα σου</h1>
    <p class="sub">Εβδομάδα από ${fmtDate(mon)} · ${hm(tot)} προπόνηση${totPrev ? ` (προηγ. ${hm(totPrev)})` : ""}</p>
    <div class="grid g4">
      ${["swim", "bike", "run", "gym"].map((s) => { const v = { ...(wk[s] || { t: 0, d: 0, n: 0 }) }; if (s === "gym") v.t = Math.max(v.t, gymS.reduce((a, g) => a + (g.duration_min || 0) * 60, 0)); return `<div class="card kpi"><div class="lbl"><i class="dot" style="background:${SPORTS[s].hex}"></i>${SPORTS[s].n}</div><div class="val num">${hm(v.t)}</div><div class="foot">${s === "gym" ? `${gymS.length} καταγραφές στο γυμναστήριο` : km(v.d) + " km · " + v.n + "×"}</div></div>`; }).join("")}
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card click" onclick="location.hash='#/races'">
        <div class="kpi"><div class="lbl">🏁 Επόμενος αγώνας</div>
        ${nr ? `<div class="val">${daysBetween(today(), nr.date)} <small>ημέρες</small></div><div class="foot"><b>${esc(nr.name)}</b> <span class="tag ${nr.priority}">${nr.priority}</span> · ${fmtDate(nr.date)}</div>` : `<div class="foot" style="margin-top:8px">Δεν έχει προγραμματιστεί αγώνας.</div>`}</div>
      </div>
      <div class="card click" onclick="location.hash='#/exp'">
        <div class="kpi"><div class="lbl">💶 Έξοδα <span class="lock">🔒</span></div><div class="val num">${eur(monthExp)}</div><div class="foot">αυτόν τον μήνα · ${eur(yearExp)} φέτος</div></div>
      </div>
    </div>
    ${alerts.length ? `<h2>🔧 Ειδοποιήσεις εξοπλισμού</h2><div class="list">${alerts.map((a) => `<div class="row click" onclick="location.hash='#/gear'"><div class="main"><div class="t">${esc(a.title)}</div><div class="s">${esc(a.sub)}</div></div><span class="tag ${a.lvl}">${a.lvl === "bad" ? "Αλλαγή" : "Σύντομα"}</span></div>`).join("")}</div>` : ""}
    <h2>Τελευταίες δραστηριότητες</h2>
    ${actList(acts.slice(0, 6))}
    ${acts.length ? "" : stravaHint()}
  `;
}
function stravaHint() { return `<div class="note" style="margin-top:12px">Δεν υπάρχουν δραστηριότητες. Σύνδεσε το Strava από τις <a href="#/settings">Ρυθμίσεις</a>.</div>`; }

function actList(acts) {
  if (!acts.length) return `<div class="list"><div class="empty">Καμία δραστηριότητα</div></div>`;
  return `<div class="list">${acts.map((a) => {
    const s = sportOf(a.sport_type), sp = SPORTS[s];
    const extra = [a.elevation_m > 20 ? `↑${Math.round(a.elevation_m)} m` : "", a.avg_hr ? `♥ ${Math.round(a.avg_hr)}` : "", a.weighted_watts ? `${Math.round(a.weighted_watts)} W NP` : (a.avg_watts ? `${Math.round(a.avg_watts)} W` : ""), s === "run" && a.distance_m > 0 ? pace(a.moving_time_s / (a.distance_m / 1000)) + "/km" : "", s === "swim" && a.distance_m > 0 ? pace(a.moving_time_s / (a.distance_m / 100)) + "/100m" : ""].filter(Boolean).join(" · ");
    return `<div class="row"><div class="sport-ic" style="background:${sp.hex}1a">${sp.ic}</div><div class="main"><div class="t">${esc(a.name)}</div><div class="s">${fmtDay(a.start_date)}${a.trainer ? " · indoor" : ""}${extra ? " · " + extra : ""}</div></div><div class="r num">${a.distance_m > 0 ? km(a.distance_m) + " km<br>" : ""}<span class="muted">${hm(a.moving_time_s)}</span></div></div>`;
  }).join("")}</div>`;
}

// ============================================================ ΠΡΟΠΟΝΗΣΗ
async function vPerf(tab = "list") {
  const head = `<div class="page-head"><div><h1>Προπόνηση</h1><p class="sub" style="margin:0">Από Strava · ορατά μόνο σε σένα <span class="lock">🔒</span></p></div><button class="btn" id="syncBtn">↻ Συγχρονισμός</button></div>`
    + tabs("perf", [["list", "Δραστηριότητες"], ["stats", "Στατιστικά"], ["metrics", "Μετρήσεις"]], tab);
  if (tab === "stats") return perfStats(head);
  if (tab === "metrics") return perfMetrics(head, me.id, false);
  const filt = cache.actFilter || "all";
  const acts = await fetchAll(() => sb.from("activities").select("*").eq("user_id", me.id).order("start_date", { ascending: false }).limit(400));
  const shown = acts.filter((a) => filt === "all" || sportOf(a.sport_type) === filt).slice(0, 150);
  main().innerHTML = head + `<div class="chips">${[["all", "Όλα"], ...Object.entries(SPORTS).map(([k, v]) => [k, v.ic + " " + v.n])].map(([k, n]) => `<button class="chip ${filt === k ? "on" : ""}" data-f="${k}">${n}</button>`).join("")}</div>` + actList(shown) + (acts.length ? "" : stravaHint());
  $$("[data-f]").forEach((b) => b.onclick = () => { cache.actFilter = b.dataset.f; route(); });
  $("#syncBtn").onclick = () => stravaSync(false);
}

async function perfStats(head) {
  const mode = cache.statMode || "weeks";
  const since = mode === "weeks" ? new Date(+mondayOf(new Date()) - 11 * 7 * 86400000) : new Date(new Date().getFullYear() - 1, new Date().getMonth() + 1, 1);
  const acts = await fetchAll(() => sb.from("activities").select("sport_type,start_date,moving_time_s,distance_m,elevation_m").eq("user_id", me.id).gte("start_date", since.toISOString()).order("start_date"));
  const buckets = [];
  if (mode === "weeks") for (let i = 0; i < 12; i++) { const d = new Date(+since + i * 7 * 86400000); buckets.push({ key: iso(d), label: d.getDate() + "/" + (d.getMonth() + 1) }); }
  else for (let i = 0; i < 12; i++) { const d = new Date(since.getFullYear(), since.getMonth() + i, 1); buckets.push({ key: iso(d).slice(0, 7), label: d.toLocaleDateString("el-GR", { month: "short" }) }); }
  const idx = Object.fromEntries(buckets.map((b, i) => [b.key, i]));
  const byS = {};
  acts.forEach((a) => {
    const k = mode === "weeks" ? iso(mondayOf(a.start_date)) : iso(a.start_date).slice(0, 7);
    const i = idx[k]; const s = sportOf(a.sport_type);
    if (i != null) buckets[i][s] = (buckets[i][s] || 0) + a.moving_time_s / 3600;
    byS[s] = byS[s] || { n: 0, t: 0, d: 0, e: 0 }; Object.assign(byS[s], { n: byS[s].n + 1, t: byS[s].t + a.moving_time_s, d: byS[s].d + +a.distance_m, e: byS[s].e + +a.elevation_m });
  });
  const keys = ["swim", "bike", "run", "gym", "other"];
  main().innerHTML = head + `
    <div class="chips">${[["weeks", "12 εβδομάδες"], ["months", "12 μήνες"]].map(([k, n]) => `<button class="chip ${mode === k ? "on" : ""}" data-m="${k}">${n}</button>`).join("")}</div>
    <div class="card"><div class="lbl2" style="margin-bottom:8px">Ώρες προπόνησης ανά ${mode === "weeks" ? "εβδομάδα" : "μήνα"}</div>${stackedBars(buckets, keys, { fmt: (v) => n1(v) + "ω" })}${legend(keys)}</div>
    <h2>Σύνολα περιόδου</h2>
    <div class="tblwrap"><table class="t"><thead><tr><th>Άθλημα</th><th class="n">Φορές</th><th class="n">Ώρες</th><th class="n">km</th><th class="n">Υψομετρική</th></tr></thead><tbody>
    ${keys.filter((k) => byS[k]).map((k) => `<tr><td>${SPORTS[k].ic} ${SPORTS[k].n}</td><td class="n">${byS[k].n}</td><td class="n">${n1(byS[k].t / 3600)}</td><td class="n">${k === "gym" ? "–" : km(byS[k].d)}</td><td class="n">${k === "bike" || k === "run" ? Math.round(byS[k].e).toLocaleString("el-GR") + " m" : "–"}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">Καμία δραστηριότητα</td></tr>`}
    </tbody></table></div>
    <p class="muted" style="font-size:12.5px;margin-top:10px">Τα στοιχεία προέρχονται από το Strava. Οι ώρες είναι moving time.</p>`;
  $$("[data-m]").forEach((b) => b.onclick = () => { cache.statMode = b.dataset.m; route(); });
  $("#syncBtn").onclick = () => stravaSync(false);
}

async function perfMetrics(head, uid, readonly) {
  const rows = guard(await sb.from("metrics").select("*").eq("user_id", uid).order("date", { ascending: false }));
  const byK = {}; rows.forEach((r) => (byK[r.kind] = byK[r.kind] || []).push(r));
  const sel = cache.metricSel && byK[cache.metricSel] ? cache.metricSel : Object.keys(byK)[0];
  const fmtM = (k, v) => (k === "css" || k === "run_threshold") ? pace(v) : n1(v);
  const html = `${head}
    <div class="page-head"><div class="muted">Βάρος, σωματομετρήσεις και κατώφλια (FTP, CSS, ρυθμός). ${readonly ? "" : "Ο προπονητής σου τα βλέπει αν το έχεις επιτρέψει."}</div>${readonly ? "" : `<button class="btn pri" id="addM">+ Μέτρηση</button>`}</div>
    <div class="grid g4">${Object.keys(METRICS).filter((k) => byK[k]).map((k) => { const l = byK[k][0], p = byK[k][1]; const diff = p ? l.value - p.value : null; return `<div class="card kpi click" data-k="${k}" style="${k === sel ? "border-color:var(--ink)" : ""}"><div class="lbl">${METRICS[k].n}</div><div class="val num">${fmtM(k, l.value)} <small>${METRICS[k].u}</small></div><div class="foot">${fmtDate(l.date)}${diff ? ` · ${diff > 0 ? "+" : "−"}${fmtM(k, Math.abs(diff))}` : ""}</div></div>`; }).join("") || `<div class="card empty">Καμία μέτρηση ακόμα</div>`}</div>
    ${sel ? `<h2>${METRICS[sel]?.n || sel}</h2><div class="card">${lineChart(byK[sel].slice().reverse().map((r) => ({ x: r.date, y: +r.value })), { fmt: (v) => fmtM(sel, v) })}</div>
    <div class="list" style="margin-top:12px">${byK[sel].map((r) => `<div class="row"><div class="main"><div class="t num">${fmtM(sel, r.value)} ${METRICS[sel]?.u || ""}</div><div class="s">${fmtDate(r.date)}${r.note ? " · " + esc(r.note) : ""}</div></div>${readonly ? "" : `<button class="icon" data-del="${r.id}">🗑</button>`}</div>`).join("")}</div>` : ""}`;
  main().innerHTML = html;
  $$("[data-k]").forEach((c) => c.onclick = () => { cache.metricSel = c.dataset.k; route(); });
  if (readonly) return;
  $("#syncBtn") && ($("#syncBtn").onclick = () => stravaSync(false));
  $$("[data-del]").forEach((b) => b.onclick = async () => { if (!confirm("Διαγραφή μέτρησης;")) return; guard(await sb.from("metrics").delete().eq("id", b.dataset.del)); route(); });
  $("#addM").onclick = () => openSheet("Νέα μέτρηση", `<form id="mf">
    <div class="frow"><div class="f"><label>Τι μετράς</label><select name="kind">${opts(Object.fromEntries(Object.entries(METRICS).map(([k, v]) => [k, v.n + " (" + v.u + ")"])), sel)}</select></div><div class="f"><label>Ημερομηνία</label><input type="date" name="date" value="${today()}"></div></div>
    <div class="f"><label>Τιμή <span class="muted" id="mhint"></span></label><input name="value" required inputmode="decimal" placeholder="π.χ. 78.4 ή 1:42"></div>
    <div class="f"><label>Σημείωση</label><input name="note" placeholder="π.χ. ramp test, πρωί νηστικός"></div>
    <button class="btn pri">Αποθήκευση</button></form>`, (el) => {
    const hint = () => { const k = $("[name=kind]", el).value; $("#mhint", el).textContent = (k === "css" || k === "run_threshold") ? "(λεπτά:δευτερόλεπτα, π.χ. 1:42)" : ""; };
    $("[name=kind]", el).onchange = hint; hint();
    $("#mf", el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      const v = String(d.value).includes(":") ? parseHms(d.value) : Number(String(d.value).replace(",", "."));
      if (!isFinite(v)) return toast("Μη έγκυρη τιμή");
      guard(await sb.from("metrics").insert({ ...d, value: v })); cache.metricSel = d.kind; closeSheet(); route();
    };
  });
}

// ============================================================ STRAVA
function stravaConnect() {
  if (!CFG.STRAVA_CLIENT_ID) return toast("Λείπει το STRAVA_CLIENT_ID στο config.js");
  const redirect = location.origin + location.pathname;
  location.href = `https://www.strava.com/oauth/authorize?client_id=${encodeURIComponent(CFG.STRAVA_CLIENT_ID)}&response_type=code&approval_prompt=auto&scope=read,activity:read_all,profile:read_all&state=strava&redirect_uri=${encodeURIComponent(redirect)}`;
}
async function stravaCall(action, extra = {}) {
  const { data, error } = await sb.functions.invoke("strava", { body: { action, ...extra } });
  if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch (_) {} throw new Error(msg); }
  if (data?.error) throw new Error(data.error);
  return data;
}
async function stravaSync(full) {
  toast(full ? "Λήψη όλου του ιστορικού… (μπορεί να πάρει λίγο)" : "Συγχρονισμός με Strava…", 60000);
  try { const r = await stravaCall("sync", { full }); toast(`✓ ${r.imported} δραστηριότητες${r.gearAdded ? ` · ${r.gearAdded} νέος εξοπλισμός` : ""}`); route(); }
  catch (e) { toast("Strava: " + e.message, 5000); }
}
async function handleStravaReturn() {
  const p = new URLSearchParams(location.search);
  if (p.get("state") !== "strava") return;
  history.replaceState(null, "", location.pathname + "#/settings");
  if (p.get("error")) return toast("Η σύνδεση με Strava ακυρώθηκε");
  if (!(p.get("scope") || "").includes("activity:read")) toast("Δεν δόθηκε πρόσβαση στις δραστηριότητες. Ξαναδοκίμασε και τσέκαρε όλα τα κουτάκια.", 6000);
  try { await stravaCall("exchange", { code: p.get("code") }); toast("✓ Συνδέθηκε το Strava"); await stravaSync(true); }
  catch (e) { toast("Strava: " + e.message, 6000); }
}

// ============================================================ ΓΥΜΝΑΣΤΗΡΙΟ
async function loadExercises() {
  if (!cache.ex) cache.ex = guard(await sb.from("gym_exercises").select("*").order("name"));
  cache.exById = Object.fromEntries(cache.ex.map((e) => [e.id, e]));
  return cache.ex;
}
async function vGym(tab = "log", id) {
  const head = `<div class="page-head"><div><h1>Γυμναστήριο</h1><p class="sub" style="margin:0">Καταγραφή σετ, πρόοδος δύναμης, βιβλιοθήκη ασκήσεων</p></div><button class="btn acc" id="newSes">+ Νέα προπόνηση</button></div>`
    + tabs("gym", [["log", "Προπονήσεις"], ["progress", "Πρόοδος"], ["library", "Ασκήσεις"]], tab === "session" ? "log" : tab);
  await loadExercises();
  const bind = () => { $("#newSes").onclick = () => sessionForm(); };
  if (tab === "session") return gymSession(head, id, me.id, false).then(bind);
  if (tab === "progress") return gymProgress(head, me.id).then(bind);
  if (tab === "library") return gymLibrary(head).then(bind);
  await gymLog(head, me.id, false); bind();
}

async function gymLog(head, uid, readonly, base = "#/gym/session/") {
  const ses = guard(await sb.from("gym_sessions").select("*, gym_sets(exercise_id,reps,weight_kg)").eq("user_id", uid).order("date", { ascending: false }).limit(100));
  const wk = mondayOf(new Date()); const thisWeek = ses.filter((s) => new Date(s.date) >= wk);
  main().innerHTML = head + `
    <div class="grid g4">
      <div class="card kpi"><div class="lbl">Αυτή την εβδομάδα</div><div class="val num">${thisWeek.length}</div><div class="foot">προπονήσεις</div></div>
      <div class="card kpi"><div class="lbl">Όγκος εβδομάδας</div><div class="val num">${Math.round(thisWeek.reduce((a, s) => a + vol(s.gym_sets), 0)).toLocaleString("el-GR")} <small>kg</small></div><div class="foot">σετ × επαν. × κιλά</div></div>
      <div class="card kpi"><div class="lbl">Τελευταία</div><div class="val" style="font-size:18px">${ses[0] ? fmtDay(ses[0].date) : "–"}</div><div class="foot">${ses[0] ? esc(ses[0].title || "") : ""}</div></div>
    </div>
    <h2>Ιστορικό</h2>
    <div class="list">${ses.map((s) => { const exs = [...new Set(s.gym_sets.map((x) => x.exercise_id))]; return `<div class="row click" onclick="location.hash='${base}${s.id}'"><div class="sport-ic" style="background:#7048e81a">🏋️</div><div class="main"><div class="t">${esc(s.title || "Προπόνηση δύναμης")} ${s.phase ? `<span class="tag">${PHASES[s.phase] || s.phase}</span>` : ""}</div><div class="s">${fmtDay(s.date)} · ${exs.length} ασκήσεις · ${s.gym_sets.length} σετ${s.duration_min ? " · " + s.duration_min + "′" : ""}${s.rpe ? " · RPE " + s.rpe : ""}</div><div class="s">${exs.slice(0, 4).map((e) => esc(cache.exById[e]?.name || "")).join(", ")}${exs.length > 4 ? "…" : ""}</div></div><div class="r num">${Math.round(vol(s.gym_sets)).toLocaleString("el-GR")} kg</div></div>`; }).join("") || `<div class="empty">Καμία προπόνηση ακόμα${readonly ? "" : ". Πάτα «+ Νέα προπόνηση»."}</div>`}</div>`;
}
const vol = (sets) => (sets || []).reduce((a, x) => a + (x.reps || 0) * (x.weight_kg || 0), 0);

async function gymSession(head, id, uid, readonly) {
  const s = guard(await sb.from("gym_sessions").select("*, gym_sets(*)").eq("id", id).single());
  const groups = {}; s.gym_sets.sort((a, b) => a.set_no - b.set_no).forEach((x) => (groups[x.exercise_id] = groups[x.exercise_id] || []).push(x));
  main().innerHTML = head + `
    <div class="card"><div class="page-head" style="margin:0"><div><h3>${esc(s.title || "Προπόνηση δύναμης")}</h3><div class="muted">${fmtDay(s.date)}${s.phase ? " · " + PHASES[s.phase] : ""}${s.duration_min ? " · " + s.duration_min + "′" : ""}${s.rpe ? " · RPE " + s.rpe : ""}</div></div>
    ${readonly ? "" : `<div class="btns"><button class="btn sm" id="edS">Επεξεργασία</button><button class="btn sm" id="cpS">Επανάληψη</button><button class="btn sm danger" id="dlS">Διαγραφή</button></div>`}</div>
    ${s.notes ? `<p>${esc(s.notes)}</p>` : ""}</div>
    ${Object.entries(groups).map(([ex, sets]) => `<div class="card" style="margin-top:10px"><b>${esc(cache.exById[ex]?.name || "?")}</b> <span class="muted" style="font-size:12.5px">${esc(MUSCLES[cache.exById[ex]?.muscle_group] || "")}</span>
      <table class="t" style="margin-top:6px"><thead><tr><th>Σετ</th><th class="n">Επαν.</th><th class="n">Κιλά</th><th class="n">RPE</th><th class="n">e1RM</th></tr></thead><tbody>
      ${sets.map((x) => `<tr><td>${x.set_no}${x.side ? " " + x.side : ""}</td><td class="n">${x.reps ?? (x.duration_s ? x.duration_s + "″" : "–")}</td><td class="n">${x.weight_kg ?? "–"}</td><td class="n">${x.rpe ?? ""}</td><td class="n">${x.weight_kg && x.reps ? n1(e1rm(x.weight_kg, x.reps)) : ""}</td></tr>`).join("")}</tbody></table></div>`).join("")}`;
  if (readonly) return;
  $("#edS").onclick = () => sessionForm(s);
  $("#cpS").onclick = () => sessionForm({ ...s, id: null, date: today() });
  $("#dlS").onclick = async () => { if (!confirm("Διαγραφή προπόνησης;")) return; guard(await sb.from("gym_sessions").delete().eq("id", s.id)); location.hash = "#/gym"; };
}

async function lastSetsFor(exId, beforeDate) {
  const d = guard(await sb.from("gym_sets").select("reps,weight_kg,rpe,set_no,gym_sessions!inner(date)").eq("user_id", me.id).eq("exercise_id", exId).lt("gym_sessions.date", beforeDate || "9999-12-31").order("id").limit(500));
  if (!d.length) return null;
  d.sort((a, b) => b.gym_sessions.date.localeCompare(a.gym_sessions.date));
  const last = d[0].gym_sessions.date; return { date: last, sets: d.filter((x) => x.gym_sessions.date === last).sort((a, b) => a.set_no - b.set_no) };
}

function exOptions(sel) {
  const g = {}; cache.ex.forEach((e) => (g[e.muscle_group] = g[e.muscle_group] || []).push(e));
  return `<option value="">— Επιλογή άσκησης —</option>` + Object.entries(g).map(([m, list]) => `<optgroup label="${esc(MUSCLES[m] || m)}">${list.map((e) => `<option value="${e.id}" ${e.id === sel ? "selected" : ""}>${esc(e.name)}${e.user_id ? " ★" : ""}</option>`).join("")}</optgroup>`).join("");
}

function sessionForm(s = null) {
  const blocks = []; // [{ex, sets:[{reps,weight_kg,rpe}]}]
  if (s?.gym_sets) { const g = {}; s.gym_sets.slice().sort((a, b) => a.set_no - b.set_no).forEach((x) => { if (!g[x.exercise_id]) { g[x.exercise_id] = { ex: x.exercise_id, sets: [] }; blocks.push(g[x.exercise_id]); } g[x.exercise_id].sets.push({ reps: x.reps, weight_kg: x.weight_kg, rpe: x.rpe }); }); }
  openSheet(s?.id ? "Επεξεργασία προπόνησης" : "Νέα προπόνηση δύναμης", `<form id="sf">
    <div class="frow"><div class="f"><label>Ημερομηνία</label><input type="date" name="date" value="${s?.date || today()}"></div><div class="f"><label>Τίτλος</label><input name="title" value="${esc(s?.title || "")}" placeholder="π.χ. Δύναμη Α – πόδια"></div></div>
    <div class="frow"><div class="f"><label>Φάση</label><select name="phase">${opts(PHASES, s?.phase, "—")}</select></div><div class="f"><label>Διάρκεια (λεπτά)</label><input type="number" name="duration_min" value="${s?.duration_min ?? ""}"></div><div class="f"><label>RPE συνεδρίας (1-10)</label><input type="number" step="0.5" min="1" max="10" name="rpe" value="${s?.rpe ?? ""}"></div></div>
    <div id="blocks"></div>
    <div class="btns" style="margin-bottom:14px"><select id="addEx" style="max-width:340px">${exOptions()}</select><button type="button" class="btn sm" id="timerBtn">⏱ Διάλειμμα</button></div>
    <div class="f"><label>Σημειώσεις</label><textarea name="notes" placeholder="τεχνική, ενοχλήσεις, αίσθηση">${esc(s?.notes || "")}</textarea></div>
    <button class="btn pri">Αποθήκευση</button></form>`, (el) => {
    const draw = async () => {
      const box = $("#blocks", el);
      box.innerHTML = blocks.map((b, bi) => `<div class="exblock" data-b="${bi}"><header><b>${esc(cache.exById[b.ex]?.name)}</b><button type="button" class="icon" data-rmb="${bi}">✕</button></header><div class="prev" id="prev${bi}"></div>
        <div class="setrow sethead"><span>#</span><span>Επαν.</span><span>Κιλά</span><span>RPE</span><span></span></div>
        ${b.sets.map((x, si) => `<div class="setrow"><span class="no">${si + 1}</span><input inputmode="numeric" data-f="reps" data-b="${bi}" data-s="${si}" value="${x.reps ?? ""}"><input inputmode="decimal" data-f="weight_kg" data-b="${bi}" data-s="${si}" value="${x.weight_kg ?? ""}"><input inputmode="decimal" data-f="rpe" data-b="${bi}" data-s="${si}" value="${x.rpe ?? ""}"><button type="button" class="icon" data-rms="${bi}.${si}">−</button></div>`).join("")}
        <button type="button" class="btn sm" data-adds="${bi}">+ Σετ</button></div>`).join("");
      $$("[data-f]", box).forEach((i) => i.oninput = () => { const v = i.value.replace(",", "."); blocks[i.dataset.b].sets[i.dataset.s][i.dataset.f] = v === "" ? null : Number(v); });
      $$("[data-adds]", box).forEach((b) => b.onclick = () => { const bl = blocks[b.dataset.adds]; bl.sets.push({ ...(bl.sets[bl.sets.length - 1] || {}) }); draw(); });
      $$("[data-rms]", box).forEach((b) => b.onclick = () => { const [bi, si] = b.dataset.rms.split(".").map(Number); blocks[bi].sets.splice(si, 1); draw(); });
      $$("[data-rmb]", box).forEach((b) => b.onclick = () => { blocks.splice(+b.dataset.rmb, 1); draw(); });
      blocks.forEach(async (b, bi) => { const p = await lastSetsFor(b.ex, $("[name=date]", el).value); const t = $("#prev" + bi, el); if (t) t.textContent = p ? `Προηγούμενη φορά (${fmtDate(p.date)}): ${p.sets.map((x) => `${x.reps ?? "–"}×${x.weight_kg ?? 0}kg`).join(", ")}` : "Πρώτη φορά"; });
    };
    $("#addEx", el).onchange = async (e) => {
      const ex = e.target.value; if (!ex) return; e.target.value = "";
      const p = await lastSetsFor(ex, $("[name=date]", el).value);
      blocks.push({ ex, sets: p ? p.sets.map((x) => ({ reps: x.reps, weight_kg: x.weight_kg })) : [{ reps: 10, weight_kg: null }, { reps: 10, weight_kg: null }, { reps: 10, weight_kg: null }] });
      draw();
    };
    $("#timerBtn", el).onclick = () => restTimer(90);
    draw();
    $("#sf", el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      if (!blocks.length) return toast("Πρόσθεσε τουλάχιστον μία άσκηση");
      let sid = s?.id;
      if (sid) { guard(await sb.from("gym_sessions").update(d).eq("id", sid)); guard(await sb.from("gym_sets").delete().eq("session_id", sid)); }
      else sid = guard(await sb.from("gym_sessions").insert(d).select("id").single()).id;
      const rows = blocks.flatMap((b) => b.sets.filter((x) => x.reps != null || x.weight_kg != null).map((x, i) => ({ session_id: sid, exercise_id: b.ex, set_no: i + 1, reps: x.reps, weight_kg: x.weight_kg, rpe: x.rpe })));
      if (rows.length) guard(await sb.from("gym_sets").insert(rows));
      closeSheet(); toast("✓ Αποθηκεύτηκε"); location.hash = "#/gym/session/" + sid; route();
    };
  });
}

function restTimer(sec) {
  const el = $("#timer"); clearInterval(restTimer._i); let left = sec;
  const draw = () => { el.innerHTML = `<span>${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</span><button data-t="60">60</button><button data-t="90">90</button><button data-t="120">120</button><button data-t="0">✕</button>`; $$("[data-t]", el).forEach((b) => b.onclick = () => +b.dataset.t ? restTimer(+b.dataset.t) : (clearInterval(restTimer._i), el.classList.add("hidden"))); };
  el.classList.remove("hidden"); draw();
  restTimer._i = setInterval(() => { left--; if (left <= 0) { clearInterval(restTimer._i); el.innerHTML = "<span>Πάμε! 💪</span>"; navigator.vibrate?.([200, 100, 200]); setTimeout(() => el.classList.add("hidden"), 3000); return; } draw(); }, 1000);
}

async function gymProgress(head, uid) {
  const sets = await fetchAll(() => sb.from("gym_sets").select("exercise_id,reps,weight_kg,gym_sessions!inner(date)").eq("user_id", uid));
  const byEx = {}; sets.forEach((x) => (byEx[x.exercise_id] = byEx[x.exercise_id] || []).push(x));
  const exIds = Object.keys(byEx).sort((a, b) => byEx[b].length - byEx[a].length);
  const sel = cache.progEx && byEx[cache.progEx] ? cache.progEx : exIds[0];
  let chart = "", prs = "";
  if (sel) {
    const best = {}; byEx[sel].forEach((x) => { const d = x.gym_sessions.date, v = e1rm(x.weight_kg, x.reps); if (v > (best[d] || 0)) best[d] = v; });
    const pts = Object.entries(best).sort().map(([x, y]) => ({ x, y }));
    chart = lineChart(pts, { fmt: (v) => n1(v) + " kg" });
    const maxW = byEx[sel].reduce((m, x) => (x.weight_kg || 0) > (m?.weight_kg || 0) ? x : m, null);
    const maxE = byEx[sel].reduce((m, x) => e1rm(x.weight_kg, x.reps) > e1rm(m?.weight_kg, m?.reps) ? x : m, null);
    prs = `<div class="grid g3" style="margin-top:12px"><div class="card kpi"><div class="lbl">Εκτιμ. 1RM (καλύτερο)</div><div class="val num">${n1(e1rm(maxE?.weight_kg, maxE?.reps))} <small>kg</small></div><div class="foot">${maxE ? `${maxE.reps}×${maxE.weight_kg}kg · ${fmtDate(maxE.gym_sessions.date)}` : ""}</div></div><div class="card kpi"><div class="lbl">Μεγαλύτερο βάρος</div><div class="val num">${maxW?.weight_kg ?? "–"} <small>kg</small></div><div class="foot">${maxW ? fmtDate(maxW.gym_sessions.date) : ""}</div></div><div class="card kpi"><div class="lbl">Σύνολο σετ</div><div class="val num">${byEx[sel].length}</div></div></div>`;
  }
  // όγκος σετ ανά μυϊκή ομάδα, 8 εβδομάδες
  const start = new Date(+mondayOf(new Date()) - 7 * 7 * 86400000); const weeks = [...Array(8)].map((_, i) => iso(new Date(+start + i * 7 * 86400000)));
  const mg = {}; sets.forEach((x) => { const w = iso(mondayOf(x.gym_sessions.date)); const i = weeks.indexOf(w); if (i < 0) return; const m = cache.exById[x.exercise_id]?.muscle_group || "full"; (mg[m] = mg[m] || Array(8).fill(0))[i]++; });
  main().innerHTML = head + `
    <div class="f" style="max-width:420px"><label>Άσκηση</label><select id="pex">${exIds.map((id) => `<option value="${id}" ${id === sel ? "selected" : ""}>${esc(cache.exById[id]?.name || id)} (${byEx[id].length} σετ)</option>`).join("") || "<option>—</option>"}</select></div>
    ${sel ? `<div class="card"><div class="lbl2">Εκτιμώμενο 1RM ανά προπόνηση (τύπος Epley)</div>${chart}</div>${prs}` : `<div class="card empty">Δεν υπάρχουν καταγραφές ακόμα.</div>`}
    <h2>Σετ ανά μυϊκή ομάδα · 8 εβδομάδες</h2>
    <div class="tblwrap"><table class="t"><thead><tr><th>Ομάδα</th>${weeks.map((w) => `<th class="n">${+w.slice(8)}/${+w.slice(5, 7)}</th>`).join("")}</tr></thead><tbody>${Object.entries(mg).map(([m, arr]) => `<tr><td>${esc(MUSCLES[m] || m)}</td>${arr.map((v) => `<td class="n" style="${v ? `background:rgba(112,72,232,${Math.min(0.08 + v / 40, 0.45)})` : ""}">${v || ""}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="9" class="muted">—</td></tr>`}</tbody></table></div>`;
  $("#pex") && ($("#pex").onchange = (e) => { cache.progEx = e.target.value; route(); });
}

async function gymLibrary(head) {
  const f = cache.libF || "all";
  const list = cache.ex.filter((e) => f === "all" || e.muscle_group === f);
  main().innerHTML = head + `<div class="page-head"><div class="chips" style="margin:0">${[["all", "Όλες"], ...Object.entries(MUSCLES)].map(([k, n]) => `<button class="chip ${f === k ? "on" : ""}" data-lf="${k}">${n}</button>`).join("")}</div><button class="btn" id="addEx">+ Δική μου άσκηση</button></div>
    <div class="list">${list.map((e) => `<div class="row ${e.user_id ? "click" : ""}" ${e.user_id ? `data-ed="${e.id}"` : ""}><div class="main"><div class="t">${esc(e.name)} ${e.user_id ? "<span class='tag'>δική μου</span>" : ""}</div><div class="s">${esc(MUSCLES[e.muscle_group] || "")} · ${esc(EQUIP[e.equipment] || e.equipment || "")} · ${esc(KINDS[e.kind] || "")}${e.for_sport && e.for_sport !== "all" ? " · για " + esc(SPORTS[e.for_sport]?.n || e.for_sport) : ""}</div></div>${e.video_url ? `<a href="${esc(e.video_url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">▶ βίντεο</a>` : ""}</div>`).join("")}</div>`;
  $$("[data-lf]").forEach((b) => b.onclick = () => { cache.libF = b.dataset.lf; route(); });
  $("#addEx").onclick = () => exerciseForm();
  $$("[data-ed]").forEach((r) => r.onclick = () => exerciseForm(cache.exById[r.dataset.ed]));
}
function exerciseForm(e = null) {
  openSheet(e ? "Επεξεργασία άσκησης" : "Νέα άσκηση", `<form id="ef">
    <div class="f"><label>Όνομα</label><input name="name" required value="${esc(e?.name || "")}"></div>
    <div class="frow"><div class="f"><label>Μυϊκή ομάδα</label><select name="muscle_group">${opts(MUSCLES, e?.muscle_group)}</select></div><div class="f"><label>Εξοπλισμός</label><select name="equipment">${opts(EQUIP, e?.equipment)}</select></div></div>
    <div class="frow"><div class="f"><label>Τύπος</label><select name="kind">${opts(KINDS, e?.kind)}</select></div><div class="f"><label>Για άθλημα</label><select name="for_sport">${opts({ all: "Όλα", swim: "Κολύμβηση", bike: "Ποδήλατο", run: "Τρέξιμο" }, e?.for_sport)}</select></div></div>
    <div class="f"><label>Link βίντεο</label><input name="video_url" value="${esc(e?.video_url || "")}" placeholder="https://"></div>
    <div class="btns"><button class="btn pri">Αποθήκευση</button>${e ? `<button type="button" class="btn danger" id="delEx">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    $("#ef", el).onsubmit = async (ev) => {
      ev.preventDefault(); const d = formData(ev.target);
      if (e) guard(await sb.from("gym_exercises").update(d).eq("id", e.id)); else guard(await sb.from("gym_exercises").insert({ ...d, user_id: me.id }));
      cache.ex = null; closeSheet(); route();
    };
    $("#delEx", el) && ($("#delEx", el).onclick = async () => { if (!confirm("Διαγραφή άσκησης; (δεν γίνεται αν έχει καταγραφές)")) return; guard(await sb.from("gym_exercises").delete().eq("id", e.id)); cache.ex = null; closeSheet(); route(); });
  });
}

// ============================================================ ΑΓΩΝΕΣ
async function vRaces(tab = "upcoming", id) {
  const head = `<div class="page-head"><div><h1>Αγώνες</h1><p class="sub" style="margin:0">Ημερολόγιο σεζόν, αποτελέσματα, debrief</p></div><button class="btn acc" id="newRace">+ Αγώνας</button></div>`
    + tabs("races", [["upcoming", "Επερχόμενοι"], ["past", "Ολοκληρωμένοι"]], tab === "r" ? "" : tab);
  const races = guard(await sb.from("races").select("*").eq("user_id", me.id).order("date", { ascending: tab !== "past" }));
  const costs = {}; guard(await sb.from("expenses").select("race_id,amount").eq("user_id", me.id).not("race_id", "is", null)).forEach((e) => costs[e.race_id] = (costs[e.race_id] || 0) + +e.amount);
  if (tab === "r") { await raceDetail(head, races.find((r) => r.id === id), costs[id] || 0, false); }
  else {
    const list = races.filter((r) => tab === "past" ? (r.date < today() || ["done", "dnf", "dns"].includes(r.status)) : (r.date >= today() && !["done", "dnf", "dns"].includes(r.status)));
    const yr = new Date().getFullYear();
    const season = races.filter((r) => r.date.startsWith(String(yr)));
    main().innerHTML = head + `
      <div class="grid g4">
        <div class="card kpi"><div class="lbl">Σεζόν ${yr}</div><div class="val num">${season.length}</div><div class="foot">αγώνες</div></div>
        <div class="card kpi"><div class="lbl">Ολοκληρώθηκαν</div><div class="val num">${season.filter((r) => r.status === "done").length}</div><div class="foot">${season.filter((r) => r.status === "dnf").length} DNF</div></div>
        <div class="card kpi"><div class="lbl">Κόστος σεζόν <span class="lock">🔒</span></div><div class="val num">${eur(season.reduce((a, r) => a + (costs[r.id] || 0), 0))}</div><div class="foot">συνδεδεμένα έξοδα</div></div>
      </div><h2></h2>
      ${raceList(list, costs, "#/races/r/")}`;
  }
  $("#newRace").onclick = () => raceForm();
}
function raceList(list, costs, base) {
  return `<div class="list">${list.map((r) => `<div class="row click" onclick="location.hash='${base}${r.id}'"><div class="sport-ic" style="background:#eef0ec">${r.sport === "triathlon" ? "🔱" : r.sport === "run" || r.sport === "trail" ? "🏃" : r.sport === "swim" ? "🏊" : "🚴"}</div>
    <div class="main"><div class="t">${esc(r.name)} <span class="tag ${r.priority}">${r.priority}</span></div><div class="s">${fmtDate(r.date)}${r.location ? " · " + esc(r.location) : ""} · ${esc(RACE_SPORTS[r.sport] || r.sport)}${r.distance_type ? " " + esc(r.distance_type) : ""}</div></div>
    <div class="r">${r.total_s ? `<div class="num"><b>${hms(r.total_s)}</b></div>` : ""}<span class="tag ${r.status === "done" ? "ok" : r.status === "dnf" ? "bad" : r.status === "registered" ? "warn" : ""}">${RACE_STATUS[r.status]}</span>${r.date >= today() && r.status !== "done" ? `<div class="s">σε ${daysBetween(today(), r.date)} ημ.</div>` : ""}${costs && costs[r.id] ? `<div class="s num">${eur(costs[r.id])}</div>` : ""}</div></div>`).join("") || `<div class="empty">Κανένας αγώνας εδώ.</div>`}</div>`;
}
async function raceDetail(head, r, cost, readonly) {
  if (!r) { main().innerHTML = head + `<div class="card empty">Ο αγώνας δεν βρέθηκε.</div>`; return; }
  const tri = ["triathlon", "duathlon", "aquathlon"].includes(r.sport);
  const splits = [["swim_s", "🏊 Κολύμβηση"], ["t1_s", "T1"], ["bike_s", "🚴 Ποδήλατο"], ["t2_s", "T2"], ["run_s", "🏃 Τρέξιμο"]].filter(([k]) => r[k]);
  let exps = [];
  if (!readonly) exps = guard(await sb.from("expenses").select("*").eq("race_id", r.id).order("date"));
  main().innerHTML = head + `
    <div class="card"><div class="page-head" style="margin:0"><div><h3>${esc(r.name)} <span class="tag ${r.priority}">${r.priority}</span> <span class="tag">${RACE_STATUS[r.status]}</span></h3>
      <div class="muted">${fmtDate(r.date)}${r.location ? " · " + esc(r.location) : ""} · ${esc(RACE_SPORTS[r.sport] || r.sport)} ${esc(r.distance_type || "")}</div></div>
      ${readonly ? "" : `<div class="btns"><button class="btn sm" id="edR">Επεξεργασία</button><button class="btn sm danger" id="dlR">Διαγραφή</button></div>`}</div>
      ${r.goal ? `<p><b>Στόχος:</b> ${esc(r.goal)}</p>` : ""}</div>
    ${r.total_s || splits.length ? `<div class="grid g4" style="margin-top:12px">
      ${r.total_s ? `<div class="card kpi"><div class="lbl">Τελικός χρόνος</div><div class="val num">${hms(r.total_s)}</div></div>` : ""}
      ${r.rank_overall ? `<div class="card kpi"><div class="lbl">Γενική κατάταξη</div><div class="val num">${r.rank_overall}${r.participants ? `<small> / ${r.participants}</small>` : ""}</div></div>` : ""}
      ${r.rank_category ? `<div class="card kpi"><div class="lbl">Κατηγορία</div><div class="val num">${r.rank_category}</div></div>` : ""}</div>` : ""}
    ${splits.length ? `<h2>Splits</h2><div class="card">${splits.map(([k, n]) => `<div style="display:grid;grid-template-columns:120px 1fr 80px;gap:10px;align-items:center;margin:6px 0"><span>${n}</span><div class="bar"><i style="width:${(r[k] / (r.total_s || splits.reduce((a, [kk]) => a + r[kk], 0))) * 100}%;background:${k === "swim_s" ? "var(--swim)" : k === "bike_s" ? "var(--bike)" : k === "run_s" ? "var(--run)" : "#adb5bd"}"></i></div><span class="num right">${hms(r[k])}</span></div>`).join("")}</div>` : (tri && r.status === "done" ? "" : "")}
    ${r.debrief_good || r.debrief_bad || r.debrief_next ? `<h2>Debrief</h2><div class="grid g3">
      <div class="card"><div class="lbl2">✅ Τι πήγε καλά</div><p>${esc(r.debrief_good || "—")}</p></div>
      <div class="card"><div class="lbl2">⚠️ Τι πήγε στραβά</div><p>${esc(r.debrief_bad || "—")}</p></div>
      <div class="card"><div class="lbl2">➡️ Την επόμενη φορά</div><p>${esc(r.debrief_next || "—")}</p></div></div>` : ""}
    ${readonly ? "" : `<h2>Κόστος αγώνα <span class="lock">🔒 δεν το βλέπει ο προπονητής</span></h2>
      <div class="list">${exps.map((e) => `<div class="row"><div class="main"><div class="t">${EXP_CATS[e.category]?.ic || ""} ${esc(e.subcategory || EXP_CATS[e.category]?.n)}${e.description ? " · " + esc(e.description) : ""}</div><div class="s">${fmtDate(e.date)}${e.vendor ? " · " + esc(e.vendor) : ""}</div></div><div class="r num">${eur(e.amount)}</div></div>`).join("")}
      <div class="row"><div class="main"><b>Σύνολο</b></div><div class="r num"><b>${eur(cost)}</b></div></div></div>
      <div class="btns" style="margin-top:10px"><button class="btn" id="addRE">+ Έξοδο για τον αγώνα</button></div>`}`;
  if (readonly) return;
  $("#edR").onclick = () => raceForm(r);
  $("#dlR").onclick = async () => { if (!confirm("Διαγραφή αγώνα; Τα έξοδα μένουν χωρίς σύνδεση.")) return; guard(await sb.from("races").delete().eq("id", r.id)); location.hash = "#/races"; };
  $("#addRE").onclick = () => expenseForm({ race_id: r.id, category: "travel", date: r.date });
}
function raceForm(r = null) {
  const dists = (s) => (RACE_DIST[s] || []).map((d) => `<option ${d === r?.distance_type ? "selected" : ""}>${d}</option>`).join("");
  openSheet(r ? "Επεξεργασία αγώνα" : "Νέος αγώνας", `<form id="rf">
    <div class="f"><label>Όνομα αγώνα</label><input name="name" required value="${esc(r?.name || "")}" placeholder="π.χ. Βουλιαγμένη Olympic"></div>
    <div class="frow"><div class="f"><label>Ημερομηνία</label><input type="date" name="date" required value="${r?.date || ""}"></div><div class="f"><label>Τοποθεσία</label><input name="location" value="${esc(r?.location || "")}"></div></div>
    <div class="frow"><div class="f"><label>Άθλημα</label><select name="sport" id="rsport">${opts(RACE_SPORTS, r?.sport || "triathlon")}</select></div><div class="f"><label>Απόσταση</label><input name="distance_type" list="dl" value="${esc(r?.distance_type || "")}"><datalist id="dl">${dists(r?.sport || "triathlon")}</datalist></div></div>
    <div class="frow"><div class="f"><label>Προτεραιότητα</label><select name="priority">${opts({ A: "A · κύριος στόχος", B: "B · σημαντικός", C: "C · προπονητικός" }, r?.priority || "B")}</select></div><div class="f"><label>Κατάσταση</label><select name="status">${opts(RACE_STATUS, r?.status || "idea")}</select></div></div>
    <div class="f"><label>Στόχος</label><input name="goal" value="${esc(r?.goal || "")}" placeholder="π.χ. κάτω από 2:30, τερματισμός χωρίς κράμπες"></div>
    <h3 style="margin:18px 0 8px">Αποτέλεσμα <span class="muted" style="font-weight:500;font-size:13px">ώρες:λεπτά:δευτ.</span></h3>
    <div class="frow"><div class="f"><label>Συνολικός χρόνος</label><input name="total_s" value="${hms(r?.total_s)}" placeholder="2:28:45"></div><div class="f"><label>Γενική θέση</label><input type="number" name="rank_overall" value="${r?.rank_overall ?? ""}"></div><div class="f"><label>Θέση κατηγορίας</label><input type="number" name="rank_category" value="${r?.rank_category ?? ""}"></div><div class="f"><label>Συμμετοχές</label><input type="number" name="participants" value="${r?.participants ?? ""}"></div></div>
    <div class="frow" id="splitsRow"><div class="f"><label>🏊 Κολύμβηση</label><input name="swim_s" value="${hms(r?.swim_s)}"></div><div class="f"><label>T1</label><input name="t1_s" value="${hms(r?.t1_s)}"></div><div class="f"><label>🚴 Ποδήλατο</label><input name="bike_s" value="${hms(r?.bike_s)}"></div><div class="f"><label>T2</label><input name="t2_s" value="${hms(r?.t2_s)}"></div><div class="f"><label>🏃 Τρέξιμο</label><input name="run_s" value="${hms(r?.run_s)}"></div></div>
    <h3 style="margin:18px 0 8px">Debrief</h3>
    <div class="f"><label>Τι πήγε καλά</label><textarea name="debrief_good">${esc(r?.debrief_good || "")}</textarea></div>
    <div class="f"><label>Τι πήγε στραβά (μηχανικά, διατροφή, πλοήγηση…)</label><textarea name="debrief_bad">${esc(r?.debrief_bad || "")}</textarea></div>
    <div class="f"><label>Τι αλλάζω την επόμενη φορά</label><textarea name="debrief_next">${esc(r?.debrief_next || "")}</textarea></div>
    <button class="btn pri">Αποθήκευση</button></form>`, (el) => {
    const sp = $("#rsport", el); const upd = () => { $("#dl", el).innerHTML = dists(sp.value); $("#splitsRow", el).style.display = ["triathlon", "duathlon", "aquathlon"].includes(sp.value) ? "" : "none"; };
    sp.onchange = upd; upd();
    $("#rf", el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      ["total_s", "swim_s", "t1_s", "bike_s", "t2_s", "run_s"].forEach((k) => d[k] = parseHms(d[k]));
      if (!d.total_s && d.swim_s && d.bike_s && d.run_s) d.total_s = ["swim_s", "t1_s", "bike_s", "t2_s", "run_s"].reduce((a, k) => a + (d[k] || 0), 0);
      if (r) guard(await sb.from("races").update(d).eq("id", r.id)); else r = guard(await sb.from("races").insert(d).select().single());
      closeSheet(); toast("✓ Αποθηκεύτηκε"); location.hash = "#/races/r/" + r.id; route();
    };
  });
}

// ============================================================ ΕΞΟΠΛΙΣΜΟΣ
async function loadGearWithKm(uid, withKm) {
  const gear = guard(await sb.from("gear").select("*").eq("user_id", uid).order("retired").order("category").order("name"));
  if (withKm) {
    const ids = gear.filter((g) => g.strava_gear_id).map((g) => g.strava_gear_id);
    if (ids.length) {
      const acts = await fetchAll(() => sb.from("activities").select("strava_gear_id,distance_m,start_date").eq("user_id", uid).in("strava_gear_id", ids));
      const sum = {}; acts.forEach((a) => sum[a.strava_gear_id] = (sum[a.strava_gear_id] || 0) + +a.distance_m / 1000);
      cache.gearActs = acts;
      gear.forEach((g) => g.km = (+g.start_km || 0) + (sum[g.strava_gear_id] || 0));
    } else { cache.gearActs = []; gear.forEach((g) => g.km = +g.start_km || 0); }
  }
  return gear;
}
// km του εξοπλισμού από μια ημερομηνία και μετά (για εξαρτήματα)
const kmSince = (g, date) => (cache.gearActs || []).filter((a) => a.strava_gear_id === g.strava_gear_id && a.start_date >= date).reduce((x, a) => x + +a.distance_m / 1000, 0);
function compStatus(c, g) {
  const out = { pct: 0, txt: "" };
  if (c.alert_km && g) { const used = g.strava_gear_id ? kmSince(g, c.installed_date) + 0 : Math.max(0, (g.km || 0) - (c.installed_at_km || 0)); out.pct = used / c.alert_km; out.txt = `${Math.round(used).toLocaleString("el-GR")} / ${(+c.alert_km).toLocaleString("el-GR")} km`; }
  if (c.alert_days) { const p = daysBetween(c.installed_date, today()) / c.alert_days; if (p > out.pct) { out.pct = p; out.txt = `${daysBetween(c.installed_date, today())} / ${c.alert_days} ημέρες`; } }
  return out;
}
function componentAlerts(comps, gear) {
  const gById = Object.fromEntries(gear.map((g) => [g.id, g]));
  return comps.map((c) => ({ c, g: gById[c.gear_id], s: compStatus(c, gById[c.gear_id]) })).filter((x) => x.s.pct >= 0.9 && !x.g?.retired)
    .map((x) => ({ title: `${x.c.name} · ${x.g?.name || ""}`, sub: x.s.txt, lvl: x.s.pct >= 1 ? "bad" : "warn" }));
}
function gearAlerts(gear) {
  return gear.filter((g) => g.alert_km && !g.retired && g.km >= g.alert_km * 0.9).map((g) => ({ title: g.name, sub: `${Math.round(g.km).toLocaleString("el-GR")} / ${(+g.alert_km).toLocaleString("el-GR")} km`, lvl: g.km >= g.alert_km ? "bad" : "warn" }));
}

async function vGear(tab, id) {
  const [gear, comps, exps] = await Promise.all([
    loadGearWithKm(me.id, true),
    sb.from("gear_components").select("*").eq("user_id", me.id).order("installed_date", { ascending: false }).then(guard),
    sb.from("expenses").select("gear_id,amount").eq("user_id", me.id).not("gear_id", "is", null).then(guard),
  ]);
  const cost = {}; exps.forEach((e) => cost[e.gear_id] = (cost[e.gear_id] || 0) + +e.amount);
  const head = `<div class="page-head"><div><h1>Εξοπλισμός</h1><p class="sub" style="margin:0">Χιλιόμετρα από Strava, φθορά, service <span class="lock">🔒</span></p></div><button class="btn acc" id="addG">+ Εξοπλισμός</button></div>`;
  if (tab === "g") { await gearDetail(head, gear.find((g) => g.id === id), comps.filter((c) => c.gear_id === id), cost[id] || 0); $("#addG").onclick = () => gearForm(); return; }
  const showRet = cache.showRetired;
  const groups = {}; gear.filter((g) => showRet || !g.retired).forEach((g) => (groups[g.category] = groups[g.category] || []).push(g));
  const alerts = componentAlerts(comps.filter((c) => !c.done), gear).concat(gearAlerts(gear));
  main().innerHTML = head + `
    ${alerts.length ? `<div class="list" style="margin-bottom:14px">${alerts.map((a) => `<div class="row"><div class="main"><div class="t">🔧 ${esc(a.title)}</div><div class="s">${esc(a.sub)}</div></div><span class="tag ${a.lvl}">${a.lvl === "bad" ? "Αλλαγή" : "Σύντομα"}</span></div>`).join("")}</div>` : ""}
    <label class="check"><input type="checkbox" id="showRet" ${showRet ? "checked" : ""}> Εμφάνιση και αποσυρμένων</label>
    ${Object.keys(GEAR_CATS).filter((k) => groups[k]).map((k) => `<h2>${GEAR_CATS[k]}</h2><div class="grid g3">${groups[k].map((g) => {
      const pct = g.alert_km ? Math.min(g.km / g.alert_km, 1) : null;
      return `<div class="card click" onclick="location.hash='#/gear/g/${g.id}'" style="${g.retired ? "opacity:.55" : ""}"><div class="page-head" style="margin:0 0 6px"><b>${esc(g.name)}</b>${g.strava_gear_id ? `<span class="tag" title="Συνδεδεμένο με Strava">Strava</span>` : ""}</div>
        <div class="muted" style="font-size:13px">${esc([g.brand, g.model].filter(Boolean).join(" ")) || "&nbsp;"}</div>
        ${["bike", "run"].includes(k) || g.strava_gear_id ? `<div class="num" style="font-size:22px;font-weight:700;margin-top:6px">${Math.round(g.km).toLocaleString("el-GR")} <small class="muted" style="font-size:13px">km</small></div>` : ""}
        ${pct != null ? `<div class="bar" style="margin-top:6px"><i style="width:${pct * 100}%;background:${pct >= 1 ? "var(--bad)" : pct >= .9 ? "var(--warn)" : "var(--ok)"}"></i></div><div class="muted" style="font-size:12px;margin-top:3px">όριο ${(+g.alert_km).toLocaleString("el-GR")} km</div>` : ""}
        ${cost[g.id] ? `<div style="font-size:13px;margin-top:6px">Κόστος: <b class="num">${eur(cost[g.id])}</b>${g.km > 0 ? ` · <span class="num">${(cost[g.id] / g.km).toLocaleString("el-GR", { maximumFractionDigits: 2 })} €/km</span>` : ""}</div>` : ""}</div>`;
    }).join("")}</div>`).join("") || `<div class="card empty">Δεν υπάρχει εξοπλισμός. Ο συγχρονισμός με Strava φέρνει αυτόματα ποδήλατα και παπούτσια.</div>`}`;
  $("#showRet").onchange = (e) => { cache.showRetired = e.target.checked; route(); };
  $("#addG").onclick = () => gearForm();
}
async function gearDetail(head, g, comps, cost) {
  if (!g) { main().innerHTML = head + `<div class="card empty">Δεν βρέθηκε.</div>`; return; }
  const exps = guard(await sb.from("expenses").select("*").eq("gear_id", g.id).order("date", { ascending: false }));
  const active = comps.filter((c) => !c.done), hist = comps.filter((c) => c.done);
  main().innerHTML = head + `
    <div class="card"><div class="page-head" style="margin:0"><div><h3>${esc(g.name)} ${g.retired ? "<span class='tag'>αποσυρμένο</span>" : ""}</h3><div class="muted">${GEAR_CATS[g.category]} · ${esc([g.brand, g.model].filter(Boolean).join(" "))}${g.purchase_date ? " · αγορά " + fmtDate(g.purchase_date) : ""}</div></div>
      <div class="btns"><button class="btn sm" id="edG">Επεξεργασία</button></div></div>
      <div class="grid g3" style="margin-top:10px"><div class="kpi"><div class="lbl">Χιλιόμετρα</div><div class="val num">${Math.round(g.km).toLocaleString("el-GR")}</div></div>
      <div class="kpi"><div class="lbl">Κόστος <span class="lock">🔒</span></div><div class="val num">${eur(cost)}</div></div>
      <div class="kpi"><div class="lbl">€/km</div><div class="val num">${g.km > 0 && cost ? (cost / g.km).toLocaleString("el-GR", { maximumFractionDigits: 2 }) : "–"}</div></div></div>
      ${g.notes ? `<p>${esc(g.notes)}</p>` : ""}</div>
    <div class="page-head" style="margin-top:22px"><h2 style="margin:0">Εξαρτήματα & service</h2><button class="btn sm" id="addC">+ Εξάρτημα / service</button></div>
    <div class="list">${active.map((c) => { const s = compStatus(c, g); return `<div class="row"><div class="main"><div class="t">${esc(c.name)}</div><div class="s">από ${fmtDate(c.installed_date)}${s.txt ? " · " + s.txt : ""}</div>${s.pct ? `<div class="bar" style="margin-top:5px"><i style="width:${Math.min(s.pct, 1) * 100}%;background:${s.pct >= 1 ? "var(--bad)" : s.pct >= .9 ? "var(--warn)" : "var(--ok)"}"></i></div>` : ""}</div><div class="btns"><button class="btn sm" data-rep="${c.id}">Αλλαγή ✓</button><button class="icon" data-edc="${c.id}">✎</button></div></div>`; }).join("") || `<div class="empty">Καταχώρισε αλυσίδα, ελαστικά, τακάκια, service αναρτήσεων κ.ά. για να παίρνεις υπενθυμίσεις.</div>`}</div>
    ${hist.length ? `<h2>Ιστορικό αλλαγών</h2><div class="list">${hist.map((c) => `<div class="row"><div class="main"><div class="t">${esc(c.name)}</div><div class="s">τοποθέτηση ${fmtDate(c.installed_date)}${c.notes ? " · " + esc(c.notes) : ""}</div></div><button class="icon" data-edc="${c.id}">✎</button></div>`).join("")}</div>` : ""}
    <div class="page-head" style="margin-top:22px"><h2 style="margin:0">Έξοδα <span class="lock">🔒</span></h2><button class="btn sm" id="addGE">+ Έξοδο</button></div>
    <div class="list">${exps.map((e) => `<div class="row"><div class="main"><div class="t">${esc(e.subcategory || EXP_CATS[e.category]?.n)}${e.description ? " · " + esc(e.description) : ""}</div><div class="s">${fmtDate(e.date)}</div></div><div class="r num">${eur(e.amount)}</div></div>`).join("") || `<div class="empty">Κανένα έξοδο</div>`}</div>`;
  $("#edG").onclick = () => gearForm(g);
  $("#addC").onclick = () => compForm(g);
  $("#addGE").onclick = () => expenseForm({ gear_id: g.id, category: "maintenance" });
  $$("[data-edc]").forEach((b) => b.onclick = () => compForm(g, comps.find((c) => c.id === b.dataset.edc)));
  $$("[data-rep]").forEach((b) => b.onclick = async () => {
    const c = comps.find((x) => x.id === b.dataset.rep);
    if (!confirm(`Αντικατάσταση «${c.name}» σήμερα; Θα ξεκινήσει νέα μέτρηση.`)) return;
    guard(await sb.from("gear_components").update({ done: true }).eq("id", c.id));
    guard(await sb.from("gear_components").insert({ gear_id: g.id, name: c.name, installed_date: today(), installed_at_km: Math.round(g.km), alert_km: c.alert_km, alert_days: c.alert_days }));
    if (confirm("Θέλεις να καταχωρίσεις και το κόστος της αλλαγής;")) expenseForm({ gear_id: g.id, category: "maintenance", description: c.name }); else route();
  });
}
function gearForm(g = null) {
  openSheet(g ? "Επεξεργασία εξοπλισμού" : "Νέος εξοπλισμός", `<form id="gf">
    <div class="frow"><div class="f"><label>Κατηγορία</label><select name="category">${opts(GEAR_CATS, g?.category || "bike")}</select></div><div class="f"><label>Όνομα</label><input name="name" required value="${esc(g?.name || "")}" placeholder="π.χ. Epic 8, Wetsuit, Pegasus 41"></div></div>
    <div class="frow"><div class="f"><label>Μάρκα</label><input name="brand" value="${esc(g?.brand || "")}"></div><div class="f"><label>Μοντέλο</label><input name="model" value="${esc(g?.model || "")}"></div><div class="f"><label>Ημ. αγοράς</label><input type="date" name="purchase_date" value="${g?.purchase_date || ""}"></div></div>
    <div class="frow"><div class="f"><label>Αρχικά km</label><input type="number" name="start_km" value="${g?.start_km ?? 0}"></div><div class="f"><label>Όριο αντικατάστασης (km)</label><input type="number" name="alert_km" value="${g?.alert_km ?? ""}" placeholder="π.χ. 700 για παπούτσια"></div></div>
    <div class="f"><label>Strava gear id <span class="muted">(συμπληρώνεται αυτόματα)</span></label><input name="strava_gear_id" value="${esc(g?.strava_gear_id || "")}"></div>
    <div class="f"><label>Σημειώσεις</label><textarea name="notes" placeholder="πιέσεις ελαστικών, ρυθμίσεις αναρτήσεων, μέγεθος">${esc(g?.notes || "")}</textarea></div>
    <label class="check"><input type="checkbox" name="retired" ${g?.retired ? "checked" : ""}> Αποσυρμένο</label>
    <div class="btns"><button class="btn pri">Αποθήκευση</button>${g ? `<button type="button" class="btn danger" id="delG">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    $("#gf", el).onsubmit = async (e) => { e.preventDefault(); const d = formData(e.target); if (g) guard(await sb.from("gear").update(d).eq("id", g.id)); else g = guard(await sb.from("gear").insert(d).select().single()); closeSheet(); location.hash = "#/gear/g/" + g.id; route(); };
    $("#delG", el) && ($("#delG", el).onclick = async () => { if (!confirm("Διαγραφή; Καλύτερα «Αποσυρμένο» για να κρατήσεις το ιστορικό.")) return; guard(await sb.from("gear").delete().eq("id", g.id)); closeSheet(); location.hash = "#/gear"; });
  });
}
function compForm(g, c = null) {
  const presets = g.category === "bike" ? ["Αλυσίδα", "Κασέτα", "Ελαστικό εμπρός", "Ελαστικό πίσω", "Τακάκια", "Service πιρουνιού", "Service αμορτισέρ", "Υγρό tubeless", "Μπαταρία Di2", "Ταινία τιμονιού"] : g.category === "run" ? ["Πάτοι"] : g.category === "swim" ? ["Γυαλιά", "Σκουφάκι"] : [];
  openSheet(c ? "Εξάρτημα" : "Νέο εξάρτημα / service", `<form id="cf">
    <div class="f"><label>Εξάρτημα</label><input name="name" required list="pre" value="${esc(c?.name || "")}"><datalist id="pre">${presets.map((p) => `<option>${p}</option>`).join("")}</datalist></div>
    <div class="frow"><div class="f"><label>Τοποθέτηση</label><input type="date" name="installed_date" value="${c?.installed_date || today()}"></div><div class="f"><label>Αλλαγή κάθε (km)</label><input type="number" name="alert_km" value="${c?.alert_km ?? ""}"></div><div class="f"><label>ή κάθε (ημέρες)</label><input type="number" name="alert_days" value="${c?.alert_days ?? ""}"></div></div>
    <div class="f"><label>Σημειώσεις</label><input name="notes" value="${esc(c?.notes || "")}"></div>
    <div class="btns"><button class="btn pri">Αποθήκευση</button>${c ? `<button type="button" class="btn danger" id="delC">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    $("#cf", el).onsubmit = async (e) => { e.preventDefault(); const d = formData(e.target); if (c) guard(await sb.from("gear_components").update(d).eq("id", c.id)); else guard(await sb.from("gear_components").insert({ ...d, gear_id: g.id, installed_at_km: Math.round(g.km || 0) })); closeSheet(); route(); };
    $("#delC", el) && ($("#delC", el).onclick = async () => { guard(await sb.from("gear_components").delete().eq("id", c.id)); closeSheet(); route(); });
  });
}

// ============================================================ ΕΞΟΔΑ
async function vExp(tab = "list") {
  const head = `<div class="page-head"><div><h1>Έξοδα</h1><p class="sub" style="margin:0">🔒 Ιδιωτικά: δεν τα βλέπει κανείς άλλος, ούτε ο προπονητής</p></div><button class="btn acc" id="addE">+ Έξοδο</button></div>`
    + tabs("exp", [["list", "Καταχωρίσεις"], ["reports", "Αναφορές"]], tab);
  const year = cache.expYear || new Date().getFullYear();
  const [all, races, gear] = await Promise.all([
    fetchAll(() => sb.from("expenses").select("*").eq("user_id", me.id).order("date", { ascending: false })),
    sb.from("races").select("id,name,date").eq("user_id", me.id).then(guard),
    sb.from("gear").select("id,name,category").eq("user_id", me.id).then(guard),
  ]);
  cache.races = races; cache.gear = gear;
  const rById = Object.fromEntries(races.map((r) => [r.id, r])), gById = Object.fromEntries(gear.map((g) => [g.id, g]));
  const years = [...new Set([new Date().getFullYear(), ...all.map((e) => +e.date.slice(0, 4))])].sort((a, b) => b - a);
  const ex = all.filter((e) => e.date.startsWith(String(year)));
  const yrSel = `<div class="chips">${years.map((y) => `<button class="chip ${y === year ? "on" : ""}" data-y="${y}">${y}</button>`).join("")}</div>`;
  const total = ex.reduce((a, e) => a + +e.amount, 0);
  const byCat = {}; ex.forEach((e) => byCat[e.category] = (byCat[e.category] || 0) + +e.amount);

  if (tab === "reports") {
    const byMonth = Array(12).fill(0); ex.forEach((e) => byMonth[+e.date.slice(5, 7) - 1] += +e.amount);
    const maxM = Math.max(1, ...byMonth), maxC = Math.max(1, ...Object.values(byCat));
    const byRace = {}; ex.filter((e) => e.race_id).forEach((e) => { const r = byRace[e.race_id] = byRace[e.race_id] || { t: 0, c: {} }; r.t += +e.amount; r.c[e.category] = (r.c[e.category] || 0) + +e.amount; });
    const byGear = {}; all.filter((e) => e.gear_id).forEach((e) => byGear[e.gear_id] = (byGear[e.gear_id] || 0) + +e.amount);
    const gk = await loadGearWithKm(me.id, true); const gKm = Object.fromEntries(gk.map((g) => [g.id, g.km]));
    main().innerHTML = head + yrSel + `
      <div class="grid g4"><div class="card kpi"><div class="lbl">Σύνολο ${year}</div><div class="val num">${eur(total)}</div></div><div class="card kpi"><div class="lbl">Μέσος όρος / μήνα</div><div class="val num">${eur(total / (year === new Date().getFullYear() ? new Date().getMonth() + 1 : 12))}</div></div><div class="card kpi"><div class="lbl">Αγώνες με έξοδα</div><div class="val num">${Object.keys(byRace).length}</div></div></div>
      <h2>Ανά κατηγορία</h2><div class="card">${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div style="display:grid;grid-template-columns:150px 1fr 100px;gap:10px;align-items:center;margin:7px 0"><span>${EXP_CATS[k]?.ic || ""} ${EXP_CATS[k]?.n || k}</span><div class="bar" style="height:10px"><i style="width:${v / maxC * 100}%;background:var(--acc)"></i></div><span class="num right">${eur(v)}</span></div>`).join("") || `<div class="empty">—</div>`}</div>
      <h2>Ανά μήνα</h2><div class="card"><svg class="chart" viewBox="0 0 600 170" width="100%">${byMonth.map((v, i) => `<rect x="${i * 50 + 8}" y="${145 - v / maxM * 130}" width="34" height="${Math.max(v / maxM * 130, 0.5)}" rx="3" fill="#138a4a"><title>${eur(v)}</title></rect><text x="${i * 50 + 25}" y="163" text-anchor="middle">${new Date(2000, i, 1).toLocaleDateString("el-GR", { month: "short" })}</text>`).join("")}</svg></div>
      <h2>Κόστος ανά αγώνα</h2><div class="tblwrap"><table class="t"><thead><tr><th>Αγώνας</th><th class="n">Συμμετοχή</th><th class="n">Μετακίνηση</th><th class="n">Διαμονή</th><th class="n">Λοιπά</th><th class="n">Σύνολο</th></tr></thead><tbody>
      ${Object.entries(byRace).sort((a, b) => (rById[a[0]]?.date || "").localeCompare(rById[b[0]]?.date || "")).map(([id, r]) => `<tr><td><a href="#/races/r/${id}">${esc(rById[id]?.name || "?")}</a></td><td class="n">${eur(r.c.entries || 0)}</td><td class="n">${eur(r.c.travel || 0)}</td><td class="n">${eur(r.c.lodging || 0)}</td><td class="n">${eur(r.t - (r.c.entries || 0) - (r.c.travel || 0) - (r.c.lodging || 0))}</td><td class="n"><b>${eur(r.t)}</b></td></tr>`).join("") || `<tr><td colspan="6" class="muted">Σύνδεσε έξοδα με αγώνες για να δεις το πραγματικό κόστος κάθε αγώνα.</td></tr>`}</tbody></table></div>
      <h2>Κόστος εξοπλισμού (όλα τα χρόνια)</h2><div class="tblwrap"><table class="t"><thead><tr><th>Εξοπλισμός</th><th class="n">Κόστος</th><th class="n">km</th><th class="n">€/km</th></tr></thead><tbody>
      ${Object.entries(byGear).sort((a, b) => b[1] - a[1]).map(([id, v]) => `<tr><td><a href="#/gear/g/${id}">${esc(gById[id]?.name || "?")}</a></td><td class="n">${eur(v)}</td><td class="n">${Math.round(gKm[id] || 0).toLocaleString("el-GR")}</td><td class="n">${gKm[id] > 0 ? (v / gKm[id]).toLocaleString("el-GR", { maximumFractionDigits: 2 }) : "–"}</td></tr>`).join("") || `<tr><td colspan="4" class="muted">—</td></tr>`}</tbody></table></div>`;
  } else {
    const cf = cache.expCat || "all";
    const shown = ex.filter((e) => cf === "all" || e.category === cf);
    main().innerHTML = head + yrSel + `
      <div class="chips">${[["all", "Όλες"], ...Object.entries(EXP_CATS).map(([k, v]) => [k, v.ic + " " + v.n])].map(([k, n]) => `<button class="chip ${cf === k ? "on" : ""}" data-c="${k}">${n}${k !== "all" && byCat[k] ? " · " + eur(byCat[k]) : ""}</button>`).join("")}</div>
      <div class="card kpi" style="margin-bottom:12px"><div class="lbl">${cf === "all" ? "Σύνολο " + year : EXP_CATS[cf].n + " " + year}</div><div class="val num">${eur(shown.reduce((a, e) => a + +e.amount, 0))}</div></div>
      <div class="list">${shown.map((e) => `<div class="row click" data-e="${e.id}"><div class="sport-ic" style="background:var(--acc-soft)">${EXP_CATS[e.category]?.ic || "📦"}</div><div class="main"><div class="t">${esc(e.subcategory || EXP_CATS[e.category]?.n || e.category)}${e.description ? " · " + esc(e.description) : ""}</div><div class="s">${fmtDate(e.date)}${e.vendor ? " · " + esc(e.vendor) : ""}${e.race_id ? " · 🏁 " + esc(rById[e.race_id]?.name || "") : ""}${e.gear_id ? " · 🧰 " + esc(gById[e.gear_id]?.name || "") : ""}</div></div><div class="r num"><b>${eur(e.amount)}</b></div></div>`).join("") || `<div class="empty">Καμία καταχώριση</div>`}</div>`;
    $$("[data-c]").forEach((b) => b.onclick = () => { cache.expCat = b.dataset.c; route(); });
    $$("[data-e]").forEach((r) => r.onclick = () => expenseForm(all.find((e) => e.id === r.dataset.e)));
  }
  $$("[data-y]").forEach((b) => b.onclick = () => { cache.expYear = +b.dataset.y; route(); });
  $("#addE").onclick = () => expenseForm();
}
async function expenseForm(e = {}) {
  if (!cache.races) cache.races = guard(await sb.from("races").select("id,name,date").eq("user_id", me.id));
  if (!cache.gear) cache.gear = guard(await sb.from("gear").select("id,name,category").eq("user_id", me.id));
  const cat = e.category || "travel";
  const racesSorted = cache.races.slice().sort((a, b) => b.date.localeCompare(a.date));
  openSheet(e.id ? "Επεξεργασία εξόδου" : "Νέο έξοδο", `<form id="xf">
    <div class="frow"><div class="f"><label>Ποσό (€)</label><input name="amount" required inputmode="decimal" value="${e.amount ?? ""}" style="font-size:20px;font-weight:700" autofocus></div><div class="f"><label>Ημερομηνία</label><input type="date" name="date" value="${e.date || today()}"></div></div>
    <div class="f"><label>Κατηγορία</label><div class="chips" id="catChips">${Object.entries(EXP_CATS).map(([k, v]) => `<button type="button" class="chip ${k === cat ? "on" : ""}" data-k="${k}">${v.ic} ${v.n}</button>`).join("")}</div><input type="hidden" name="category" value="${cat}"></div>
    <div class="f"><label>Υποκατηγορία</label><div class="chips" id="subChips"></div><input type="hidden" name="subcategory" value="${esc(e.subcategory || "")}"></div>
    <div class="frow"><div class="f"><label>Περιγραφή</label><input name="description" value="${esc(e.description || "")}" placeholder="π.χ. Πειραιάς–Σαντορίνη μετ' επιστροφής"></div><div class="f"><label>Κατάστημα / πάροχος</label><input name="vendor" value="${esc(e.vendor || "")}"></div></div>
    <div class="frow"><div class="f"><label>🏁 Αγώνας</label><select name="race_id"><option value="">—</option>${racesSorted.map((r) => `<option value="${r.id}" ${r.id === e.race_id ? "selected" : ""}>${esc(r.name)} (${fmtDate(r.date)})</option>`).join("")}</select></div>
    <div class="f"><label>🧰 Εξοπλισμός</label><select name="gear_id"><option value="">—</option>${cache.gear.map((g) => `<option value="${g.id}" ${g.id === e.gear_id ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></div></div>
    <div class="btns"><button class="btn pri">Αποθήκευση</button>${e.id ? `<button type="button" class="btn danger" id="delX">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    const subs = () => { const k = $("[name=category]", el).value, cur = $("[name=subcategory]", el).value; $("#subChips", el).innerHTML = EXP_CATS[k].subs.map((s) => `<button type="button" class="chip ${s === cur ? "on" : ""}" data-s="${esc(s)}">${esc(s)}</button>`).join("") || `<span class="muted">—</span>`; $$("[data-s]", el).forEach((b) => b.onclick = () => { $("[name=subcategory]", el).value = b.classList.contains("on") ? "" : b.dataset.s; subs(); }); };
    $$("#catChips .chip", el).forEach((b) => b.onclick = () => { $$("#catChips .chip", el).forEach((x) => x.classList.remove("on")); b.classList.add("on"); $("[name=category]", el).value = b.dataset.k; $("[name=subcategory]", el).value = ""; subs(); });
    subs();
    $("#xf", el).onsubmit = async (ev) => {
      ev.preventDefault(); const d = formData(ev.target); d.amount = Number(String(d.amount).replace(",", "."));
      if (!(d.amount >= 0)) return toast("Μη έγκυρο ποσό");
      if (e.id) guard(await sb.from("expenses").update(d).eq("id", e.id)); else guard(await sb.from("expenses").insert(d));
      closeSheet(); toast("✓ " + eur(d.amount)); route();
    };
    $("#delX", el) && ($("#delX", el).onclick = async () => { if (!confirm("Διαγραφή εξόδου;")) return; guard(await sb.from("expenses").delete().eq("id", e.id)); closeSheet(); route(); });
  });
}

// ============================================================ ΡΥΘΜΙΣΕΙΣ
async function vSettings() {
  let st = { connected: false };
  try { st = await stravaCall("status"); } catch (e) { st.err = e.message; }
  await loadLinks();
  const links = guard(await sb.from("coach_links").select("*").eq("athlete_id", me.id).neq("status", "revoked").order("created_at"));
  const coachNames = Object.fromEntries(cache.myCoaches.map((c) => [c.link_id, c.full_name]));
  const scopes = [["share_races", "🏁 Αγώνες"], ["share_gym", "🏋️ Γυμναστήριο"], ["share_metrics", "📏 Μετρήσεις"], ["share_gear", "🧰 Εξοπλισμός (χωρίς τιμές)"]];
  main().innerHTML = `<h1>Ρυθμίσεις</h1><p class="sub">Λογαριασμός, Strava, προπονητές</p>
    <div class="grid g2">
    <div class="card"><h3>👤 Προφίλ</h3><form id="pf" style="margin-top:10px"><div class="f"><label>Ονοματεπώνυμο (το βλέπει ο προπονητής)</label><input name="full_name" value="${esc(profile?.full_name || "")}"></div><div class="muted" style="font-size:13px;margin-bottom:10px">${esc(me.email)}</div><button class="btn sm pri">Αποθήκευση</button></form></div>
    <div class="card"><h3>🟧 Strava</h3>
      ${st.err ? `<p class="note">Δεν απαντά το Edge Function «strava»: ${esc(st.err)}. Δες το README.</p>` : ""}
      ${st.connected ? `<p>Συνδεδεμένο ✓${st.last_sync ? ` · τελευταίος συγχρονισμός ${new Date(st.last_sync).toLocaleString("el-GR")}` : ""}</p><div class="btns"><button class="btn pri" id="sNow">↻ Συγχρονισμός</button><button class="btn" id="sFull">Όλο το ιστορικό</button><button class="btn danger" id="sOff">Αποσύνδεση</button></div><p class="muted" style="font-size:12.5px">Η αποσύνδεση σβήνει όλες τις δραστηριότητες Strava από την εφαρμογή, όπως απαιτούν οι όροι του Strava.</p>`
      : `<p class="muted">Οι δραστηριότητες από Strava φαίνονται <b>μόνο σε σένα</b>. Ο προπονητής σου τις βλέπει στο Training Tilt.</p><button class="btn acc" id="sOn">Σύνδεση με Strava</button>`}
    </div></div>

    <h2>👥 Οι προπονητές μου</h2>
    <p class="muted" style="margin-top:-4px">Δημιούργησε κωδικό πρόσκλησης και δώσ' τον στον προπονητή σου. Θα βλέπει <b>μόνο για ανάγνωση</b> ό,τι επιλέξεις. <b>Τα έξοδα και οι δραστηριότητες Strava δεν μοιράζονται ποτέ.</b></p>
    <div class="list">${links.map((l) => `<div class="row" style="flex-wrap:wrap"><div class="main" style="min-width:220px"><div class="t">${l.status === "active" ? esc(coachNames[l.id] || "Προπονητής") : `Κωδικός: <span class="mono" style="font-size:17px;letter-spacing:.08em">${l.invite_code}</span>`} ${l.label ? `<span class="muted">· ${esc(l.label)}</span>` : ""}</div><div class="s">${l.status === "active" ? "Ενεργός από " + fmtDate(l.accepted_at) : "Αναμένει αποδοχή"}</div></div>
      <div style="display:flex;gap:12px;flex-wrap:wrap">${scopes.map(([k, n]) => `<label class="check" style="font-size:13px"><input type="checkbox" data-l="${l.id}" data-k="${k}" ${l[k] ? "checked" : ""}>${n}</label>`).join("")}</div>
      <button class="btn sm danger" data-rv="${l.id}">${l.status === "active" ? "Ανάκληση" : "Ακύρωση"}</button></div>`).join("") || `<div class="empty">Δεν έχεις συνδέσει προπονητή.</div>`}</div>
    <form id="inv" class="btns" style="margin-top:10px"><input name="label" placeholder="Σημείωση (π.χ. όνομα προπονητή)" style="max-width:280px"><button class="btn">+ Νέος κωδικός πρόσκλησης</button></form>

    <h2>🔑 Κωδικός από τον προπονητή μου</h2>
    <p class="muted" style="margin-top:-4px">Αν ο προπονητής σου σε έχει ήδη καταχωρίσει στο Pitbox, βάλε τον κωδικό που σου έδωσε για να βλέπεις τα τεστ, τις ζώνες και τους αγώνες σου.</p>
    <form id="claim"><div class="btns"><input name="code" placeholder="Κωδικός αθλητή" style="max-width:220px;text-transform:uppercase" class="mono" required><button class="btn pri">Ενεργοποίηση</button></div>
    <label class="check" style="font-size:13px"><input type="checkbox" name="consent" required> Συμφωνώ ο προπονητής μου να καταγράφει και να επεξεργάζεται στοιχεία υγείας και επιδόσεων (τραυματισμοί, παλμοί, βάρος, τεστ) για τον σκοπό της προπόνησής μου.</label></form>
    ${cache.myRecords?.length ? `<p class="tag ok" style="margin-top:6px">✓ Συνδεδεμένος με ${cache.myRecords.length} καρτέλα προπονητή · <a href="#/mytests">Τεστ & ζώνες</a></p>` : ""}

    <h2>🧑‍🏫 Είμαι προπονητής</h2>
    <label class="check"><input type="checkbox" id="isCoach" ${profile?.is_coach ? "checked" : ""}> Ενεργοποίηση λειτουργίας προπονητή <span class="muted">(καρτέλες αθλητών, τεστ, αγώνες ομάδας, ανάλυση)</span></label>
    <form id="acc" class="btns"><input name="code" placeholder="Κωδικός από αθλητή" style="max-width:220px;text-transform:uppercase" class="mono" required><button class="btn pri">Σύνδεση με αθλητή</button></form>
    ${coachOf.length ? `<div class="list" style="margin-top:10px">${coachOf.map((a) => `<div class="row click" onclick="location.hash='#/coach/${a.other_id}'"><div class="main"><div class="t">${esc(a.full_name || "Αθλητής")}</div><div class="s">${[a.share_races && "αγώνες", a.share_gym && "γυμναστήριο", a.share_metrics && "μετρήσεις", a.share_gear && "εξοπλισμός"].filter(Boolean).join(" · ")}</div></div><button class="btn sm" data-leave="${a.link_id}" onclick="event.stopPropagation()">Αποχώρηση</button></div>`).join("")}</div>` : ""}

    <h2>📱 Εγκατάσταση στο κινητό</h2>
    <div class="card" id="instCard">${installHelp()}<p class="muted" style="font-size:12.5px;margin-bottom:0">Το Pitbox ανοίγει τότε σαν κανονική εφαρμογή: δικό του εικονίδιο, πλήρης οθόνη, πιο γρήγορο άνοιγμα.</p></div>

    <h2>💾 Δεδομένα</h2>
    <div class="btns"><button class="btn" id="exp">Εξαγωγή όλων (JSON)</button><button class="btn" id="expCsv">Έξοδα σε CSV</button></div>`;

  $("#pf").onsubmit = async (e) => { e.preventDefault(); const d = formData(e.target); guard(await sb.from("profiles").update(d).eq("id", me.id)); profile = { ...profile, ...d }; toast("✓ Αποθηκεύτηκε"); renderNav("settings"); };
  $("#sOn") && ($("#sOn").onclick = stravaConnect);
  $("#sNow") && ($("#sNow").onclick = () => stravaSync(false));
  $("#sFull") && ($("#sFull").onclick = () => stravaSync(true));
  $("#sOff") && ($("#sOff").onclick = async () => { if (!confirm("Αποσύνδεση Strava; Θα διαγραφούν οι δραστηριότητες Strava από την εφαρμογή.")) return; try { await stravaCall("disconnect"); toast("Αποσυνδέθηκε"); route(); } catch (e) { toast(e.message); } });
  $$("[data-l]").forEach((c) => c.onchange = async () => { guard(await sb.from("coach_links").update({ [c.dataset.k]: c.checked }).eq("id", c.dataset.l)); toast("✓ Ενημερώθηκε"); });
  $$("[data-rv]").forEach((b) => b.onclick = async () => { if (!confirm("Ο προπονητής θα χάσει την πρόσβαση. Συνέχεια;")) return; guard(await sb.from("coach_links").update({ status: "revoked" }).eq("id", b.dataset.rv)); route(); });
  $("#inv").onsubmit = async (e) => { e.preventDefault(); const d = formData(e.target); const l = guard(await sb.from("coach_links").insert({ label: d.label }).select().single()); toast("Κωδικός: " + l.invite_code, 6000); route(); };
  $("#isCoach").onchange = async (e) => { guard(await sb.from("profiles").update({ is_coach: e.target.checked }).eq("id", me.id)); profile.is_coach = e.target.checked; if (e.target.checked) { toast("✓ Λειτουργία προπονητή ενεργή"); setMode("coach"); } else { setMode("athlete"); } };
  $("#claim").onsubmit = async (e) => { e.preventDefault(); const d = formData(e.target); const { error } = await sb.rpc("claim_athlete", { p_code: d.code, p_consent: !!d.consent }); if (error) return toast(error.message, 4500); toast("✓ Συνδέθηκες με τον προπονητή σου"); await loadLinks(); location.hash = "#/mytests"; };
  $("#acc").onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.rpc("accept_invite", { p_code: formData(e.target).code }); if (error) return toast(error.message, 4500); toast("✓ Συνδέθηκες με τον αθλητή"); await loadLinks(); route(); };
  $$("[data-leave]").forEach((b) => b.onclick = async () => { if (!confirm("Αποχώρηση από αυτόν τον αθλητή;")) return; guard(await sb.from("coach_links").update({ status: "revoked" }).eq("id", b.dataset.leave)); await loadLinks(); route(); });
  bindInstall($("#instCard"));
  $("#exp").onclick = exportAll;
  $("#expCsv").onclick = exportCsv;
}
async function exportAll() {
  const t = ["profiles", "races", "metrics", "gear", "gear_components", "gym_sessions", "gym_sets", "expenses", "activities"];
  const out = { exported_at: new Date().toISOString() };
  for (const name of t) out[name] = await fetchAll(() => sb.from(name).select("*").eq(name === "profiles" ? "id" : "user_id", me.id));
  out.my_exercises = guard(await sb.from("gym_exercises").select("*").eq("user_id", me.id));
  download(`pitbox-${today()}.json`, JSON.stringify(out, null, 2), "application/json");
}
async function exportCsv() {
  const rows = await fetchAll(() => sb.from("expenses").select("*").eq("user_id", me.id).order("date"));
  const cols = ["date", "category", "subcategory", "amount", "description", "vendor"];
  const csv = "﻿" + [cols.join(";")].concat(rows.map((r) => cols.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""').replace(".", c === "amount" ? "," : ".")}"`).join(";"))).join("\n");
  download(`exoda-${today()}.csv`, csv, "text/csv");
}
function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }

// ============================================================ ΠΡΟΒΟΛΗ ΠΡΟΠΟΝΗΤΗ (read-only)
async function vCoach(athleteId, tab) {
  const a = coachOf.find((x) => x.other_id === athleteId);
  if (!a) { main().innerHTML = `<div class="card empty">Δεν έχεις πρόσβαση σε αυτόν τον αθλητή.</div>`; return; }
  const avail = [["races", "🏁 Αγώνες", a.share_races], ["gym", "🏋️ Γυμναστήριο", a.share_gym], ["metrics", "📏 Μετρήσεις", a.share_metrics], ["gear", "🧰 Εξοπλισμός", a.share_gear]].filter((x) => x[2]);
  if (!avail.length) { main().innerHTML = `<h1>${esc(a.full_name)}</h1><div class="card empty">Ο αθλητής δεν μοιράζεται κάτι αυτή τη στιγμή.</div>`; return; }
  const [t, sub] = (tab || avail[0][0]).split(":");
  const head = `<div class="page-head"><div><h1>${esc(a.full_name || "Αθλητής")}</h1><p class="sub" style="margin:0">Προβολή προπονητή · μόνο ανάγνωση</p></div></div>
    <div class="tabs">${avail.map(([k, n]) => `<a href="#/coach/${athleteId}/${k}" class="${t === k ? "on" : ""}">${n}</a>`).join("")}</div>`;
  if (t === "races") {
    const races = guard(await sb.from("races").select("*").eq("user_id", athleteId).order("date", { ascending: false }));
    if (sub) return raceDetail(head, races.find((r) => r.id === sub), 0, true);
    const up = races.filter((r) => r.date >= today()).reverse(), past = races.filter((r) => r.date < today());
    main().innerHTML = head + `<h2>Επερχόμενοι</h2>${raceList(up, null, `#/coach/${athleteId}/races:`)}<h2>Ολοκληρωμένοι</h2>${raceList(past, null, `#/coach/${athleteId}/races:`)}`;
  } else if (t === "gym") {
    cache.ex = null; await loadExercises();
    if (sub === "progress") return gymProgress(head + `<div class="chips"><a class="chip" href="#/coach/${athleteId}/gym">Ιστορικό</a><span class="chip on">Πρόοδος</span></div>`, athleteId);
    if (sub) return gymSession(head, sub, athleteId, true);
    await gymLog(head + `<div class="chips"><span class="chip on">Ιστορικό</span><a class="chip" href="#/coach/${athleteId}/gym:progress">Πρόοδος</a></div>`, athleteId, true, `#/coach/${athleteId}/gym:`);
  } else if (t === "metrics") {
    await perfMetrics(head, athleteId, true);
  } else if (t === "gear") {
    const [gear, comps] = await Promise.all([loadGearWithKm(athleteId, false), sb.from("gear_components").select("*").eq("user_id", athleteId).eq("done", false).then(guard)]);
    main().innerHTML = head + `<p class="muted">Χωρίς τιμές και χωρίς χιλιόμετρα Strava (όροι Strava). Φαίνονται οι ημερομηνίες τοποθέτησης.</p>` + Object.keys(GEAR_CATS).map((k) => { const l = gear.filter((g) => g.category === k && !g.retired); return l.length ? `<h2>${GEAR_CATS[k]}</h2><div class="list">${l.map((g) => `<div class="row"><div class="main"><div class="t">${esc(g.name)}</div><div class="s">${esc([g.brand, g.model].filter(Boolean).join(" "))}${g.purchase_date ? " · από " + fmtDate(g.purchase_date) : ""}</div>${comps.filter((c) => c.gear_id === g.id).map((c) => `<div class="s">🔧 ${esc(c.name)} · ${fmtDate(c.installed_date)}</div>`).join("")}</div></div>`).join("")}</div>` : ""; }).join("");
  }
}

// ============================================================ ΣΥΝΔΕΣΗ
function vAuth() {
  $("#side").style.display = "none"; $("#tabbar").style.display = "none"; $("#app").style.display = "block";
  let mode = "in";
  const draw = () => {
    main().innerHTML = `<div class="auth"><div class="brand" style="padding:0 0 14px"><img class="brand-mark" src="icon.svg" alt=""><div><b>Pitbox</b><small class="muted">τρίαθλο · ποδήλατο · δύναμη</small></div></div>
      <h2 style="margin-top:4px">${mode === "in" ? "Σύνδεση" : "Νέος λογαριασμός"}</h2>
      <form id="af">${mode === "up" ? `<div class="f"><label>Ονοματεπώνυμο</label><input name="full_name" required></div>` : ""}
      <div class="f"><label>Email</label><input type="email" name="email" required autocomplete="email"></div>
      <div class="f"><label>Κωδικός</label><input type="password" name="password" required minlength="8" autocomplete="${mode === "in" ? "current-password" : "new-password"}"></div>
      <button class="btn pri" style="width:100%;justify-content:center">${mode === "in" ? "Είσοδος" : "Δημιουργία"}</button></form>
      <p style="text-align:center;font-size:14px;margin-top:14px"><a href="javascript:void 0" id="sw">${mode === "in" ? "Δεν έχεις λογαριασμό; Εγγραφή" : "Έχεις λογαριασμό; Σύνδεση"}</a>${mode === "in" ? ` · <a href="javascript:void 0" id="fg">Ξέχασα τον κωδικό</a>` : ""}</p></div>`;
    $("#sw").onclick = () => { mode = mode === "in" ? "up" : "in"; draw(); };
    $("#fg") && ($("#fg").onclick = async () => { const em = $("[name=email]").value; if (!em) return toast("Γράψε πρώτα το email"); await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname }); toast("Στάλθηκε email επαναφοράς"); });
    $("#af").onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      const r = mode === "in" ? await sb.auth.signInWithPassword({ email: d.email, password: d.password })
        : await sb.auth.signUp({ email: d.email, password: d.password, options: { data: { full_name: d.full_name }, emailRedirectTo: location.origin + location.pathname } });
      if (r.error) return toast(r.error.message, 4500);
      if (mode === "up" && !r.data.session) return toast("Έλεγξε το email σου για επιβεβαίωση", 6000);
      location.reload();
    };
  };
  draw();
}

function vSetup() {
  $("#side").style.display = "none"; $("#tabbar").style.display = "none"; $("#app").style.display = "block";
  let d = {}; try { d = JSON.parse(localStorage.getItem("pitbox_setup") || "{}"); } catch (_) {}
  const save = () => { try { localStorage.setItem("pitbox_setup", JSON.stringify(d)); } catch (_) {} };
  const site = location.origin + location.pathname.replace(/index\.html$/, "");
  const ref = () => (String(d.url || "").match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1];
  const dash = (p) => `https://supabase.com/dashboard/project/${ref()}/${p}`;
  const copyBtn = (id, label = "Αντιγραφή") => `<button type="button" class="btn sm" data-copy="${id}">📋 ${label}</button>`;
  const val = (t) => `<code class="mono" style="background:#f1f3ef;padding:3px 8px;border-radius:6px">${esc(t)}</code>`;
  const step = (n, title, done, body) => `<div class="card" style="margin-bottom:12px;${done ? "border-color:#b2f2bb" : ""}"><div style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><span class="brand-mark" style="width:30px;height:30px;font-size:15px;background:${done ? "var(--ok)" : "var(--ink)"}">${done ? "✓" : n}</span><h3>${title}</h3></div>${body}</div>`;

  const draw = () => {
    const okUrl = !!ref(), okKey = String(d.key || "").length > 30, okStrava = /^\d+$/.test(String(d.strava || ""));
    main().innerHTML = `<div style="max-width:760px;margin:0 auto">
      <div class="brand" style="padding:0 0 6px"><img class="brand-mark" src="icon.svg" alt=""><div><b style="color:var(--ink)">Pitbox · Οδηγός εγκατάστασης</b><small class="muted">Γίνεται μία φορά από τον διαχειριστή. Οι αθλητές και οι προπονητές δεν βλέπουν ποτέ αυτή τη σελίδα.</small></div></div>

      ${step(1, "Σύνδεση με το Supabase", d.connOk, `
        <p class="muted" style="margin-top:0">Στο Supabase: ⚙️ <b>Project Settings → API Keys</b> (ή <b>Data API</b>).</p>
        <form id="s1"><div class="f"><label>Project URL</label><input name="url" value="${esc(d.url || "")}" placeholder="https://xxxxxxxx.supabase.co"></div>
        <div class="f"><label>anon / publishable key <span class="muted">(ΟΧΙ το service_role / secret)</span></label><input name="key" value="${esc(d.key || "")}" placeholder="eyJ... ή sb_publishable_..."></div>
        <div class="btns"><button class="btn pri">Έλεγχος σύνδεσης</button>${okUrl ? `<a class="btn" target="_blank" rel="noopener" href="${dash("settings/api-keys")}">Άνοιγμα σελίδας κλειδιών ↗</a>` : ""}</div><div id="s1msg" style="margin-top:8px"></div></form>`)}

      ${step(2, "Δημιουργία πινάκων (SQL)", d.dbOk, okUrl ? `
        <ol style="margin:0;padding-left:20px;line-height:1.9"><li>${copyBtn("sql", "Αντιγραφή SQL")}</li>
        <li><a target="_blank" rel="noopener" href="${dash("sql/new")}">Άνοιγμα SQL Editor ↗</a> → επικόλληση (Ctrl+V) → <b>Run</b></li>
        <li>Μόλις δεις «Success», ξαναπάτα <b>Έλεγχος σύνδεσης</b> στο βήμα 1.</li></ol>` : `<p class="muted">Συμπλήρωσε πρώτα το βήμα 1.</p>`)}

      ${step(3, "Ρύθμιση σύνδεσης χρηστών", d.authDone, okUrl ? `
        <p style="margin-top:0">Στο <a target="_blank" rel="noopener" href="${dash("auth/url-configuration")}">Authentication → URL Configuration ↗</a> βάλε:</p>
        <p>Site URL: ${val(site)} ${copyBtn("site")}</p><p>Redirect URLs → Add URL: το ίδιο.</p>
        <label class="check"><input type="checkbox" id="authDone" ${d.authDone ? "checked" : ""}> Έγινε</label>` : `<p class="muted">Συμπλήρωσε πρώτα το βήμα 1.</p>`)}

      ${step(4, "Εφαρμογή στο Strava", okStrava, `
        <p style="margin-top:0">Άνοιξε το <a target="_blank" rel="noopener" href="https://www.strava.com/settings/api">strava.com/settings/api ↗</a> και συμπλήρωσε:</p>
        <div class="tblwrap"><table class="t"><tbody>
          <tr><td>Application Name</td><td>${val("Pitbox")}</td></tr>
          <tr><td>Category</td><td>Training</td></tr>
          <tr><td>Website</td><td>${val(site)}</td></tr>
          <tr><td>Authorization Callback Domain</td><td>${val(location.hostname)} ${copyBtn("domain")}</td></tr></tbody></table></div>
        <p>Πάτα Create, ανέβασε ένα οποιοδήποτε εικονίδιο και αντέγραψε εδώ το <b>Client ID</b>:</p>
        <form id="s4" class="btns"><input name="strava" value="${esc(d.strava || "")}" placeholder="π.χ. 184523" style="max-width:200px" inputmode="numeric"><button class="btn">Αποθήκευση</button></form>
        <p class="muted" style="font-size:13px">Το <b>Client Secret</b> δεν το γράφεις εδώ. Θα μπει στο βήμα 5, μέσα στο Supabase.</p>`)}

      ${step(5, "Λειτουργία Strava στον server", d.fnOk, okUrl ? `
        <ol style="margin:0;padding-left:20px;line-height:1.9">
        <li><a target="_blank" rel="noopener" href="${dash("functions")}">Edge Functions ↗</a> → <b>Deploy a new function</b> → <b>Via Editor</b></li>
        <li>Όνομα function: ${val("strava")} ${copyBtn("fnname")}</li>
        <li>Σβήσε τον κώδικα που έχει, ${copyBtn("fn", "Αντιγραφή κώδικα")} και επικόλλησε → <b>Deploy</b></li>
        <li><a target="_blank" rel="noopener" href="${dash("functions/secrets")}">Edge Functions → Secrets ↗</a>: πρόσθεσε<br>${val("STRAVA_CLIENT_ID")} = το Client ID<br>${val("STRAVA_CLIENT_SECRET")} = το Client Secret από τη σελίδα του Strava</li></ol>
        <div class="btns" style="margin-top:10px"><button type="button" class="btn pri" id="fnTest">Έλεγχος function</button></div><div id="fnmsg" style="margin-top:8px"></div>` : `<p class="muted">Συμπλήρωσε πρώτα το βήμα 1.</p>`)}

      ${step(6, "Δημοσίευση", false, okUrl && okKey ? `
        <p style="margin-top:0">Τελευταίο βήμα: αντικατέστησε το περιεχόμενο του <b>config.js</b> στο GitHub με αυτό:</p>
        <textarea id="cfgOut" class="mono" readonly style="min-height:120px;font-size:12.5px">${esc(cfgText())}</textarea>
        <div class="btns" style="margin-top:8px">${copyBtn("cfg", "Αντιγραφή config.js")}${location.hostname.endsWith("github.io") ? `<a class="btn pri" target="_blank" rel="noopener" href="https://github.com/${location.hostname.split(".")[0]}/${location.pathname.split("/")[1]}/edit/main/config.js">Άνοιγμα config.js στο GitHub ↗</a>` : ""}</div>
        <p class="muted" style="font-size:13px">Στο GitHub: σβήσε τα πάντα → επικόλληση → <b>Commit changes</b>. Σε 1–2 λεπτά, με ανανέωση της σελίδας, εμφανίζεται η οθόνη σύνδεσης.</p>
        <button type="button" class="btn" id="preview">Δοκιμή τώρα σε αυτόν τον browser</button>` : `<p class="muted">Συμπλήρωσε πρώτα το βήμα 1.</p>`)}
    </div>`;

    $("#s1").onsubmit = async (e) => { e.preventDefault(); Object.assign(d, formData(e.target)); d.url = String(d.url || "").trim().replace(/\/rest\/v1\/?$/, "").replace(/\/$/, ""); d.key = String(d.key || "").trim(); save(); await testDb(); };
    $("#s4") && ($("#s4").onsubmit = (e) => { e.preventDefault(); d.strava = String(formData(e.target).strava || "").trim(); save(); draw(); });
    $("#authDone") && ($("#authDone").onchange = (e) => { d.authDone = e.target.checked; save(); draw(); });
    $("#fnTest") && ($("#fnTest").onclick = testFn);
    $("#preview") && ($("#preview").onclick = () => { try { localStorage.setItem("pitbox_preview", "1"); } catch (_) {} location.reload(); });
    $$("[data-copy]").forEach((b) => b.onclick = () => copy(b.dataset.copy));
  };
  const cfgText = () => `window.PITBOX_CONFIG = {\n  SUPABASE_URL: "${d.url || ""}",\n  SUPABASE_ANON_KEY: "${d.key || ""}",\n  STRAVA_CLIENT_ID: "${d.strava || ""}"\n};\n`;
  const msg = (id, ok, t) => { const el = $("#" + id); if (el) el.innerHTML = `<div class="${ok ? "tag ok" : "note"}" style="${ok ? "font-size:13px;padding:6px 10px" : ""}">${t}</div>`; };
  async function testDb() {
    if (!ref()) return msg("s1msg", false, "Το URL πρέπει να είναι της μορφής https://xxxx.supabase.co");
    try {
      const r = await fetch(`${d.url}/rest/v1/profiles?select=id&limit=1`, { headers: d.key.startsWith("eyJ") ? { apikey: d.key, Authorization: `Bearer ${d.key}` } : { apikey: d.key } });
      let body = {}; try { body = await r.json(); } catch (_) {}
      const txt = JSON.stringify(body);
      if (/Invalid API key|No API key|invalid.*key/i.test(txt)) { d.dbOk = false; d.connOk = false; save(); draw(); return msg("s1msg", false, `Το Supabase απορρίπτει το κλειδί (HTTP ${r.status}: ${esc(body.message || body.msg || txt).slice(0, 160)}). Αντέγραψε ξανά ολόκληρο το <b>publishable</b> κλειδί με το κουμπί αντιγραφής του Supabase.`); }
      // 200 = υπάρχει ο πίνακας · 42501 = υπάρχει, αλλά ο ανώνυμος επισκέπτης δεν έχει πρόσβαση (σωστό)
      const tablesOk = r.ok || body.code === "42501";
      const missing = r.status === 404 || body.code === "PGRST205" || body.code === "42P01";
      d.connOk = true; d.dbOk = tablesOk; save(); draw();
      msg("s1msg", true, tablesOk ? "✓ Συνδέθηκε και οι πίνακες υπάρχουν" : missing ? "✓ Η σύνδεση δουλεύει. Λείπουν οι πίνακες: κάνε το βήμα 2." : `✓ Η σύνδεση δουλεύει (απάντηση ${r.status}${body.code ? " · " + esc(body.code) : ""}). Κάνε το βήμα 2.`);
    } catch (e) { d.connOk = false; save(); draw(); msg("s1msg", false, "Δεν απαντά το Supabase: έλεγξε το URL."); }
  }
  async function testFn() {
    try {
      const r = await fetch(`${d.url}/functions/v1/strava`, { method: "POST", headers: { apikey: d.key, Authorization: `Bearer ${d.key}`, "Content-Type": "application/json" }, body: JSON.stringify({ action: "status" }) });
      const ok = r.status !== 404; // 401 = υπάρχει, απλώς δεν είναι συνδεδεμένος χρήστης
      d.fnOk = ok; save(); draw();
      msg("fnmsg", ok, ok ? "✓ Το function «strava» είναι ανεβασμένο" : `Δεν βρέθηκε το function «strava» (HTTP ${r.status}). Έλεγξε ότι το όνομα είναι ακριβώς strava.`);
    } catch (e) { msg("fnmsg", false, "Δεν βρέθηκε το function «strava»."); }
  }
  async function copy(what) {
    let text = "";
    if (what === "site") text = site; else if (what === "domain") text = location.hostname; else if (what === "fnname") text = "strava"; else if (what === "cfg") text = cfgText();
    else {
      text = what === "sql" ? SETUP_ASSETS.sql : SETUP_ASSETS.fn;
    }
    try { await navigator.clipboard.writeText(text); toast("✓ Αντιγράφηκε"); }
    catch (_) { openSheet("Αντιγραφή", `<textarea class="mono" style="min-height:300px;font-size:12px">${esc(text)}</textarea>`); }
  }
  draw();
}

// ============================================================ εκκίνηση
(async function init() {
  if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || !window.supabase) return vSetup();
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") { const p = prompt("Νέος κωδικός (τουλάχιστον 8 χαρακτήρες):"); if (p) sb.auth.updateUser({ password: p }).then((r) => toast(r.error ? r.error.message : "✓ Ο κωδικός άλλαξε")); } });
  if (!session) return vAuth();
  me = session.user;
  profile = (await sb.from("profiles").select("*").eq("id", me.id).maybeSingle()).data || {};
  await loadLinks().catch(() => {});
  await handleStravaReturn();
  route();
})();

// Ενσωματωμένα αρχεία για τον οδηγό εγκατάστασης (αντίγραφο των supabase/schema.sql και supabase/functions/strava/index.ts)
const SETUP_ASSETS = {"sql": "-- =====================================================================\n--  Pitbox: αθλητικές επιδόσεις, αγώνες, εξοπλισμός, έξοδα\n--  Σχήμα βάσης για Supabase (Postgres). Τρέξτε το μία φορά στο SQL Editor.\n--\n--  Κανόνες πρόσβασης (επιβάλλονται από τη βάση με RLS, όχι από το UI):\n--   * Κάθε χρήστης βλέπει και αλλάζει ΜΟΝΟ τα δικά του δεδομένα.\n--   * Ο προπονητής βλέπει (μόνο ανάγνωση) όσα του έχει μοιραστεί ο αθλητής:\n--     αγώνες, γυμναστήριο, μετρήσεις, εξοπλισμό, ανάλογα με τις επιλογές.\n--   * Τα ΕΞΟΔΑ δεν τα βλέπει ποτέ κανείς άλλος.\n--   * Οι δραστηριότητες Strava μένουν μόνο στον αθλητή (όροι Strava API).\n--   * Τα Strava tokens δεν είναι προσβάσιμα από τον browser καθόλου.\n-- =====================================================================\n\ncreate extension if not exists pgcrypto;\n\n-- ---------------------------------------------------------------- προφίλ\ncreate table if not exists public.profiles (\n  id          uuid primary key references auth.users(id) on delete cascade,\n  full_name   text,\n  sports      text[] default array['swim','bike','run'],\n  created_at  timestamptz default now()\n);\n\n-- αυτόματη δημιουργία προφίλ με την εγγραφή\ncreate or replace function public.handle_new_user() returns trigger\nlanguage plpgsql security definer set search_path = public as $$\nbegin\n  insert into public.profiles(id, full_name)\n  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))\n  on conflict (id) do nothing;\n  return new;\nend $$;\n\ndrop trigger if exists on_auth_user_created on auth.users;\ncreate trigger on_auth_user_created after insert on auth.users\n  for each row execute function public.handle_new_user();\n\n-- ------------------------------------------------- σύνδεση αθλητή-προπονητή\ncreate table if not exists public.coach_links (\n  id           uuid primary key default gen_random_uuid(),\n  athlete_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  coach_id     uuid references auth.users(id) on delete cascade,\n  invite_code  text unique not null default upper(substr(encode(gen_random_bytes(6),'hex'),1,8)),\n  label        text,                       -- π.χ. «Γιώργος, τρίαθλο»\n  status       text not null default 'pending' check (status in ('pending','active','revoked')),\n  share_races   boolean not null default true,\n  share_gym     boolean not null default true,\n  share_metrics boolean not null default true,\n  share_gear    boolean not null default false,\n  created_at   timestamptz default now(),\n  accepted_at  timestamptz,\n  check (coach_id is null or coach_id <> athlete_id)\n);\ncreate index if not exists coach_links_athlete on public.coach_links(athlete_id);\ncreate index if not exists coach_links_coach   on public.coach_links(coach_id);\n\n-- Έχει ο τρέχων χρήστης ενεργή πρόσβαση προπονητή στον αθλητή για αυτό το εύρος;\ncreate or replace function public.coach_can_see(p_athlete uuid, p_scope text)\nreturns boolean language sql stable security definer set search_path = public as $$\n  select exists (\n    select 1 from public.coach_links l\n    where l.athlete_id = p_athlete\n      and l.coach_id   = auth.uid()\n      and l.status     = 'active'\n      and case p_scope\n            when 'races'   then l.share_races\n            when 'gym'     then l.share_gym\n            when 'metrics' then l.share_metrics\n            when 'gear'    then l.share_gear\n            else false\n          end\n  );\n$$;\n\n-- Ο προπονητής αποδέχεται πρόσκληση με κωδικό\ncreate or replace function public.accept_invite(p_code text)\nreturns uuid language plpgsql security definer set search_path = public as $$\ndeclare v_id uuid;\nbegin\n  if auth.uid() is null then raise exception 'Απαιτείται σύνδεση'; end if;\n  update public.coach_links\n     set coach_id = auth.uid(), status = 'active', accepted_at = now()\n   where invite_code = upper(trim(p_code))\n     and status = 'pending'\n     and athlete_id <> auth.uid()\n  returning id into v_id;\n  if v_id is null then raise exception 'Ο κωδικός δεν βρέθηκε ή έχει ήδη χρησιμοποιηθεί'; end if;\n  return v_id;\nend $$;\n\n-- Ο προπονητής βλέπει το όνομα των αθλητών του (και ο αθλητής των προπονητών του)\ncreate or replace function public.linked_profiles()\nreturns table(link_id uuid, other_id uuid, full_name text, i_am text, status text,\n              share_races boolean, share_gym boolean, share_metrics boolean, share_gear boolean)\nlanguage sql stable security definer set search_path = public as $$\n  select l.id, l.athlete_id, p.full_name, 'coach', l.status,\n         l.share_races, l.share_gym, l.share_metrics, l.share_gear\n    from public.coach_links l join public.profiles p on p.id = l.athlete_id\n   where l.coach_id = auth.uid() and l.status = 'active'\n  union all\n  select l.id, l.coach_id, p.full_name, 'athlete', l.status,\n         l.share_races, l.share_gym, l.share_metrics, l.share_gear\n    from public.coach_links l left join public.profiles p on p.id = l.coach_id\n   where l.athlete_id = auth.uid();\n$$;\n\n-- ----------------------------------------------------------- Strava\n-- tokens: ΚΑΜΙΑ πρόσβαση από browser (RLS χωρίς policies). Μόνο το Edge Function.\ncreate table if not exists public.strava_tokens (\n  user_id        uuid primary key references auth.users(id) on delete cascade,\n  strava_athlete bigint not null,\n  access_token   text not null,\n  refresh_token  text not null,\n  expires_at     bigint not null,\n  last_sync      timestamptz\n);\n\ncreate table if not exists public.activities (\n  id              bigint primary key,          -- Strava activity id\n  user_id         uuid not null references auth.users(id) on delete cascade,\n  name            text,\n  sport_type      text,                         -- Ride, MountainBikeRide, Run, Swim, WeightTraining...\n  start_date      timestamptz not null,\n  distance_m      numeric default 0,\n  moving_time_s   integer default 0,\n  elapsed_time_s  integer default 0,\n  elevation_m     numeric default 0,\n  avg_hr          numeric,\n  max_hr          numeric,\n  avg_watts       numeric,\n  weighted_watts  numeric,\n  avg_speed       numeric,\n  kilojoules      numeric,\n  suffer_score    numeric,\n  strava_gear_id  text,\n  trainer         boolean default false\n);\ncreate index if not exists activities_user_date on public.activities(user_id, start_date desc);\n\n-- ----------------------------------------------------------- μετρήσεις\ncreate table if not exists public.metrics (\n  id        uuid primary key default gen_random_uuid(),\n  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  date      date not null default current_date,\n  kind      text not null,     -- weight, bodyfat, ftp, css, run_threshold, rhr, hrmax, waist, ...\n  value     numeric not null,\n  note      text\n);\ncreate index if not exists metrics_user on public.metrics(user_id, kind, date desc);\n\n-- ----------------------------------------------------------- εξοπλισμός\ncreate table if not exists public.gear (\n  id              uuid primary key default gen_random_uuid(),\n  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  category        text not null check (category in ('swim','bike','run','electronics','apparel','other')),\n  name            text not null,\n  brand           text,\n  model           text,\n  purchase_date   date,\n  start_km        numeric default 0,       -- χιλιόμετρα πριν την καταγραφή\n  alert_km        numeric,                 -- π.χ. 700 για παπούτσια\n  strava_gear_id  text,                    -- b123 / g456 από Strava\n  retired         boolean default false,\n  notes           text,\n  unique (user_id, strava_gear_id)\n);\n\ncreate table if not exists public.gear_components (\n  id              uuid primary key default gen_random_uuid(),\n  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  gear_id         uuid not null references public.gear(id) on delete cascade,\n  name            text not null,           -- αλυσίδα, ελαστικό πίσω, τακάκια, service πιρουνιού\n  installed_date  date default current_date,\n  installed_at_km numeric default 0,       -- km του εξοπλισμού τη στιγμή της τοποθέτησης\n  alert_km        numeric,                 -- αλλαγή κάθε Χ km\n  alert_days      integer,                 -- ή κάθε Χ ημέρες\n  done            boolean default false,   -- αντικαταστάθηκε\n  notes           text\n);\n\n-- ----------------------------------------------------------- αγώνες\ncreate table if not exists public.races (\n  id            uuid primary key default gen_random_uuid(),\n  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  name          text not null,\n  date          date not null,\n  location      text,\n  sport         text not null default 'triathlon',  -- triathlon, duathlon, mtb, road, gravel, run, trail, swim, other\n  distance_type text,                                -- sprint, olympic, 70.3, ironman, stage, 10k, half, marathon...\n  priority      text default 'B' check (priority in ('A','B','C')),\n  status        text not null default 'idea' check (status in ('idea','registered','done','dnf','dns')),\n  goal          text,\n  total_s       integer,\n  swim_s        integer,\n  t1_s          integer,\n  bike_s        integer,\n  t2_s          integer,\n  run_s         integer,\n  rank_overall  integer,\n  rank_category integer,\n  participants  integer,\n  activity_id   bigint,     -- σύνδεση με δραστηριότητα Strava (ορατή μόνο στον αθλητή)\n  debrief_good  text,\n  debrief_bad   text,\n  debrief_next  text\n);\ncreate index if not exists races_user_date on public.races(user_id, date);\n\n-- ----------------------------------------------------------- γυμναστήριο\ncreate table if not exists public.gym_exercises (\n  id            uuid primary key default gen_random_uuid(),\n  user_id       uuid references auth.users(id) on delete cascade,  -- null = κοινή βιβλιοθήκη\n  name          text not null,\n  muscle_group  text not null,     -- legs, glutes, posterior, chest, back, shoulders, arms, core, full\n  equipment     text,              -- barbell, dumbbell, machine, cable, bodyweight, band, kettlebell\n  kind          text default 'strength',  -- strength, power, plyo, core, mobility\n  for_sport     text,              -- swim, bike, run, all\n  video_url     text,\n  notes         text\n);\n\ncreate table if not exists public.gym_sessions (\n  id           uuid primary key default gen_random_uuid(),\n  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  date         date not null default current_date,\n  title        text,\n  phase        text,               -- base, strength, power, maintenance\n  duration_min integer,\n  rpe          numeric check (rpe between 1 and 10),\n  notes        text\n);\ncreate index if not exists gym_sessions_user on public.gym_sessions(user_id, date desc);\n\ncreate table if not exists public.gym_sets (\n  id           uuid primary key default gen_random_uuid(),\n  session_id   uuid not null references public.gym_sessions(id) on delete cascade,\n  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  exercise_id  uuid not null references public.gym_exercises(id),\n  set_no       integer not null default 1,\n  reps         integer,\n  weight_kg    numeric,\n  duration_s   integer,            -- για plank κτλ\n  rpe          numeric,\n  side         text,               -- L / R / null\n  notes        text\n);\ncreate index if not exists gym_sets_session on public.gym_sets(session_id);\ncreate index if not exists gym_sets_ex on public.gym_sets(user_id, exercise_id);\n\n-- ----------------------------------------------------------- έξοδα (ΙΔΙΩΤΙΚΑ)\ncreate table if not exists public.expenses (\n  id          uuid primary key default gen_random_uuid(),\n  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  date        date not null default current_date,\n  category    text not null,   -- equipment, maintenance, entries, travel, lodging, nutrition, subscriptions, other\n  subcategory text,            -- fuel, tolls, ferry, flight, ...\n  amount      numeric(10,2) not null check (amount >= 0),\n  description text,\n  vendor      text,\n  race_id     uuid references public.races(id) on delete set null,\n  gear_id     uuid references public.gear(id) on delete set null\n);\ncreate index if not exists expenses_user_date on public.expenses(user_id, date desc);\n\n-- =====================================================================\n--  ROW LEVEL SECURITY\n-- =====================================================================\nalter table public.profiles        enable row level security;\nalter table public.coach_links     enable row level security;\nalter table public.strava_tokens   enable row level security;\nalter table public.activities      enable row level security;\nalter table public.metrics         enable row level security;\nalter table public.gear            enable row level security;\nalter table public.gear_components enable row level security;\nalter table public.races           enable row level security;\nalter table public.gym_exercises   enable row level security;\nalter table public.gym_sessions    enable row level security;\nalter table public.gym_sets        enable row level security;\nalter table public.expenses        enable row level security;\n\n-- καθαρισμός παλιών policies (για επανεκτέλεση)\ndo $$ declare r record; begin\n  for r in select policyname, tablename from pg_policies where schemaname='public' loop\n    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);\n  end loop;\nend $$;\n\n-- profiles: ο καθένας το δικό του\ncreate policy own_profile on public.profiles for all\n  using (id = auth.uid()) with check (id = auth.uid());\n\n-- coach_links: τα διαχειρίζεται ο αθλητής, ο προπονητής τα βλέπει και μπορεί να αποχωρήσει\ncreate policy links_athlete on public.coach_links for all\n  using (athlete_id = auth.uid()) with check (athlete_id = auth.uid());\ncreate policy links_coach_read on public.coach_links for select\n  using (coach_id = auth.uid());\ncreate policy links_coach_leave on public.coach_links for update\n  using (coach_id = auth.uid()) with check (coach_id = auth.uid() and status = 'revoked');\n\n-- strava_tokens: καμία policy => καμία πρόσβαση από browser\n\n-- activities: μόνο ο αθλητής ΔΙΑΒΑΖΕΙ (γράφει μόνο το Edge Function με service role)\ncreate policy act_owner_read on public.activities for select using (user_id = auth.uid());\ncreate policy act_owner_delete on public.activities for delete using (user_id = auth.uid());\n\n-- Πίνακες «ιδιοκτήτης γράφει, προπονητής διαβάζει αν μοιράζεται»\ncreate policy metrics_owner on public.metrics for all\n  using (user_id = auth.uid()) with check (user_id = auth.uid());\ncreate policy metrics_coach on public.metrics for select\n  using (public.coach_can_see(user_id, 'metrics'));\n\ncreate policy gear_owner on public.gear for all\n  using (user_id = auth.uid()) with check (user_id = auth.uid());\ncreate policy gear_coach on public.gear for select\n  using (public.coach_can_see(user_id, 'gear'));\n\ncreate policy comp_owner on public.gear_components for all\n  using (user_id = auth.uid()) with check (user_id = auth.uid());\ncreate policy comp_coach on public.gear_components for select\n  using (public.coach_can_see(user_id, 'gear'));\n\ncreate policy races_owner on public.races for all\n  using (user_id = auth.uid()) with check (user_id = auth.uid());\ncreate policy races_coach on public.races for select\n  using (public.coach_can_see(user_id, 'races'));\n\ncreate policy gs_owner on public.gym_sessions for all\n  using (user_id = auth.uid()) with check (user_id = auth.uid());\ncreate policy gs_coach on public.gym_sessions for select\n  using (public.coach_can_see(user_id, 'gym'));\n\ncreate policy gset_owner on public.gym_sets for all\n  using (user_id = auth.uid()) with check (user_id = auth.uid());\ncreate policy gset_coach on public.gym_sets for select\n  using (public.coach_can_see(user_id, 'gym'));\n\n-- ασκήσεις: κοινή βιβλιοθήκη για όλους, προσωπικές για τον ιδιοκτήτη (και τον προπονητή του)\ncreate policy ex_read on public.gym_exercises for select\n  using (user_id is null or user_id = auth.uid() or public.coach_can_see(user_id, 'gym'));\ncreate policy ex_write on public.gym_exercises for insert with check (user_id = auth.uid());\ncreate policy ex_update on public.gym_exercises for update\n  using (user_id = auth.uid()) with check (user_id = auth.uid());\ncreate policy ex_delete on public.gym_exercises for delete using (user_id = auth.uid());\n\n-- ΕΞΟΔΑ: ΜΟΝΟ ο ιδιοκτήτης. Δεν υπάρχει policy για προπονητή.\ncreate policy exp_owner on public.expenses for all\n  using (user_id = auth.uid()) with check (user_id = auth.uid());\n\n-- =====================================================================\n--  ΚΟΙΝΗ ΒΙΒΛΙΟΘΗΚΗ ΑΣΚΗΣΕΩΝ (αρχική)\n-- =====================================================================\ninsert into public.gym_exercises (user_id, name, muscle_group, equipment, kind, for_sport)\nselect null, v.* from (values\n  ('Back squat','legs','barbell','strength','all'),\n  ('Front squat','legs','barbell','strength','bike'),\n  ('Goblet squat','legs','kettlebell','strength','all'),\n  ('Bulgarian split squat','legs','dumbbell','strength','run'),\n  ('Lunges (walking)','legs','dumbbell','strength','run'),\n  ('Step-up','legs','dumbbell','strength','run'),\n  ('Leg press','legs','machine','strength','bike'),\n  ('Deadlift','posterior','barbell','strength','all'),\n  ('Romanian deadlift','posterior','barbell','strength','run'),\n  ('Single-leg RDL','posterior','dumbbell','strength','run'),\n  ('Hip thrust','glutes','barbell','strength','all'),\n  ('Glute bridge (single leg)','glutes','bodyweight','strength','run'),\n  ('Nordic hamstring curl','posterior','bodyweight','strength','run'),\n  ('Calf raise','legs','machine','strength','run'),\n  ('Box jump','legs','bodyweight','plyo','run'),\n  ('Pull-up','back','bodyweight','strength','swim'),\n  ('Lat pulldown','back','cable','strength','swim'),\n  ('Seated cable row','back','cable','strength','swim'),\n  ('Bent-over row','back','barbell','strength','swim'),\n  ('Straight-arm pulldown','back','cable','strength','swim'),\n  ('Face pull','shoulders','cable','strength','swim'),\n  ('Band external rotation','shoulders','band','strength','swim'),\n  ('Y-T-W raises','shoulders','dumbbell','strength','swim'),\n  ('Overhead press','shoulders','barbell','strength','all'),\n  ('Push-up','chest','bodyweight','strength','all'),\n  ('Bench press','chest','barbell','strength','all'),\n  ('Plank','core','bodyweight','core','all'),\n  ('Side plank','core','bodyweight','core','all'),\n  ('Dead bug','core','bodyweight','core','all'),\n  ('Pallof press','core','cable','core','all'),\n  ('Hanging knee raise','core','bodyweight','core','all'),\n  ('Russian twist','core','dumbbell','core','all'),\n  ('Kettlebell swing','posterior','kettlebell','power','all'),\n  ('Hip mobility flow','full','bodyweight','mobility','all'),\n  ('Thoracic rotation','full','bodyweight','mobility','swim')\n) as v(name, muscle_group, equipment, kind, for_sport)\nwhere not exists (select 1 from public.gym_exercises where user_id is null);\n\n-- δικαιώματα πινάκων για συνδεδεμένους χρήστες (τα νέα Supabase projects δεν τα δίνουν πάντα αυτόματα).\n-- Το ΠΟΙΕΣ γραμμές βλέπει ο καθένας το αποφασίζει το RLS παραπάνω.\ngrant usage on schema public to authenticated;\ngrant select, insert, update, delete on all tables in schema public to authenticated;\nrevoke all on table public.strava_tokens from anon, authenticated;\ndo $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then execute 'grant all on all tables in schema public to service_role'; end if; end $$;\nrevoke all on all tables in schema public from anon;\n\n-- δικαιώματα συναρτήσεων\nrevoke all on function public.coach_can_see(uuid,text) from public;\ngrant execute on function public.coach_can_see(uuid,text) to authenticated;\ngrant execute on function public.accept_invite(text) to authenticated;\ngrant execute on function public.linked_profiles() to authenticated;\n\n\n-- =====================================================================\n--  Pitbox · Λειτουργία προπονητή\n--  Τρέξτε το ΜΕΤΑ το schema.sql (SQL Editor → New query → Run).\n--  Μπορεί να ξανατρέξει χωρίς πρόβλημα.\n--\n--  * Ο προπονητής φτιάχνει αθλητές χωρίς να χρειάζονται λογαριασμό.\n--  * Τεστ, αγώνες, υγεία και ημερολόγιο ανήκουν στον προπονητή.\n--  * Αν ο αθλητής ενεργοποιήσει λογαριασμό με τον κωδικό του, βλέπει (μόνο ανάγνωση)\n--    τα δικά του τεστ, ζώνες, αγώνες, υγεία και τις ΚΟΙΝΕΣ σημειώσεις.\n--  * Κανένας άλλος προπονητής ή αθλητής δεν βλέπει τίποτα.\n-- =====================================================================\n\nalter table public.profiles add column if not exists is_coach boolean not null default false;\n\n-- ------------------------------------------------------------ αθλητές\ncreate table if not exists public.athletes (\n  id              uuid primary key default gen_random_uuid(),\n  coach_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  user_id         uuid references auth.users(id) on delete set null,   -- λογαριασμός Pitbox (αν υπάρχει)\n  first_name      text not null,\n  last_name       text,\n  birth_date      date,\n  sex             text check (sex in ('M','F','X')),\n  email           text,\n  phone           text,\n  club            text,\n  license_no      text,\n  level           text,            -- beginner, intermediate, advanced, elite\n  groups          text[] not null default '{}',\n  goals           text,\n  a_races         text,\n  hours_week      numeric,\n  days_available  text,\n  pool_access     text,\n  equipment       jsonb not null default '{}',\n  weight_kg       numeric,\n  height_cm       numeric,\n  notes           text,\n  consent_health  boolean not null default false,\n  consent_at      date,\n  claim_code      text unique not null default upper(substr(encode(gen_random_bytes(6),'hex'),1,8)),\n  archived        boolean not null default false,\n  created_at      timestamptz default now(),\n  unique (coach_id, user_id)\n);\ncreate index if not exists athletes_coach on public.athletes(coach_id);\ncreate index if not exists athletes_user on public.athletes(user_id);\n\n-- ------------------------------------------------------------ τεστ\ncreate table if not exists public.tests (\n  id          uuid primary key default gen_random_uuid(),\n  athlete_id  uuid not null references public.athletes(id) on delete cascade,\n  coach_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  date        date not null default current_date,\n  sport       text not null,        -- swim, bike, run, lab, body, other\n  protocol    text not null,        -- css, swim1000, ftp20, ramp, ftp2x8, bike_lthr, run30, run5k, run3k, lactate, body, custom\n  label       text,\n  inputs      jsonb not null default '{}',\n  results     jsonb not null default '{}',\n  conditions  text,\n  notes       text,\n  created_at  timestamptz default now()\n);\ncreate index if not exists tests_athlete on public.tests(athlete_id, date desc);\n\n-- ------------------------------------------------------------ αγώνες\ncreate table if not exists public.athlete_races (\n  id            uuid primary key default gen_random_uuid(),\n  athlete_id    uuid not null references public.athletes(id) on delete cascade,\n  coach_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  name          text not null,\n  date          date not null,\n  location      text,\n  sport         text not null default 'triathlon',\n  distance_type text,\n  priority      text default 'B' check (priority in ('A','B','C')),\n  status        text not null default 'planned' check (status in ('planned','done','dnf','dns','dsq')),\n  goal          text,\n  total_s integer, swim_s integer, t1_s integer, bike_s integer, t2_s integer, run_s integer,\n  rank_overall  integer,\n  rank_gender   integer,\n  rank_ag       integer,\n  participants  integer,\n  age_group     text,\n  conditions    text,           -- θερμοκρασία, wetsuit, άνεμος, διαδρομή\n  debrief       text,\n  created_at    timestamptz default now()\n);\ncreate index if not exists athlete_races_athlete on public.athlete_races(athlete_id, date);\ncreate index if not exists athlete_races_coach on public.athlete_races(coach_id, date);\n\n-- ------------------------------------------------------------ υγεία\ncreate table if not exists public.injuries (\n  id          uuid primary key default gen_random_uuid(),\n  athlete_id  uuid not null references public.athletes(id) on delete cascade,\n  coach_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  start_date  date not null default current_date,\n  end_date    date,\n  area        text not null,     -- γόνατο, αχίλλειος, ώμος...\n  side        text,              -- L, R, both\n  kind        text,              -- τραυματισμός, ενόχληση, ασθένεια\n  severity    integer check (severity between 1 and 5),\n  status      text not null default 'active' check (status in ('active','rehab','resolved')),\n  affects     text[] not null default '{}',   -- swim, bike, run\n  notes       text\n);\ncreate index if not exists injuries_athlete on public.injuries(athlete_id, start_date desc);\n\n-- ------------------------------------------------------------ ημερολόγιο επιδόσεων\ncreate table if not exists public.diary_entries (\n  id           uuid primary key default gen_random_uuid(),\n  athlete_id   uuid not null references public.athletes(id) on delete cascade,\n  coach_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  date         date not null default current_date,\n  kind         text not null default 'session' check (kind in ('session','note','wellness','comm')),\n  sport        text,\n  title        text,\n  duration_min integer,\n  distance_km  numeric,\n  avg_hr       integer,\n  avg_power    integer,\n  pace         text,\n  rpe          numeric,\n  sleep        integer check (sleep between 1 and 5),\n  fatigue      integer check (fatigue between 1 and 5),\n  soreness     integer check (soreness between 1 and 5),\n  mood         integer check (mood between 1 and 5),\n  body         text,\n  private      boolean not null default true,     -- true = μόνο ο προπονητής\n  created_at   timestamptz default now()\n);\ncreate index if not exists diary_athlete on public.diary_entries(athlete_id, date desc);\n\n-- ------------------------------------------------------------ δικά μου πρωτόκολλα τεστ\ncreate table if not exists public.test_protocols (\n  id           uuid primary key default gen_random_uuid(),\n  coach_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,\n  name         text not null,\n  sport        text not null default 'other',   -- swim, bike, run, lab, body, other\n  description  text,\n  measures     jsonb not null default '[]',      -- [{key,label,type:'time'|'number',unit,lower}]\n  archived     boolean not null default false,\n  created_at   timestamptz default now()\n);\ncreate index if not exists test_protocols_coach on public.test_protocols(coach_id);\n\n-- ------------------------------------------------------------ βοηθητικές\ncreate or replace function public.owns_athlete(p_athlete uuid)\nreturns boolean language sql stable security definer set search_path = public as $$\n  select exists (select 1 from public.athletes a where a.id = p_athlete and a.coach_id = auth.uid());\n$$;\ncreate or replace function public.is_athlete_self(p_athlete uuid)\nreturns boolean language sql stable security definer set search_path = public as $$\n  select exists (select 1 from public.athletes a where a.id = p_athlete and a.user_id = auth.uid());\n$$;\n\n-- Ο αθλητής ενεργοποιεί τον λογαριασμό του με τον κωδικό από τον προπονητή\ncreate or replace function public.claim_athlete(p_code text, p_consent boolean default false)\nreturns uuid language plpgsql security definer set search_path = public as $$\ndeclare v_id uuid; v_coach uuid;\nbegin\n  if auth.uid() is null then raise exception 'Απαιτείται σύνδεση'; end if;\n  update public.athletes\n     set user_id = auth.uid(),\n         consent_health = consent_health or coalesce(p_consent,false),\n         consent_at = case when p_consent then current_date else consent_at end\n   where claim_code = upper(trim(p_code))\n     and user_id is null\n     and coach_id <> auth.uid()\n  returning id, coach_id into v_id, v_coach;\n  if v_id is null then raise exception 'Ο κωδικός δεν βρέθηκε ή έχει ήδη χρησιμοποιηθεί'; end if;\n  -- αυτόματη σύνδεση προπονητή με τα δεδομένα Pitbox του αθλητή (αγώνες, γυμναστήριο, μετρήσεις)\n  if not exists (select 1 from public.coach_links where athlete_id = auth.uid() and coach_id = v_coach and status = 'active') then\n    insert into public.coach_links(athlete_id, coach_id, status, accepted_at, label, share_gear)\n    values (auth.uid(), v_coach, 'active', now(), 'μέσω κωδικού αθλητή', false);\n  end if;\n  return v_id;\nend $$;\n\n-- Όταν προπονητής αποδέχεται πρόσκληση αθλητή Pitbox, φτιάχνεται και η καρτέλα αθλητή\ncreate or replace function public.accept_invite(p_code text)\nreturns uuid language plpgsql security definer set search_path = public as $$\ndeclare v_id uuid; v_ath uuid; v_name text;\nbegin\n  if auth.uid() is null then raise exception 'Απαιτείται σύνδεση'; end if;\n  update public.coach_links\n     set coach_id = auth.uid(), status = 'active', accepted_at = now()\n   where invite_code = upper(trim(p_code))\n     and status = 'pending'\n     and athlete_id <> auth.uid()\n  returning id, athlete_id into v_id, v_ath;\n  if v_id is null then raise exception 'Ο κωδικός δεν βρέθηκε ή έχει ήδη χρησιμοποιηθεί'; end if;\n  select full_name into v_name from public.profiles where id = v_ath;\n  insert into public.athletes(coach_id, user_id, first_name, consent_health, consent_at)\n  values (auth.uid(), v_ath, coalesce(nullif(v_name,''), 'Αθλητής'), true, current_date)\n  on conflict (coach_id, user_id) do nothing;\n  update public.profiles set is_coach = true where id = auth.uid();\n  return v_id;\nend $$;\n\n-- backfill: καρτέλες για ήδη ενεργές συνδέσεις\ninsert into public.athletes(coach_id, user_id, first_name, consent_health, consent_at)\nselect l.coach_id, l.athlete_id, coalesce(nullif(p.full_name,''),'Αθλητής'), true, current_date\n  from public.coach_links l left join public.profiles p on p.id = l.athlete_id\n where l.status = 'active' and l.coach_id is not null\non conflict (coach_id, user_id) do nothing;\nupdate public.profiles set is_coach = true\n where id in (select coach_id from public.athletes);\n\n-- =====================================================================\n--  ROW LEVEL SECURITY\n-- =====================================================================\nalter table public.athletes      enable row level security;\nalter table public.tests         enable row level security;\nalter table public.athlete_races enable row level security;\nalter table public.injuries      enable row level security;\nalter table public.diary_entries enable row level security;\nalter table public.test_protocols enable row level security;\n\ndo $$ declare r record; begin\n  for r in select policyname, tablename from pg_policies where schemaname='public'\n           and tablename in ('athletes','tests','athlete_races','injuries','diary_entries','test_protocols') loop\n    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);\n  end loop;\nend $$;\n\ncreate policy ath_coach on public.athletes for all\n  using (coach_id = auth.uid()) with check (coach_id = auth.uid());\ncreate policy ath_self on public.athletes for select\n  using (user_id = auth.uid());\n\n-- ο προπονητής γράφει μόνο σε δικούς του αθλητές· ο αθλητής διαβάζει τα δικά του\ncreate policy tests_coach on public.tests for all\n  using (coach_id = auth.uid()) with check (coach_id = auth.uid() and public.owns_athlete(athlete_id));\ncreate policy tests_self on public.tests for select using (public.is_athlete_self(athlete_id));\n\ncreate policy ar_coach on public.athlete_races for all\n  using (coach_id = auth.uid()) with check (coach_id = auth.uid() and public.owns_athlete(athlete_id));\ncreate policy ar_self on public.athlete_races for select using (public.is_athlete_self(athlete_id));\n\ncreate policy inj_coach on public.injuries for all\n  using (coach_id = auth.uid()) with check (coach_id = auth.uid() and public.owns_athlete(athlete_id));\ncreate policy inj_self on public.injuries for select using (public.is_athlete_self(athlete_id));\n\ncreate policy diary_coach on public.diary_entries for all\n  using (coach_id = auth.uid()) with check (coach_id = auth.uid() and public.owns_athlete(athlete_id));\ncreate policy diary_self on public.diary_entries for select\n  using (private = false and public.is_athlete_self(athlete_id));\n\n-- πρωτόκολλα: ο προπονητής τα διαχειρίζεται, οι αθλητές του τα διαβάζουν (για να βλέπουν τα τεστ τους)\ncreate policy tp_coach on public.test_protocols for all\n  using (coach_id = auth.uid()) with check (coach_id = auth.uid());\ncreate policy tp_athlete on public.test_protocols for select\n  using (exists (select 1 from public.athletes a where a.coach_id = test_protocols.coach_id and a.user_id = auth.uid()));\n\n-- δικαιώματα\ngrant select, insert, update, delete on public.test_protocols to authenticated;\nrevoke all on public.test_protocols from anon;\ngrant select, insert, update, delete on public.athletes, public.tests, public.athlete_races, public.injuries, public.diary_entries to authenticated;\nrevoke all on public.athletes, public.tests, public.athlete_races, public.injuries, public.diary_entries from anon;\ndo $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then\n  execute 'grant all on public.test_protocols, public.athletes, public.tests, public.athlete_races, public.injuries, public.diary_entries to service_role'; end if; end $$;\nrevoke all on function public.owns_athlete(uuid) from public;\nrevoke all on function public.is_athlete_self(uuid) from public;\ngrant execute on function public.owns_athlete(uuid) to authenticated;\ngrant execute on function public.is_athlete_self(uuid) to authenticated;\ngrant execute on function public.claim_athlete(text, boolean) to authenticated;\ngrant execute on function public.accept_invite(text) to authenticated;\n", "fn": "// Supabase Edge Function: strava\n// Κρατά το Strava client secret στον server. Ο browser στέλνει μόνο το JWT του χρήστη.\n//\n// Ενέργειες (POST JSON { action, ... }):\n//   exchange   { code }       ανταλλαγή κωδικού OAuth με tokens\n//   sync       { full? }      φέρνει δραστηριότητες + ποδήλατα/παπούτσια\n//   status     {}             αν είναι συνδεδεμένος και πότε έγινε ο τελευταίος συγχρονισμός\n//   disconnect {}             ανάκληση πρόσβασης + διαγραφή δεδομένων Strava (υποχρέωση όρων Strava)\n//\n// Secrets (supabase secrets set ...): STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET\n// Προαιρετικά SB_SECRET_KEY = το «Secret key» (sb_secret_...) από Project Settings → API Keys.\n// Το SUPABASE_URL υπάρχει αυτόματα. Το function ελέγχει μόνο του τον χρήστη, άρα το «Verify JWT» μπορεί να είναι κλειστό.\n\nimport { createClient } from \"npm:@supabase/supabase-js@2\";\n\nconst CORS = {\n  \"Access-Control-Allow-Origin\": \"*\",\n  \"Access-Control-Allow-Headers\": \"authorization, x-client-info, apikey, content-type\",\n  \"Access-Control-Allow-Methods\": \"POST, OPTIONS\",\n};\n\nconst json = (body: unknown, status = 200) =>\n  new Response(JSON.stringify(body), { status, headers: { ...CORS, \"Content-Type\": \"application/json\" } });\n\nconst STRAVA = \"https://www.strava.com\";\n\nDeno.serve(async (req) => {\n  if (req.method === \"OPTIONS\") return new Response(\"ok\", { headers: CORS });\n  try {\n    const url = Deno.env.get(\"SUPABASE_URL\")!;\n    // Νέα κλειδιά Supabase (sb_secret_...) αν έχουν οριστεί, αλλιώς το παλιό service_role\n    const secret = Deno.env.get(\"SB_SECRET_KEY\") || Deno.env.get(\"SUPABASE_SERVICE_ROLE_KEY\");\n    if (!secret) return json({ error: \"Λείπει το secret SB_SECRET_KEY στο Edge Function\" }, 500);\n    const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });\n    const token = (req.headers.get(\"Authorization\") ?? \"\").replace(/^Bearer\\s+/i, \"\");\n    if (!token || token.startsWith(\"sb_\")) return json({ error: \"Μη εξουσιοδοτημένος χρήστης: δεν στάλθηκε token σύνδεσης\" }, 401);\n    const { data: { user }, error: uErr } = await admin.auth.getUser(token);\n    if (uErr || !user) return json({ error: \"Μη εξουσιοδοτημένος χρήστης: \" + (uErr?.message ?? \"άγνωστο\") }, 401);\n\n    const body = await req.json().catch(() => ({}));\n    const action = body.action as string;\n\n    if (action === \"exchange\") {\n      const r = await fetch(`${STRAVA}/oauth/token`, {\n        method: \"POST\",\n        headers: { \"Content-Type\": \"application/json\" },\n        body: JSON.stringify({\n          client_id: Deno.env.get(\"STRAVA_CLIENT_ID\"),\n          client_secret: Deno.env.get(\"STRAVA_CLIENT_SECRET\"),\n          code: body.code,\n          grant_type: \"authorization_code\",\n        }),\n      });\n      const t = await r.json();\n      if (!r.ok) return json({ error: \"Strava: \" + (t.message ?? r.status) }, 400);\n      const { error } = await admin.from(\"strava_tokens\").upsert({\n        user_id: user.id,\n        strava_athlete: t.athlete?.id,\n        access_token: t.access_token,\n        refresh_token: t.refresh_token,\n        expires_at: t.expires_at,\n      });\n      if (error) return json({ error: error.message }, 500);\n      return json({ ok: true, athlete: t.athlete?.firstname });\n    }\n\n    const { data: tok } = await admin.from(\"strava_tokens\").select(\"*\").eq(\"user_id\", user.id).maybeSingle();\n\n    if (action === \"status\") {\n      return json({ connected: !!tok, last_sync: tok?.last_sync ?? null });\n    }\n    if (!tok) return json({ error: \"Δεν έχει συνδεθεί λογαριασμός Strava\" }, 400);\n\n    // ανανέωση token αν λήγει σε λιγότερο από 5 λεπτά\n    let access = tok.access_token as string;\n    if (Number(tok.expires_at) < Date.now() / 1000 + 300) {\n      const r = await fetch(`${STRAVA}/oauth/token`, {\n        method: \"POST\",\n        headers: { \"Content-Type\": \"application/json\" },\n        body: JSON.stringify({\n          client_id: Deno.env.get(\"STRAVA_CLIENT_ID\"),\n          client_secret: Deno.env.get(\"STRAVA_CLIENT_SECRET\"),\n          grant_type: \"refresh_token\",\n          refresh_token: tok.refresh_token,\n        }),\n      });\n      const t = await r.json();\n      if (!r.ok) return json({ error: \"Strava refresh: \" + (t.message ?? r.status) }, 400);\n      access = t.access_token;\n      await admin.from(\"strava_tokens\").update({\n        access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at,\n      }).eq(\"user_id\", user.id);\n    }\n    const api = (path: string) =>\n      fetch(`${STRAVA}/api/v3${path}`, { headers: { Authorization: `Bearer ${access}` } });\n\n    if (action === \"disconnect\") {\n      await fetch(`${STRAVA}/oauth/deauthorize`, {\n        method: \"POST\", headers: { Authorization: `Bearer ${access}` },\n      });\n      await admin.from(\"activities\").delete().eq(\"user_id\", user.id);\n      await admin.from(\"gear\").update({ strava_gear_id: null }).eq(\"user_id\", user.id);\n      await admin.from(\"strava_tokens\").delete().eq(\"user_id\", user.id);\n      return json({ ok: true });\n    }\n\n    if (action === \"sync\") {\n      // 1) εξοπλισμός: ποδήλατα & παπούτσια (απαιτεί scope profile:read_all)\n      let gearAdded = 0;\n      const ar = await api(\"/athlete\");\n      if (ar.ok) {\n        const ath = await ar.json();\n        const items = [\n          ...(ath.bikes ?? []).map((b: any) => ({ ...b, cat: \"bike\" })),\n          ...(ath.shoes ?? []).map((s: any) => ({ ...s, cat: \"run\" })),\n        ];\n        for (const g of items) {\n          const { data: ex } = await admin.from(\"gear\").select(\"id\")\n            .eq(\"user_id\", user.id).eq(\"strava_gear_id\", g.id).maybeSingle();\n          if (!ex) {\n            await admin.from(\"gear\").insert({\n              user_id: user.id, category: g.cat, name: g.name || g.nickname || g.id,\n              strava_gear_id: g.id, retired: !!g.retired,\n            });\n            gearAdded++;\n          }\n        }\n      }\n\n      // 2) δραστηριότητες: από τον τελευταίο συγχρονισμό (ή όλο το ιστορικό με full)\n      let after = 0;\n      if (!body.full) {\n        const { data: last } = await admin.from(\"activities\").select(\"start_date\")\n          .eq(\"user_id\", user.id).order(\"start_date\", { ascending: false }).limit(1).maybeSingle();\n        if (last) after = Math.floor(new Date(last.start_date).getTime() / 1000) - 3 * 86400;\n      }\n      let page = 1, total = 0;\n      const maxPages = body.full ? 30 : 5; // προστασία ορίων API (200 ανά σελίδα)\n      while (page <= maxPages) {\n        const r = await api(`/athlete/activities?per_page=200&page=${page}&after=${after}`);\n        if (r.status === 429) return json({ error: \"Όριο Strava API. Δοκιμάστε σε 15 λεπτά.\", imported: total }, 429);\n        if (!r.ok) return json({ error: \"Strava: \" + r.status, imported: total }, 400);\n        const list = await r.json();\n        if (!Array.isArray(list) || list.length === 0) break;\n        const rows = list.map((a: any) => ({\n          id: a.id,\n          user_id: user.id,\n          name: a.name,\n          sport_type: a.sport_type ?? a.type,\n          start_date: a.start_date,\n          distance_m: a.distance ?? 0,\n          moving_time_s: a.moving_time ?? 0,\n          elapsed_time_s: a.elapsed_time ?? 0,\n          elevation_m: a.total_elevation_gain ?? 0,\n          avg_hr: a.average_heartrate ?? null,\n          max_hr: a.max_heartrate ?? null,\n          avg_watts: a.average_watts ?? null,\n          weighted_watts: a.weighted_average_watts ?? null,\n          avg_speed: a.average_speed ?? null,\n          kilojoules: a.kilojoules ?? null,\n          suffer_score: a.suffer_score ?? null,\n          strava_gear_id: a.gear_id ?? null,\n          trainer: !!a.trainer,\n        }));\n        const { error } = await admin.from(\"activities\").upsert(rows);\n        if (error) return json({ error: error.message, imported: total }, 500);\n        total += rows.length;\n        if (list.length < 200) break;\n        page++;\n      }\n      await admin.from(\"strava_tokens\").update({ last_sync: new Date().toISOString() }).eq(\"user_id\", user.id);\n      return json({ ok: true, imported: total, gearAdded });\n    }\n\n    return json({ error: \"Άγνωστη ενέργεια\" }, 400);\n  } catch (e) {\n    return json({ error: String(e) }, 500);\n  }\n});\n"};
