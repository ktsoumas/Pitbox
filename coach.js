/* Pitbox · Λειτουργία προπονητή τριάθλου
   Καρτέλες αθλητών (και χωρίς λογαριασμό), τεστ με πρωτόκολλα και αυτόματες ζώνες,
   αγώνες με splits, υγεία, ημερολόγιο επιδόσεων, εικόνα ομάδας, ανάλυση.
   Φορτώνεται πριν το app.js· χρησιμοποιεί τα helpers του app.js μόνο την ώρα της εκτέλεσης. */
"use strict";

window.PITBOX_VERSION = "2026.12.28a";
window.COACH_NAV = [
  { grp: null, items: [["team", "🏠", "Πίνακας ομάδας"]] },
  { grp: "Ομάδα", items: [["athletes", "👥", "Αθλητές"], ["tests", "🧪", "Τεστ"], ["teamraces", "🏁", "Αγώνες"], ["analysis", "📊", "Ανάλυση"]] },
  { grp: null, items: [["settings", "⚙️", "Ρυθμίσεις"]] },
];
window.COACH_VIEWS = { team: cTeam, athletes: cAthletes, ath: cAthlete, tests: cTests, teamraces: cTeamRaces, analysis: cAnalysis, mytests: aMyTests };

const TEST_DUE_DAYS = 56; // 8 εβδομάδες (πρακτική, όχι κανόνας)
const num = (v) => (v === null || v === undefined || v === "") ? null : (isFinite(Number(String(v).replace(",", "."))) ? Number(String(v).replace(",", ".")) : null);
const fullName = (a) => [a?.first_name, a?.last_name].filter(Boolean).join(" ");
const daysAgo = (d) => daysBetween(d, today());
const avatar = (a) => `<span class="avatar" style="${a.user_id ? "background:var(--acc)" : ""}">${esc(((a.first_name || "?")[0] + ((a.last_name || "")[0] || "")).toUpperCase())}</span>`;

// χρόνος με δέκατα για σύντομα τεστ (π.χ. 50 m σε 31,4″)
const hmsT = (v) => { if (v == null) return ""; if (v >= 600 || Number.isInteger(Math.round(v * 10) / 10) && Math.round(v * 10) % 10 === 0) return hms(v); const m = Math.floor(v / 60), x = (v - m * 60).toFixed(1).replace(".", ","); return `${m}:${x.padStart(4, "0")}`; };

// ------------------------------------------------------------ VDOT (Daniels & Gilbert)
const vo2At = (v) => -4.60 + 0.182258 * v + 0.000104 * v * v;            // v σε m/min
const pctMax = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t); // t σε λεπτά
const vdot = (dist, tMin) => Math.round((vo2At(dist / tMin) / pctMax(tMin)) * 10) / 10;
const vdotPace = (vd, frac) => { const c = -4.60 - vd * frac, a = 0.000104, b = 0.182258; const v = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a); return 60000 / v; }; // s/km

// ------------------------------------------------------------ πρωτόκολλα
const PROTOCOLS = {
  css: { sport: "swim", n: "CSS · 400 + 200 m", desc: "Μετά από ζέσταμα: 400 m όσο πιο γρήγορα, 5–10′ ήπια, 200 m όσο πιο γρήγορα. CSS = (t400 − t200) / 2 ανά 100 m.",
    fields: [["t400", "Χρόνος 400 m", "time"], ["t200", "Χρόνος 200 m", "time"]],
    calc: (i) => { const a = parseHms(i.t400), b = parseHms(i.t200); return a && b && a > b ? { css_s: (a - b) / 2 } : null; } },
  swim1000: { sport: "swim", n: "T-pace · 1000 m", desc: "1000 m σταθερά στο μέγιστο που αντέχεται. Ρυθμός κατωφλίου = χρόνος / 10.",
    fields: [["t1000", "Χρόνος 1000 m", "time"]], calc: (i) => { const t = parseHms(i.t1000); return t ? { css_s: t / 10 } : null; } },
  ftp20: { sport: "bike", n: "FTP · 20′", desc: "Ζέσταμα με 5′ έντονο, 10′ ήπια, 20′ στο μέγιστο σταθερά. FTP = 95% της μέσης ισχύος 20′.",
    fields: [["p20", "Μέση ισχύς 20′ (W)", "num"], ["hr", "Μέσοι παλμοί 20′ (προαιρετικό)", "num"]], calc: (i) => num(i.p20) ? { ftp: Math.round(num(i.p20) * 0.95) } : null },
  ramp: { sport: "bike", n: "Ramp test", desc: "Αύξηση ισχύος κάθε λεπτό μέχρι εξάντληση. FTP = 75% της καλύτερης ισχύος 1′.",
    fields: [["p1", "Καλύτερη ισχύς 1′ (W)", "num"]], calc: (i) => num(i.p1) ? { ftp: Math.round(num(i.p1) * 0.75) } : null },
  ftp2x8: { sport: "bike", n: "FTP · 2×8′", desc: "Δύο 8λεπτα στο μέγιστο με 10′ ήπια ανάμεσα. FTP = 90% του μέσου όρου.",
    fields: [["p8", "Μέση ισχύς των δύο 8′ (W)", "num"]], calc: (i) => num(i.p8) ? { ftp: Math.round(num(i.p8) * 0.9) } : null },
  bike_lthr: { sport: "bike", n: "LTHR ποδηλάτου · 30′", desc: "30′ μόνος σαν αγώνας. LTHR = μέσοι παλμοί των τελευταίων 20′ (Friel).",
    fields: [["hr", "Μέσοι παλμοί τελευταίων 20′", "num"], ["p30", "Μέση ισχύς 30′ (W, προαιρετικό)", "num"]],
    calc: (i) => num(i.hr) ? { lthr_bike: Math.round(num(i.hr)), ...(num(i.p30) ? { ftp: Math.round(num(i.p30) * 0.97) } : {}) } : null },
  run30: { sport: "run", n: "Κατώφλι τρεξίματος · 30′ TT", desc: "30′ μόνος σαν αγώνας (πίστα ή επίπεδο). Ρυθμός κατωφλίου = μέσος ρυθμός· LTHR = μέσοι παλμοί τελευταίων 20′ (Friel).",
    fields: [["dist", "Απόσταση σε 30′ (m)", "num"], ["hr", "Μέσοι παλμοί τελευταίων 20′", "num"]],
    calc: (i) => num(i.dist) ? { run_thr_s: 1800 / (num(i.dist) / 1000), vdot: vdot(num(i.dist), 30), ...(num(i.hr) ? { lthr_run: Math.round(num(i.hr)) } : {}) } : null },
  run5k: { sport: "run", n: "5K time trial", desc: "5 km στο μέγιστο. Υπολογίζεται VDOT (Daniels) και εκτίμηση ρυθμού κατωφλίου.",
    fields: [["t", "Χρόνος 5 km", "time"]], calc: (i) => { const t = parseHms(i.t); if (!t) return null; const v = vdot(5000, t / 60); return { vdot: v, run_thr_s: vdotPace(v, 0.88) }; } },
  run3k: { sport: "run", n: "3K time trial", desc: "3 km στο μέγιστο. Υπολογίζεται VDOT (Daniels) και εκτίμηση ρυθμού κατωφλίου.",
    fields: [["t", "Χρόνος 3 km", "time"]], calc: (i) => { const t = parseHms(i.t); if (!t) return null; const v = vdot(3000, t / 60); return { vdot: v, run_thr_s: vdotPace(v, 0.88) }; } },
  swim50: { sport: "swim", n: "Κολύμβηση · 50 m all-out", desc: "Μετά από καλό ζέσταμα, 50 m στο μέγιστο από βουτιά ή από τον τοίχο (σημείωσέ το στις συνθήκες). Μέτρο ταχύτητας.",
    fields: [["t", "Χρόνος 50 m", "time"]], calc: (i) => { const t = parseHms(i.t); return t ? { swim50_s: t } : null; } },
  swim100: { sport: "swim", n: "Κολύμβηση · 100 m all-out", desc: "100 m στο μέγιστο. Μαζί με το 50 m δείχνει πόσο κρατάει ο αθλητής την ταχύτητα.",
    fields: [["t", "Χρόνος 100 m", "time"]], calc: (i) => { const t = parseHms(i.t); return t ? { swim100_s: t } : null; } },
  bike5up: { sport: "bike", n: "Ανηφόρα · 5′ all-out", desc: "5′ στο μέγιστο στην ίδια ανηφόρα κάθε φορά. Καταγράφεις ισχύ ή/και υψομετρική. VAM = υψομετρική σε 5′ × 12 (m/ώρα), συγκρίσιμη και χωρίς μετρητή ισχύος.",
    fields: [["p", "Μέση ισχύς 5′ (W)", "num"], ["elev", "Υψομετρική σε 5′ (m)", "num"], ["hr", "Μέσοι παλμοί", "num"], ["seg", "Ανηφόρα / segment", "text"]],
    calc: (i) => { const p = num(i.p), e = num(i.elev); return p || e ? { ...(p ? { p5_up: Math.round(p) } : {}), ...(e ? { vam: Math.round(e * 12) } : {}) } : null; } },
  bike5w: { sport: "bike", n: "Ισχύς 5′ (MAP)", desc: "5′ στο μέγιστο σε επίπεδο ή trainer. Η μέγιστη αερόβια ισχύς του αθλητή.",
    fields: [["p", "Μέση ισχύς 5′ (W)", "num"], ["hr", "Μέσοι παλμοί", "num"]], calc: (i) => num(i.p) ? { p5: Math.round(num(i.p)) } : null },
  run600: { sport: "run", n: "Τρέξιμο · 600 m", desc: "600 m στο μέγιστο σε πίστα. Δείκτης αναερόβιας ταχύτητας.",
    fields: [["t", "Χρόνος 600 m", "time"]], calc: (i) => { const t = parseHms(i.t); return t ? { run600_s: t } : null; } },
  run1k: { sport: "run", n: "Τρέξιμο · 1 km", desc: "1 km στο μέγιστο σε πίστα ή επίπεδο. Δείκτης ταχύτητας VO₂max.",
    fields: [["t", "Χρόνος 1 km", "time"]], calc: (i) => { const t = parseHms(i.t); return t ? { run1k_s: t } : null; } },
  lactate: { sport: "lab", n: "Γαλακτικό · κλιμακωτό τεστ", desc: "Μία γραμμή ανά στάδιο: φορτίο ; παλμοί ; γαλακτικό. Ποδήλατο: W (π.χ. 200;142;1,8). Τρέξιμο: ρυθμός/km (π.χ. 4:30;158;2,4). LT1 και LT2 στα σταθερά όρια 2 και 4 mmol/L.",
    fields: [["mode", "Άθλημα", "sel", { bike: "Ποδήλατο (W)", run: "Τρέξιμο (ρυθμός/km)" }], ["steps", "Στάδια", "area"]], calc: lactateCalc },
  body: { sport: "body", n: "Σωματομετρήσεις", desc: "Βάρος, ποσοστό λίπους, περίμετρος μέσης, παλμοί ηρεμίας.",
    fields: [["weight", "Βάρος (kg)", "num"], ["fat", "Λίπος (%)", "num"], ["waist", "Μέση (cm)", "num"], ["rhr", "ΗΡ ηρεμίας (bpm)", "num"]],
    calc: (i) => { const o = {}; ["weight", "fat", "waist", "rhr"].forEach((k) => { if (num(i[k]) != null) o[k] = num(i[k]); }); return Object.keys(o).length ? o : null; } },
  custom: { sport: "other", n: "Άλλο τεστ", desc: "Οποιοδήποτε τεστ με μία τιμή (π.χ. 100 m all-out, άλμα, FMS).",
    fields: [["label", "Όνομα τεστ", "text"], ["value", "Τιμή", "num"], ["unit", "Μονάδα", "text"]], calc: (i) => num(i.value) != null ? { value: num(i.value), unit: i.unit || "" } : null },
};
function lactateCalc(i) {
  const run = i.mode === "run";
  const steps = String(i.steps || "").split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const p = l.split(/[;\t|]/).map((x) => x.trim());
    const load = run ? parseHms(p[0]) : num(p[0]);
    return { load, hr: num(p[1]), la: num(p[2]) };
  }).filter((s) => s.load != null && s.la != null);
  if (steps.length < 3) return null;
  const at = (thr) => {
    for (let k = 1; k < steps.length; k++) {
      const a = steps[k - 1], b = steps[k];
      if (a.la < thr && b.la >= thr) { const f = (thr - a.la) / (b.la - a.la); return { load: a.load + f * (b.load - a.load), hr: a.hr != null && b.hr != null ? Math.round(a.hr + f * (b.hr - a.hr)) : null }; }
    }
    return null;
  };
  const l1 = at(2), l2 = at(4);
  return { mode: run ? "run" : "bike", steps, ...(l1 ? { lt1_load: l1.load, lt1_hr: l1.hr } : {}), ...(l2 ? { lt2_load: l2.load, lt2_hr: l2.hr } : {}) };
}

// μετρικές που βγαίνουν από τα τεστ
const TM = {
  css_s: { n: "CSS", u: "/100m", f: (v) => pace(v), low: true, sport: "swim" },
  ftp: { n: "FTP", u: "W", f: (v) => Math.round(v), sport: "bike" },
  lthr_bike: { n: "LTHR ποδ.", u: "bpm", f: (v) => Math.round(v), sport: "bike" },
  run_thr_s: { n: "Κατώφλι τρεξ.", u: "/km", f: (v) => pace(v), low: true, sport: "run" },
  lthr_run: { n: "LTHR τρεξ.", u: "bpm", f: (v) => Math.round(v), sport: "run" },
  vdot: { n: "VDOT", u: "", f: (v) => n1(v), sport: "run" },
  swim50_s: { n: "50 m", u: "", f: (v) => hmsT(v), low: true, sport: "swim" },
  swim100_s: { n: "100 m", u: "", f: (v) => hmsT(v), low: true, sport: "swim" },
  p5_up: { n: "5′ ανηφόρα", u: "W", f: (v) => Math.round(v), sport: "bike" },
  vam: { n: "VAM", u: "m/h", f: (v) => Math.round(v), sport: "bike" },
  p5: { n: "Ισχύς 5′", u: "W", f: (v) => Math.round(v), sport: "bike" },
  run600_s: { n: "600 m", u: "", f: (v) => hmsT(v), low: true, sport: "run" },
  run1k_s: { n: "1 km", u: "", f: (v) => hmsT(v), low: true, sport: "run" },
  weight: { n: "Βάρος", u: "kg", f: (v) => n1(v), low: true, sport: "body" },
  fat: { n: "Λίπος", u: "%", f: (v) => n1(v), low: true, sport: "body" },
  rhr: { n: "ΗΡ ηρεμίας", u: "bpm", f: (v) => Math.round(v), low: true, sport: "body" },
};
const PRIMARY = { swim50: "swim50_s", swim100: "swim100_s", bike5up: "p5_up", bike5w: "p5", run600: "run600_s", run1k: "run1k_s", css: "css_s", swim1000: "css_s", ftp20: "ftp", ramp: "ftp", ftp2x8: "ftp", bike_lthr: "lthr_bike", run30: "run_thr_s", run5k: "vdot", run3k: "vdot", lactate: "lt2_load", body: "weight", custom: "value" };
const SPORT_N = { swim: "🏊 Κολύμβηση", bike: "🚴 Ποδήλατο", run: "🏃 Τρέξιμο", lab: "🧪 Εργαστήριο", body: "⚖️ Σώμα", other: "📋 Άλλο" };
const fmtLoad = (mode, v) => v == null ? "–" : mode === "run" ? pace(v) + "/km" : Math.round(v) + " W";

// ------------------------------------------------------------ δικά μου πρωτόκολλα
const fmtMeasure = (m, v) => v == null ? "–" : m.type === "time" ? hmsT(v) : n1(v);
async function loadProtocols(force) {
  if (cache.cpLoaded && !force) return;
  try { cache.cp = guard(await sb.from("test_protocols").select("*").order("name")); } catch (_) { cache.cp = []; }
  Object.keys(PROTOCOLS).filter((k) => k.startsWith("cp:")).forEach((k) => delete PROTOCOLS[k]);
  cache.cp.forEach((p) => {
    const ms = p.measures || [];
    PROTOCOLS["cp:" + p.id] = { sport: p.sport || "other", n: p.name, desc: p.description || "", custom: true, archived: p.archived, measures: ms, def: p,
      fields: ms.map((m) => [m.key, m.label + (m.unit && m.type !== "time" ? ` (${m.unit})` : ""), m.type === "time" ? "time" : "num"]),
      calc: (i) => { const o = {}; ms.forEach((m) => { const v = m.type === "time" ? parseHms(i[m.key]) : num(i[m.key]); if (v != null) o[m.key] = v; }); return Object.keys(o).length ? o : null; } };
  });
  cache.cpLoaded = true;
}
// κύρια μετρική ενός πρωτοκόλλου για γράφημα/πρόοδο
function primaryOf(protocol, sample) {
  const p = PROTOCOLS[protocol];
  if (p?.custom) { const m = p.measures[0]; return m ? { key: m.key, fmt: (v) => fmtMeasure(m, v), low: !!m.lower } : null; }
  const key = PRIMARY[protocol]; const tm = TM[key];
  if (tm) return { key, fmt: tm.f, low: !!tm.low };
  if (protocol === "lactate") return { key, fmt: (v) => fmtLoad(sample?.results?.mode, v), low: sample?.results?.mode === "run" };
  return { key, fmt: (v) => n1(v), low: false };
}

function resultSummary(t) {
  const r = t.results || {};
  const cp = PROTOCOLS[t.protocol];
  if (cp?.custom) return cp.measures.filter((m) => r[m.key] != null).map((m) => `${esc(m.label)} <b class="num">${fmtMeasure(m, r[m.key])}</b>${m.unit && m.type !== "time" ? " " + esc(m.unit) : ""}`).join(" · ") || "–";
  if (String(t.protocol).startsWith("cp:")) return Object.values(r).map((v) => `<b class="num">${n1(v)}</b>`).join(" · ");
  if (t.protocol === "lactate") return `LT1 ${fmtLoad(r.mode, r.lt1_load)}${r.lt1_hr ? " @" + r.lt1_hr : ""} · LT2 ${fmtLoad(r.mode, r.lt2_load)}${r.lt2_hr ? " @" + r.lt2_hr : ""}`;
  if (t.protocol === "custom") return `${n1(r.value)} ${esc(r.unit || "")}`;
  return Object.keys(TM).filter((k) => r[k] != null).map((k) => `${TM[k].n} <b class="num">${TM[k].f(r[k])}</b>${TM[k].u ? " " + TM[k].u : ""}`).join(" · ") || "–";
}
function latestMetrics(tests) {
  const out = {};
  tests.slice().sort((a, b) => b.date.localeCompare(a.date)).forEach((t) => {
    Object.entries(t.results || {}).forEach(([k, v]) => { if (typeof v === "number" && !out[k]) out[k] = { v, date: t.date, protocol: t.protocol, mode: t.results.mode }; });
    if (t.protocol === "lactate" && !out.lactate) out.lactate = { v: t.results, date: t.date, protocol: t.protocol };
  });
  return out;
}
function sportLastTest(tests) { const o = {}; tests.forEach((t) => { if (["swim", "bike", "run"].includes(t.sport) && (!o[t.sport] || t.date > o[t.sport])) o[t.sport] = t.date; }); return o; }

// ------------------------------------------------------------ ζώνες
function zoneTable(title, color, rows, src) {
  return `<div class="card"><div class="page-head" style="margin:0 0 6px"><b>${title}</b>${src || ""}</div><table class="zt">${rows.map(([z, n, v], i) => `<tr><td><span class="zb" style="background:${color};opacity:${0.25 + i * (0.75 / Math.max(rows.length - 1, 1))}"></span><b>${z}</b> ${n}</td><td class="n">${v}</td></tr>`).join("")}</table></div>`;
}
const srcTag = (m) => { if (!m) return ""; const d = daysAgo(m.date); return `<span class="muted" style="font-size:12px">${esc(PROTOCOLS[m.protocol]?.n || m.protocol)} · ${fmtDate(m.date)} <span class="${d > TEST_DUE_DAYS ? "due" : ""}">(${d} ημ.)</span></span>`; };
function zonesHtml(L, weight) {
  const cards = [];
  if (L.css_s) { const c = L.css_s.v, p = (s) => pace(Math.max(s, 1));
    cards.push(zoneTable("🏊 Κολύμβηση · CSS " + pace(c) + "/100m", "#1c7ed6", [
      ["Z1", "Αποκατάσταση", "> " + p(c + 15)], ["Z2", "Αερόβια βάση", p(c + 8) + " – " + p(c + 15)], ["Z3", "Tempo", p(c + 3) + " – " + p(c + 8)],
      ["Z4", "Κατώφλι (CSS)", p(c - 1) + " – " + p(c + 3)], ["Z5", "VO₂max / ταχύτητα", "< " + p(c - 1)]], srcTag(L.css_s))); }
  if (L.ftp) { const f = L.ftp.v, w = (a, b) => `${Math.round(f * a)}–${Math.round(f * b)} W`;
    cards.push(zoneTable(`🚴 Ισχύς · FTP ${Math.round(f)} W${weight ? ` · ${n1(f / weight)} W/kg` : ""}`, "#e8590c", [
      ["Z1", "Αποκατάσταση", "< " + Math.round(f * 0.55) + " W"], ["Z2", "Αντοχή", w(0.56, 0.75)], ["Z3", "Tempo", w(0.76, 0.90)], ["Z4", "Κατώφλι", w(0.91, 1.05)],
      ["Z5", "VO₂max", w(1.06, 1.20)], ["Z6", "Αναερόβια", w(1.21, 1.50)], ["Z7", "Νευρομυϊκή", "> " + Math.round(f * 1.5) + " W"]], srcTag(L.ftp))); }
  if (L.lthr_bike) { const h = L.lthr_bike.v, r = (a, b) => `${Math.round(h * a)}–${Math.round(h * b)}`;
    cards.push(zoneTable("🚴 Παλμοί ποδηλάτου · LTHR " + Math.round(h), "#e8590c", [
      ["Z1", "Αποκατάσταση", "< " + Math.round(h * 0.81)], ["Z2", "Αερόβια", r(0.81, 0.89)], ["Z3", "Tempo", r(0.90, 0.93)], ["Z4", "Υπο-κατώφλι", r(0.94, 0.99)],
      ["Z5a", "Κατώφλι", r(1.00, 1.02)], ["Z5b", "Αερόβια ισχύς", r(1.03, 1.06)], ["Z5c", "Αναερόβια", "> " + Math.round(h * 1.06)]], srcTag(L.lthr_bike))); }
  if (L.run_thr_s) { const t = L.run_thr_s.v, p = (a) => pace(t * a), r = (a, b) => `${p(b)} – ${p(a)}`;
    cards.push(zoneTable("🏃 Ρυθμός τρεξίματος · κατώφλι " + pace(t) + "/km", "#2b8a3e", [
      ["Z1", "Αποκατάσταση", "πιο αργά από " + p(1.29)], ["Z2", "Αερόβια", r(1.14, 1.29)], ["Z3", "Tempo", r(1.06, 1.13)], ["Z4", "Υπο-κατώφλι", r(1.01, 1.05)],
      ["Z5a", "Κατώφλι", r(0.97, 1.00)], ["Z5b", "Αερόβια ισχύς", r(0.90, 0.96)], ["Z5c", "Αναερόβια", "πιο γρήγορα από " + p(0.90)]], srcTag(L.run_thr_s))); }
  if (L.lthr_run) { const h = L.lthr_run.v, r = (a, b) => `${Math.round(h * a)}–${Math.round(h * b)}`;
    cards.push(zoneTable("🏃 Παλμοί τρεξίματος · LTHR " + Math.round(h), "#2b8a3e", [
      ["Z1", "Αποκατάσταση", "< " + Math.round(h * 0.85)], ["Z2", "Αερόβια", r(0.85, 0.89)], ["Z3", "Tempo", r(0.90, 0.94)], ["Z4", "Υπο-κατώφλι", r(0.95, 0.99)],
      ["Z5a", "Κατώφλι", r(1.00, 1.02)], ["Z5b", "Αερόβια ισχύς", r(1.03, 1.06)], ["Z5c", "Αναερόβια", "> " + Math.round(h * 1.06)]], srcTag(L.lthr_run))); }
  if (L.vdot) { const v = L.vdot.v, p = (f) => pace(vdotPace(v, f));
    cards.push(zoneTable("🏃 VDOT " + n1(v) + " · ρυθμοί Daniels", "#2b8a3e", [
      ["E", "Easy", `${p(0.74)} – ${p(0.65)}`], ["M", "Μαραθωνίου", p(0.82)], ["T", "Κατώφλι", p(0.88)], ["I", "Διαλειμματικά", p(0.98)], ["R", "Επαναλήψεις", p(1.05)]], srcTag(L.vdot))); }
  if (L.lactate) { const r = L.lactate.v;
    cards.push(zoneTable("🧪 Γαλακτικό · " + (r.mode === "run" ? "τρέξιμο" : "ποδήλατο"), "#7048e8", [
      ["LT1", "2 mmol/L", `${fmtLoad(r.mode, r.lt1_load)}${r.lt1_hr ? " · " + r.lt1_hr + " bpm" : ""}`], ["LT2", "4 mmol/L", `${fmtLoad(r.mode, r.lt2_load)}${r.lt2_hr ? " · " + r.lt2_hr + " bpm" : ""}`]], srcTag(L.lactate))); }
  if (!cards.length) return `<div class="card empty">Δεν υπάρχουν τεστ ακόμα. Οι ζώνες υπολογίζονται αυτόματα από το τελευταίο τεστ κάθε αθλήματος.</div>`;
  return `<div class="grid g2">${cards.join("")}</div><p class="muted" style="font-size:12.5px;margin-top:10px">Ζώνες: ισχύς κατά Coggan, παλμοί και ρυθμός τρεξίματος κατά Friel, VDOT κατά Daniels, κολύμβηση με αποκλίσεις από το CSS. Είναι σημείο εκκίνησης· ο προπονητής τις προσαρμόζει στον αθλητή.</p>`;
}

// ------------------------------------------------------------ δεδομένα
async function loadTeam(withArchived) {
  await loadProtocols();
  const q = sb.from("athletes").select("*").eq("coach_id", me.id).order("first_name");
  const list = guard(await q);
  cache.team = list;
  return withArchived ? list : list.filter((a) => !a.archived);
}
const allGroups = () => [...new Set((cache.team || []).flatMap((a) => a.groups || []))].sort();
function ageGroup(a, year = new Date().getFullYear()) {
  if (!a.birth_date) return "";
  const age = year - +a.birth_date.slice(0, 4);
  const band = age < 20 ? "16-19" : `${Math.floor(age / 5) * 5}-${Math.floor(age / 5) * 5 + 4}`;
  return (a.sex === "F" ? "F" : a.sex === "M" ? "M" : "") + band;
}

// ============================================================ ΠΙΝΑΚΑΣ ΟΜΑΔΑΣ
async function cTeam() {
  const ath = await loadTeam();
  const ids = ath.map((a) => a.id);
  const [tests, races, inj, diary] = ids.length ? await Promise.all([
    fetchAll(() => sb.from("tests").select("athlete_id,date,sport,protocol,results").eq("coach_id", me.id)),
    sb.from("athlete_races").select("*").eq("coach_id", me.id).gte("date", today()).order("date").then(guard),
    sb.from("injuries").select("athlete_id,area,status,severity").eq("coach_id", me.id).neq("status", "resolved").then(guard),
    sb.from("diary_entries").select("athlete_id,date").eq("coach_id", me.id).gte("date", iso(new Date(Date.now() - 120 * 86400000))).order("date", { ascending: false }).then(guard),
  ]) : [[], [], [], []];
  const g = cache.teamGroup || "all";
  const shown = ath.filter((a) => g === "all" || (a.groups || []).includes(g));
  const byA = (arr) => { const o = {}; arr.forEach((x) => (o[x.athlete_id] = o[x.athlete_id] || []).push(x)); return o; };
  const T = byA(tests), R = byA(races), I = byA(inj), D = byA(diary);
  let due = 0; shown.forEach((a) => { const l = sportLastTest(T[a.id] || []); ["swim", "bike", "run"].forEach((s) => { if (!l[s] || daysAgo(l[s]) > TEST_DUE_DAYS) due++; }); });
  const r30 = races.filter((r) => daysBetween(today(), r.date) <= 30 && shown.some((a) => a.id === r.athlete_id));
  const cell = (m, k) => m[k] ? `<span class="num ${daysAgo(m[k].date) > TEST_DUE_DAYS ? "due" : ""}" title="${fmtDate(m[k].date)}">${TM[k].f(m[k].v)}</span>` : `<span class="muted">–</span>`;
  main().innerHTML = `
    <div class="page-head"><div><h1>Πίνακας ομάδας</h1><p class="sub" style="margin:0">${ath.length} αθλητές · ${fmtDate(today())}</p></div><div class="btns"><button class="btn" id="qTest">+ Τεστ</button><button class="btn acc" id="qAth">+ Αθλητής</button></div></div>
    ${allGroups().length ? `<div class="chips">${[["all", "Όλοι"], ...allGroups().map((x) => [x, x])].map(([k, n]) => `<button class="chip ${g === k ? "on" : ""}" data-g="${esc(k)}">${esc(n)}</button>`).join("")}</div>` : ""}
    <div class="grid g4">
      <div class="card kpi"><div class="lbl">Αθλητές</div><div class="val num">${shown.length}</div><div class="foot">${shown.filter((a) => a.user_id).length} με λογαριασμό Pitbox</div></div>
      <div class="card kpi click" onclick="location.hash='#/teamraces'"><div class="lbl">Αγώνες 30 ημερών</div><div class="val num">${r30.length}</div><div class="foot">${r30.filter((r) => r.priority === "A").length} προτεραιότητας A</div></div>
      <div class="card kpi click" onclick="location.hash='#/tests/due'"><div class="lbl">Τεστ που λήγουν</div><div class="val num ${due ? "due" : ""}">${due}</div><div class="foot">άθλημα χωρίς τεστ > 8 εβδ.</div></div>
      <div class="card kpi"><div class="lbl">Τραυματισμοί / ενοχλήσεις</div><div class="val num ${inj.length ? "due" : ""}">${inj.filter((x) => shown.some((a) => a.id === x.athlete_id)).length}</div><div class="foot">ενεργοί</div></div>
    </div>
    <h2>Αθλητές</h2>
    ${shown.length ? `<div class="tblwrap"><table class="t"><thead><tr><th>Αθλητής</th><th>Επόμενος αγώνας</th><th class="n">CSS</th><th class="n">FTP</th><th class="n">Κατώφλι τρ.</th><th>Υγεία</th><th class="n">Τελ. καταγραφή</th></tr></thead><tbody>
    ${shown.map((a) => { const m = latestMetrics(T[a.id] || []), nr = (R[a.id] || [])[0], last = (D[a.id] || [])[0], ld = [last?.date, ...(T[a.id] || []).map((t) => t.date)].filter(Boolean).sort().pop();
      return `<tr class="click" onclick="location.hash='#/ath/${a.id}'"><td><div style="display:flex;gap:10px;align-items:center">${avatar(a)}<div><b>${esc(fullName(a))}</b><div class="muted" style="font-size:12px">${esc(ageGroup(a))}${(a.groups || []).length ? " · " + a.groups.map(esc).join(", ") : ""}</div></div></div></td>
      <td>${nr ? `${esc(nr.name)} <span class="tag ${nr.priority}">${nr.priority}</span><div class="muted" style="font-size:12px">σε ${daysBetween(today(), nr.date)} ημ. · ${esc(nr.distance_type || "")}</div>` : `<span class="muted">–</span>`}</td>
      <td class="n">${cell(m, "css_s")}</td><td class="n">${cell(m, "ftp")}</td><td class="n">${cell(m, "run_thr_s")}</td>
      <td>${(I[a.id] || []).map((x) => `<span class="tag bad">${esc(x.area)}</span>`).join(" ") || `<span class="muted">✓</span>`}</td>
      <td class="n">${ld ? `<span class="${daysAgo(ld) > 14 ? "due" : ""}">${daysAgo(ld)} ημ.</span>` : `<span class="muted">–</span>`}</td></tr>`; }).join("")}
    </tbody></table></div><p class="muted" style="font-size:12.5px">Με κόκκινο: τεστ παλαιότερο από 8 εβδομάδες, ή καμία καταγραφή για πάνω από 14 ημέρες.</p>`
    : `<div class="card empty">Δεν έχεις αθλητές ακόμα. Πάτα «+ Αθλητής»: δεν χρειάζεται να έχουν λογαριασμό.</div>`}
    <h2>Αγώνες ομάδας · επόμενες 60 ημέρες</h2>
    ${racesByDate(races.filter((r) => daysBetween(today(), r.date) <= 60 && shown.some((a) => a.id === r.athlete_id)))}`;
  $$("[data-g]").forEach((b) => b.onclick = () => { cache.teamGroup = b.dataset.g; route(); });
  $("#qAth").onclick = () => athleteForm();
  $("#qTest").onclick = () => testForm({});
}
function racesByDate(races) {
  if (!races.length) return `<div class="list"><div class="empty">Κανένας αγώνας</div></div>`;
  const aById = Object.fromEntries((cache.team || []).map((a) => [a.id, a]));
  const g = {}; races.forEach((r) => { const k = r.date + "|" + r.name; (g[k] = g[k] || []).push(r); });
  return `<div class="list">${Object.entries(g).map(([k, list]) => { const r = list[0]; return `<div class="row"><div class="sport-ic" style="background:#eef0ec">🏁</div><div class="main"><div class="t">${esc(r.name)} <span class="muted" style="font-weight:500">· ${esc(r.distance_type || RACE_SPORTS[r.sport] || "")}</span></div><div class="s">${fmtDay(r.date)}${r.location ? " · " + esc(r.location) : ""}</div><div class="s">${list.map((x) => `<a href="#/ath/${x.athlete_id}">${esc(fullName(aById[x.athlete_id]) || "?")}</a> <span class="tag ${x.priority}">${x.priority}</span>`).join(" · ")}</div></div><div class="r num">${daysBetween(today(), r.date) >= 0 ? "σε " + daysBetween(today(), r.date) + " ημ." : ""}</div></div>`; }).join("")}</div>`;
}

// ============================================================ ΑΘΛΗΤΕΣ
async function cAthletes() {
  const all = await loadTeam(true);
  const q = (cache.athQ || "").toLowerCase(), g = cache.athGroup || "all", showArch = cache.athArch;
  const list = all.filter((a) => (showArch || !a.archived) && (g === "all" || (a.groups || []).includes(g)) && (!q || fullName(a).toLowerCase().includes(q) || (a.club || "").toLowerCase().includes(q)));
  main().innerHTML = `<div class="page-head"><div><h1>Αθλητές</h1><p class="sub" style="margin:0">Καρτέλες αθλητών · δεν χρειάζεται να έχουν λογαριασμό</p></div><button class="btn acc" id="addA">+ Νέος αθλητής</button></div>
    <div class="btns" style="margin-bottom:10px"><input id="q" placeholder="Αναζήτηση ονόματος ή συλλόγου" value="${esc(cache.athQ || "")}" style="max-width:320px"><label class="check"><input type="checkbox" id="arch" ${showArch ? "checked" : ""}> και αρχειοθετημένοι</label></div>
    ${allGroups().length ? `<div class="chips">${[["all", "Όλες οι ομάδες"], ...allGroups().map((x) => [x, x])].map(([k, n]) => `<button class="chip ${g === k ? "on" : ""}" data-g="${esc(k)}">${esc(n)}</button>`).join("")}</div>` : ""}
    <div class="list">${list.map((a) => `<div class="row click" onclick="location.hash='#/ath/${a.id}'" style="${a.archived ? "opacity:.55" : ""}">${avatar(a)}<div class="main"><div class="t">${esc(fullName(a))} ${a.user_id ? `<span class="tag ok">Pitbox</span>` : ""} ${a.consent_health ? "" : `<span class="tag warn" title="Χωρίς καταγεγραμμένη συγκατάθεση για στοιχεία υγείας">χωρίς συγκατάθεση</span>`}</div><div class="s">${esc([ageGroup(a), LEVELS[a.level], a.club, ...(a.groups || [])].filter(Boolean).join(" · "))}</div></div><div class="r muted">${a.hours_week ? n1(a.hours_week) + " ω/εβδ." : ""}</div></div>`).join("") || `<div class="empty">Κανένας αθλητής</div>`}</div>`;
  const qi = $("#q"); qi.oninput = () => { cache.athQ = qi.value; clearTimeout(cAthletes._t); cAthletes._t = setTimeout(() => { route().then(() => { const n = $("#q"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 300); };
  $("#arch").onchange = (e) => { cache.athArch = e.target.checked; route(); };
  $$("[data-g]").forEach((b) => b.onclick = () => { cache.athGroup = b.dataset.g; route(); });
  $("#addA").onclick = () => athleteForm();
}
const LEVELS = { beginner: "Αρχάριος", intermediate: "Μέσος", advanced: "Προχωρημένος", elite: "Elite" };
const EQUIP_FIELDS = [["road_bike", "Ποδήλατο δρόμου"], ["tt_bike", "Ποδήλατο TT/τριάθλου"], ["power_meter", "Μετρητής ισχύος"], ["hrm", "Ζώνη παλμών"], ["trainer", "Smart trainer"], ["wetsuit", "Wetsuit"], ["pool", "Πρόσβαση σε πισίνα 50 m"]];

function athleteForm(a = null) {
  const eq = a?.equipment || {};
  openSheet(a ? "Επεξεργασία αθλητή" : "Νέος αθλητής", `<form id="af2">
    <div class="frow"><div class="f"><label>Όνομα</label><input name="first_name" required value="${esc(a?.first_name || "")}"></div><div class="f"><label>Επώνυμο</label><input name="last_name" value="${esc(a?.last_name || "")}"></div></div>
    <div class="frow"><div class="f"><label>Ημ. γέννησης</label><input type="date" name="birth_date" value="${a?.birth_date || ""}"></div><div class="f"><label>Φύλο</label><select name="sex">${opts({ M: "Άνδρας", F: "Γυναίκα", X: "Άλλο" }, a?.sex, "—")}</select></div><div class="f"><label>Επίπεδο</label><select name="level">${opts(LEVELS, a?.level, "—")}</select></div></div>
    <div class="frow"><div class="f"><label>Email</label><input type="email" name="email" value="${esc(a?.email || "")}"></div><div class="f"><label>Τηλέφωνο</label><input name="phone" value="${esc(a?.phone || "")}"></div></div>
    <div class="frow"><div class="f"><label>Σύλλογος</label><input name="club" value="${esc(a?.club || "")}"></div><div class="f"><label>Αρ. δελτίου ΕΟΤ</label><input name="license_no" value="${esc(a?.license_no || "")}"></div></div>
    <div class="f"><label>Ομάδες <span class="muted">(χωρισμένες με κόμμα, π.χ. Age-group, Πρωί)</span></label><input name="groups" list="grpl" value="${esc((a?.groups || []).join(", "))}"><datalist id="grpl">${allGroups().map((x) => `<option>${esc(x)}</option>`).join("")}</datalist></div>
    <h3 style="margin:16px 0 8px">Στόχοι & διαθεσιμότητα</h3>
    <div class="f"><label>Στόχοι σεζόν</label><textarea name="goals" placeholder="π.χ. 70.3 κάτω από 5:00, βελτίωση κολύμβησης">${esc(a?.goals || "")}</textarea></div>
    <div class="f"><label>Αγώνες στόχοι (A)</label><input name="a_races" value="${esc(a?.a_races || "")}" placeholder="π.χ. Ironman 70.3 Ελλάδα, Ιούνιος"></div>
    <div class="frow"><div class="f"><label>Ώρες/εβδομάδα</label><input name="hours_week" inputmode="decimal" value="${a?.hours_week ?? ""}"></div><div class="f"><label>Διαθέσιμες ημέρες</label><input name="days_available" value="${esc(a?.days_available || "")}" placeholder="Δε–Πα πρωί, ΣΚ ελεύθερο"></div><div class="f"><label>Πισίνα</label><input name="pool_access" value="${esc(a?.pool_access || "")}" placeholder="π.χ. ΟΑΚΑ Τρ/Πε 7:00"></div></div>
    <div class="frow"><div class="f"><label>Βάρος (kg)</label><input name="weight_kg" inputmode="decimal" value="${a?.weight_kg ?? ""}"></div><div class="f"><label>Ύψος (cm)</label><input name="height_cm" inputmode="decimal" value="${a?.height_cm ?? ""}"></div></div>
    <h3 style="margin:16px 0 8px">Εξοπλισμός</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${EQUIP_FIELDS.map(([k, n]) => `<label class="check"><input type="checkbox" data-eq="${k}" ${eq[k] ? "checked" : ""}> ${n}</label>`).join("")}</div>
    <div class="f"><label>Ρολόι / άλλος εξοπλισμός</label><input data-eqt="watch" value="${esc(eq.watch || "")}" placeholder="π.χ. Garmin Forerunner 965, Epic 8"></div>
    <h3 style="margin:16px 0 8px">Συγκατάθεση</h3>
    <label class="check"><input type="checkbox" name="consent_health" ${a?.consent_health ? "checked" : ""}> Ο αθλητής έδωσε συγκατάθεση για καταγραφή στοιχείων υγείας και επιδόσεων</label>
    <div class="f" style="max-width:220px"><label>Ημ. συγκατάθεσης</label><input type="date" name="consent_at" value="${a?.consent_at || ""}"></div>
    <div class="f"><label>Σημειώσεις</label><textarea name="notes">${esc(a?.notes || "")}</textarea></div>
    <div class="btns"><button class="btn pri">Αποθήκευση</button>${a ? `<button type="button" class="btn" id="archA">${a.archived ? "Επαναφορά" : "Αρχειοθέτηση"}</button><button type="button" class="btn danger" id="delA">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    $("#af2", el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      d.groups = String(d.groups || "").split(",").map((x) => x.trim()).filter(Boolean);
      d.hours_week = num(d.hours_week); d.weight_kg = num(d.weight_kg); d.height_cm = num(d.height_cm);
      d.equipment = { ...(a?.equipment || {}) }; $$("[data-eq]", el).forEach((c) => d.equipment[c.dataset.eq] = c.checked); d.equipment.watch = $("[data-eqt=watch]", el).value || null;
      if (d.consent_health && !d.consent_at) d.consent_at = today();
      Object.keys(d).forEach((k) => { if (!k || k === "undefined") delete d[k]; });
      let id = a?.id;
      if (a) guard(await sb.from("athletes").update(d).eq("id", a.id)); else id = guard(await sb.from("athletes").insert(d).select("id").single()).id;
      closeSheet(); toast("✓ Αποθηκεύτηκε"); location.hash = "#/ath/" + id; route();
    };
    $("#archA", el) && ($("#archA", el).onclick = async () => { guard(await sb.from("athletes").update({ archived: !a.archived }).eq("id", a.id)); closeSheet(); route(); });
    $("#delA", el) && ($("#delA", el).onclick = async () => { if (!confirm(`Οριστική διαγραφή του/της ${fullName(a)} με ΟΛΑ τα τεστ, τους αγώνες και το ημερολόγιο;`)) return; guard(await sb.from("athletes").delete().eq("id", a.id)); closeSheet(); location.hash = "#/athletes"; });
  });
}

// ============================================================ ΚΑΡΤΕΛΑ ΑΘΛΗΤΗ
async function cAthlete(id, tab = "profile") {
  if (!cache.team) await loadTeam(true);
  const a = guard(await sb.from("athletes").select("*").eq("id", id).maybeSingle());
  if (!a) { main().innerHTML = `<div class="card empty">Ο αθλητής δεν βρέθηκε.</div>`; return; }
  const linked = a.user_id && (coachOf || []).some((c) => c.other_id === a.user_id);
  const T = [["profile", "Προφίλ"], ["zones", "Ζώνες"], ["diary", "Ημερολόγιο"], ["tests", "Τεστ"], ["races", "Αγώνες"], ["report", "📊 Αναφορά"], ["health", "Υγεία 🔒"], ...(linked ? [["pitbox", "Pitbox"]] : [])];
  const head = `<div class="page-head"><div style="display:flex;gap:12px;align-items:center">${avatar(a)}<div><h1 style="margin:0">${esc(fullName(a))}</h1><p class="sub" style="margin:0">${esc([ageGroup(a), LEVELS[a.level], a.club].filter(Boolean).join(" · ")) || "&nbsp;"} ${a.user_id ? `<span class="tag ok">Pitbox</span>` : ""} ${a.archived ? `<span class="tag">αρχείο</span>` : ""}</p></div></div>
    <div class="btns"><button class="btn sm" id="edA">Επεξεργασία</button><button class="btn sm" id="newT">+ Τεστ</button><button class="btn sm" id="newD">+ Ημερολόγιο</button></div></div>
    <div class="tabs">${T.map(([k, n]) => `<a href="#/ath/${a.id}/${k}" class="${tab === k ? "on" : ""}">${n}</a>`).join("")}</div>`;
  const bind = () => { $("#edA").onclick = () => athleteForm(a); $("#newT").onclick = () => testForm({ athlete_id: a.id }); $("#newD").onclick = () => diaryForm({ athlete_id: a.id }); };
  if (tab === "pitbox") { location.hash = "#/coach/" + a.user_id; return; }
  const views = { profile: athProfile, zones: athZones, diary: athDiary, tests: athTests, races: athRaces, health: athHealth, report: athReport };
  await (views[tab] || athProfile)(a, head);
  bind();
}

async function athProfile(a, head) {
  const eq = a.equipment || {};
  const row = (k, v) => v ? `<tr><td class="muted" style="width:40%">${k}</td><td>${v}</td></tr>` : "";
  main().innerHTML = head + `<div class="grid g2">
    <div class="card"><h3>Στοιχεία</h3><table class="t" style="margin-top:6px"><tbody>
      ${row("Ημ. γέννησης", a.birth_date ? `${fmtDate(a.birth_date)} (${new Date().getFullYear() - +a.birth_date.slice(0, 4)} ετών · ${esc(ageGroup(a))})` : "")}
      ${row("Email", a.email ? `<a href="mailto:${esc(a.email)}">${esc(a.email)}</a>` : "")}${row("Τηλέφωνο", a.phone ? `<a href="tel:${esc(a.phone)}">${esc(a.phone)}</a>` : "")}
      ${row("Σύλλογος", esc(a.club))}${row("Δελτίο", esc(a.license_no))}${row("Ομάδες", (a.groups || []).map((x) => `<span class="tag">${esc(x)}</span>`).join(" "))}
      ${row("Σωματότυπος", [a.height_cm && a.height_cm + " cm", a.weight_kg && n1(a.weight_kg) + " kg"].filter(Boolean).join(" · "))}
    </tbody></table></div>
    <div class="card"><h3>Στόχοι & διαθεσιμότητα</h3><table class="t" style="margin-top:6px"><tbody>
      ${row("Στόχοι σεζόν", esc(a.goals))}${row("Αγώνες A", esc(a.a_races))}${row("Ώρες/εβδομάδα", a.hours_week ? n1(a.hours_week) : "")}${row("Ημέρες", esc(a.days_available))}${row("Πισίνα", esc(a.pool_access))}
    </tbody></table>${!a.goals && !a.hours_week ? `<p class="muted">Συμπλήρωσε στόχους και διαθεσιμότητα από την «Επεξεργασία».</p>` : ""}</div>
    <div class="card"><h3>Εξοπλισμός</h3><div style="margin-top:8px">${EQUIP_FIELDS.map(([k, n]) => `<div style="margin:3px 0">${eq[k] ? "✅" : "▫️"} ${n}</div>`).join("")}${eq.watch ? `<div style="margin-top:6px">⌚ ${esc(eq.watch)}</div>` : ""}</div></div>
    <div class="card"><h3>Λογαριασμός & συγκατάθεση</h3>
      <p>${a.consent_health ? `✅ Συγκατάθεση για στοιχεία υγείας${a.consent_at ? " από " + fmtDate(a.consent_at) : ""}` : `<span class="tag warn">Δεν έχει καταγραφεί συγκατάθεση</span> Πριν καταγράψεις τραυματισμούς ή στοιχεία υγείας, πάρε τη συγκατάθεση του αθλητή.`}</p>
      ${a.user_id ? `<p>✅ Συνδεδεμένος με λογαριασμό Pitbox. Βλέπει τα τεστ, τις ζώνες, τους αγώνες και τις κοινές σημειώσεις.</p>`
        : `<p class="muted">Ο αθλητής δεν έχει λογαριασμό. Αν θέλει να βλέπει τα τεστ και τις ζώνες του, δώσ' του αυτόν τον κωδικό: εγγράφεται στο Pitbox → Ρυθμίσεις → «Κωδικός από τον προπονητή μου».</p>
           <div class="btns"><span class="mono" style="font-size:22px;letter-spacing:.12em;font-weight:700">${esc(a.claim_code)}</span><button class="btn sm" id="cpCode">📋 Αντιγραφή μηνύματος</button></div>`}
    </div></div>
    ${a.notes ? `<h2>Σημειώσεις</h2><div class="card">${esc(a.notes).replace(/\n/g, "<br>")}</div>` : ""}`;
  $("#cpCode") && ($("#cpCode").onclick = async () => {
    const txt = `Γεια σου ${a.first_name}! Για να βλέπεις τα τεστ, τις ζώνες και τους αγώνες σου: 1) Άνοιξε ${location.origin + location.pathname.replace(/index\.html$/, "")} και κάνε εγγραφή. 2) Ρυθμίσεις → «Κωδικός από τον προπονητή μου» → ${a.claim_code}`;
    try { await navigator.clipboard.writeText(txt); toast("✓ Αντιγράφηκε: στείλ' το με Viber/email"); } catch (_) { prompt("Αντέγραψε:", txt); }
  });
}

async function athTests(a, head, readonly = false) {
  const tests = guard(await sb.from("tests").select("*").eq("athlete_id", a.id).order("date", { ascending: false }));
  const byP = {}; tests.forEach((t) => (byP[t.protocol + (t.protocol === "custom" ? ":" + (t.label || "") : "")] = byP[t.protocol + (t.protocol === "custom" ? ":" + (t.label || "") : "")] || []).push(t));
  const L = sportLastTest(tests);
  main().innerHTML = head + `
    <div class="grid g3">${["swim", "bike", "run"].map((s) => `<div class="card kpi"><div class="lbl">${SPORT_N[s]}</div><div class="val" style="font-size:18px">${L[s] ? fmtDate(L[s]) : "–"}</div><div class="foot ${!L[s] || daysAgo(L[s]) > TEST_DUE_DAYS ? "due" : ""}">${L[s] ? `πριν ${daysAgo(L[s])} ημέρες` : "κανένα τεστ"}</div></div>`).join("")}</div>
    ${Object.entries(byP).map(([k, list]) => { const p = PROTOCOLS[list[0].protocol] || { n: list[0].label || list[0].protocol }; const pr = primaryOf(list[0].protocol, list[0]) || { key: "", fmt: n1, low: false }; const key = pr.key;
      const pts = list.filter((t) => t.results?.[key] != null).map((t) => ({ x: t.date, y: t.results[key] })).reverse();
      const fmt = pr.fmt;
      const delta = pts.length >= 2 ? pts[pts.length - 1].y - pts[0].y : null;
      const better = delta == null ? null : pr.low ? delta < 0 : delta > 0;
      return `<h2>${esc(p.n)}${list[0].protocol === "custom" ? " · " + esc(list[0].label || "") : ""} ${delta != null ? `<span class="tag ${better ? "ok" : "bad"}">${better ? "▲ βελτίωση" : "▼"} ${fmt(Math.abs(delta)).toString().replace(/^/, "")} από ${fmtDate(pts[0].x)}</span>` : ""}</h2>
        ${pts.length >= 2 ? `<div class="card">${lineChart(pts, { fmt, color: SPORTS[p.sport]?.hex || "#7048e8" })}</div>` : ""}
        <div class="list" style="margin-top:8px">${list.map((t) => `<div class="row ${readonly ? "" : "click"}" ${readonly ? "" : `data-t="${t.id}"`}><div class="main"><div class="t">${resultSummary(t)}</div><div class="s">${fmtDate(t.date)}${t.conditions ? " · " + esc(t.conditions) : ""}${t.notes ? " · " + esc(t.notes) : ""}</div></div>${readonly ? "" : `<button class="btn sm" data-st="${t.id}" title="Αποστολή στον αθλητή">📤</button>`}</div>`).join("")}</div>`; }).join("") || `<div class="card empty" style="margin-top:14px">Κανένα τεστ ακόμα.</div>`}`;
  if (!readonly) $$("[data-t]").forEach((r) => r.onclick = () => testForm({ test: tests.find((t) => t.id === r.dataset.t) }));
  if (!readonly) $$("[data-st]").forEach((b) => b.onclick = (e) => { e.stopPropagation(); shareTestSheet(a, tests.find((t) => t.id === b.dataset.st)); });
  return tests;
}

async function athZones(a, head) {
  const tests = guard(await sb.from("tests").select("*").eq("athlete_id", a.id));
  const L = latestMetrics(tests);
  main().innerHTML = head + zonesHtml(L, L.weight?.v || a.weight_kg);
}

async function athRaces(a, head, readonly = false) {
  const races = guard(await sb.from("athlete_races").select("*").eq("athlete_id", a.id).order("date", { ascending: false }));
  const up = races.filter((r) => r.status === "planned" && r.date >= today()).reverse(), done = races.filter((r) => !(r.status === "planned" && r.date >= today()));
  const groups = {}; done.filter((r) => r.status === "done" && r.total_s).forEach((r) => { const k = (r.sport || "") + "|" + (r.distance_type || "—"); (groups[k] = groups[k] || []).push(r); });
  const sp = [["total_s", "Σύνολο"], ["swim_s", "🏊"], ["t1_s", "T1"], ["bike_s", "🚴"], ["t2_s", "T2"], ["run_s", "🏃"]];
  const dlt = (a2, b2) => a2 != null && b2 != null ? (b2 - a2 < 0 ? `<span style="color:var(--ok)">−${hms(a2 - b2)}</span>` : b2 - a2 > 0 ? `<span style="color:var(--bad)">+${hms(b2 - a2)}</span>` : "=") : "";
  main().innerHTML = head + `
    ${readonly ? "" : `<div class="btns" style="margin-bottom:12px"><button class="btn acc" id="addR">+ Αγώνας</button></div>`}
    <h2 style="margin-top:0">Επερχόμενοι</h2>${raceRows(up, readonly)}
    <h2>Ιστορικό</h2>${raceRows(done, readonly)}
    ${Object.entries(groups).filter(([, l]) => l.length >= 2).map(([k, l]) => { l = l.slice().sort((x, y) => x.date.localeCompare(y.date)); return `<h2>Σύγκριση · ${esc(RACE_SPORTS[k.split("|")[0]] || "")} ${esc(k.split("|")[1])}</h2>
      <div class="tblwrap"><table class="t"><thead><tr><th>Αγώνας</th>${sp.map(([, n]) => `<th class="n">${n}</th>`).join("")}<th class="n">Θέση AG</th></tr></thead><tbody>
      ${l.map((r, i) => `<tr><td>${esc(r.name)}<div class="muted" style="font-size:12px">${fmtDate(r.date)}${r.conditions ? " · " + esc(r.conditions) : ""}</div></td>${sp.map(([s]) => `<td class="n">${hms(r[s]) || "–"}${i ? `<div style="font-size:11.5px">${dlt(l[i - 1][s], r[s])}</div>` : ""}</td>`).join("")}<td class="n">${r.rank_ag || "–"}</td></tr>`).join("")}
      </tbody></table></div>`; }).join("")}`;
  if (readonly) return;
  $("#addR").onclick = () => coachRaceForm({ athlete_id: a.id });
  $$("[data-r]").forEach((x) => x.onclick = () => coachRaceForm(races.find((r) => r.id === x.dataset.r)));
}
function raceRows(list, readonly) {
  return `<div class="list">${list.map((r) => `<div class="row ${readonly ? "" : "click"}" ${readonly ? "" : `data-r="${r.id}"`}><div class="sport-ic" style="background:#eef0ec">🏁</div><div class="main"><div class="t">${esc(r.name)} <span class="tag ${r.priority}">${r.priority}</span> ${r.status !== "planned" && r.status !== "done" ? `<span class="tag bad">${r.status.toUpperCase()}</span>` : ""}</div><div class="s">${fmtDate(r.date)}${r.location ? " · " + esc(r.location) : ""} · ${esc(RACE_SPORTS[r.sport] || r.sport)} ${esc(r.distance_type || "")}${r.goal ? " · στόχος: " + esc(r.goal) : ""}</div>
    ${r.swim_s || r.bike_s || r.run_s ? `<div class="s num">🏊 ${hms(r.swim_s) || "–"} · T1 ${hms(r.t1_s) || "–"} · 🚴 ${hms(r.bike_s) || "–"} · T2 ${hms(r.t2_s) || "–"} · 🏃 ${hms(r.run_s) || "–"}</div>` : ""}</div>
    <div class="r">${r.total_s ? `<b class="num">${hms(r.total_s)}</b>` : r.date >= today() ? `σε ${daysBetween(today(), r.date)} ημ.` : ""}${r.rank_ag ? `<div class="s">AG ${r.rank_ag}${r.rank_overall ? " · Γεν. " + r.rank_overall : ""}${r.participants ? " / " + r.participants : ""}</div>` : ""}</div></div>`).join("") || `<div class="empty">—</div>`}</div>`;
}

function coachRaceForm(r = {}) {
  const isEdit = !!r.id;
  const dists = (s) => (RACE_DIST[s] || []).map((d) => `<option>${d}</option>`).join("");
  openSheet(isEdit ? "Αγώνας" : "Νέος αγώνας", `<form id="crf">
    ${!r.athlete_id ? `<div class="f"><label>Αθλητής</label><select name="athlete_id" required>${opts(Object.fromEntries((cache.team || []).filter((a) => !a.archived).map((a) => [a.id, fullName(a)])), null, "— επιλογή —")}</select></div>` : ""}
    <div class="f"><label>Αγώνας</label><input name="name" required value="${esc(r.name || "")}" list="rnames"><datalist id="rnames">${[...new Set((cache.raceNames || []))].map((n) => `<option>${esc(n)}</option>`).join("")}</datalist></div>
    <div class="frow"><div class="f"><label>Ημερομηνία</label><input type="date" name="date" required value="${r.date || ""}"></div><div class="f"><label>Τοποθεσία</label><input name="location" value="${esc(r.location || "")}"></div></div>
    <div class="frow"><div class="f"><label>Άθλημα</label><select name="sport" id="crs">${opts(RACE_SPORTS, r.sport || "triathlon")}</select></div><div class="f"><label>Απόσταση</label><input name="distance_type" list="crd" value="${esc(r.distance_type || "")}"><datalist id="crd">${dists(r.sport || "triathlon")}</datalist></div></div>
    <div class="frow"><div class="f"><label>Προτεραιότητα</label><select name="priority">${opts({ A: "A · κύριος στόχος", B: "B", C: "C · προπονητικός" }, r.priority || "B")}</select></div><div class="f"><label>Κατάσταση</label><select name="status">${opts({ planned: "Προγραμματισμένος", done: "Τερμάτισε", dnf: "DNF", dns: "DNS", dsq: "DSQ" }, r.status || "planned")}</select></div></div>
    <div class="f"><label>Στόχος</label><input name="goal" value="${esc(r.goal || "")}"></div>
    <h3 style="margin:16px 0 8px">Αποτέλεσμα <span class="muted" style="font-weight:500;font-size:13px">ω:λλ:δδ</span></h3>
    <div class="frow"><div class="f"><label>Σύνολο</label><input name="total_s" value="${hms(r.total_s)}"></div><div class="f"><label>🏊</label><input name="swim_s" value="${hms(r.swim_s)}"></div><div class="f"><label>T1</label><input name="t1_s" value="${hms(r.t1_s)}"></div><div class="f"><label>🚴</label><input name="bike_s" value="${hms(r.bike_s)}"></div><div class="f"><label>T2</label><input name="t2_s" value="${hms(r.t2_s)}"></div><div class="f"><label>🏃</label><input name="run_s" value="${hms(r.run_s)}"></div></div>
    <div class="frow"><div class="f"><label>Θέση AG</label><input type="number" name="rank_ag" value="${r.rank_ag ?? ""}"></div><div class="f"><label>Θέση φύλου</label><input type="number" name="rank_gender" value="${r.rank_gender ?? ""}"></div><div class="f"><label>Γενική</label><input type="number" name="rank_overall" value="${r.rank_overall ?? ""}"></div><div class="f"><label>Συμμετοχές</label><input type="number" name="participants" value="${r.participants ?? ""}"></div></div>
    <div class="f"><label>Συνθήκες</label><input name="conditions" value="${esc(r.conditions || "")}" placeholder="π.χ. 28°C, χωρίς wetsuit, δυνατός άνεμος"></div>
    <div class="f"><label>Debrief προπονητή</label><textarea name="debrief">${esc(r.debrief || "")}</textarea></div>
    <div class="btns"><button class="btn pri">Αποθήκευση</button>${isEdit ? `<button type="button" class="btn danger" id="delR">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    $("#crs", el).onchange = (e) => $("#crd", el).innerHTML = dists(e.target.value);
    $("#crf", el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      ["total_s", "swim_s", "t1_s", "bike_s", "t2_s", "run_s"].forEach((k) => d[k] = parseHms(d[k]));
      ["rank_ag", "rank_gender", "rank_overall", "participants"].forEach((k) => d[k] = num(d[k]));
      if (!d.total_s && d.swim_s && d.bike_s && d.run_s) d.total_s = ["swim_s", "t1_s", "bike_s", "t2_s", "run_s"].reduce((x, k) => x + (d[k] || 0), 0);
      if (d.total_s && d.status === "planned") d.status = "done";
      if (!d.athlete_id) d.athlete_id = r.athlete_id;
      const ath = (cache.team || []).find((x) => x.id === d.athlete_id); if (ath) d.age_group = ageGroup(ath, +String(d.date).slice(0, 4));
      if (isEdit) guard(await sb.from("athlete_races").update(d).eq("id", r.id)); else guard(await sb.from("athlete_races").insert(d));
      closeSheet(); toast("✓ Αποθηκεύτηκε"); route();
    };
    $("#delR", el) && ($("#delR", el).onclick = async () => { if (!confirm("Διαγραφή αγώνα;")) return; guard(await sb.from("athlete_races").delete().eq("id", r.id)); closeSheet(); route(); });
  });
}

async function athHealth(a, head, readonly = false) {
  const inj = guard(await sb.from("injuries").select("*").eq("athlete_id", a.id).order("start_date", { ascending: false }));
  const ST = { active: ["Ενεργός", "bad"], rehab: ["Αποκατάσταση", "warn"], resolved: ["Ξεπεράστηκε", "ok"] };
  main().innerHTML = head + `
    ${!a.consent_health && !readonly ? `<div class="note" style="margin-bottom:12px">⚠️ Δεν έχει καταγραφεί συγκατάθεση του αθλητή για στοιχεία υγείας. Πάρε τη συγκατάθεσή του και σημείωσέ τη στην «Επεξεργασία».</div>` : ""}
    ${readonly ? "" : `<div class="btns" style="margin-bottom:12px"><button class="btn acc" id="addI">+ Τραυματισμός / ενόχληση</button></div>`}
    <div class="list">${inj.map((x) => `<div class="row ${readonly ? "" : "click"}" ${readonly ? "" : `data-i="${x.id}"`}><div class="sport-ic" style="background:#fff5f5">🩹</div><div class="main"><div class="t">${esc(x.area)}${x.side ? " (" + esc({ L: "αριστερά", R: "δεξιά", both: "και τα δύο" }[x.side] || x.side) + ")" : ""} · ${esc(x.kind || "")} <span class="tag ${ST[x.status][1]}">${ST[x.status][0]}</span></div>
      <div class="s">${fmtDate(x.start_date)} → ${x.end_date ? fmtDate(x.end_date) + ` (${daysBetween(x.start_date, x.end_date)} ημ.)` : "σήμερα (" + daysAgo(x.start_date) + " ημ.)"}${x.severity ? " · σοβαρότητα " + x.severity + "/5" : ""}${(x.affects || []).length ? " · επηρεάζει: " + x.affects.map((s) => SPORTS[s]?.ic || s).join(" ") : ""}</div>${x.notes ? `<div class="s">${esc(x.notes)}</div>` : ""}</div></div>`).join("") || `<div class="empty">Κανένας τραυματισμός καταγεγραμμένος</div>`}</div>`;
  if (readonly) return;
  $("#addI").onclick = () => injuryForm({ athlete_id: a.id });
  $$("[data-i]").forEach((r) => r.onclick = () => injuryForm(inj.find((x) => x.id === r.dataset.i)));
}
function injuryForm(x = {}) {
  openSheet(x.id ? "Τραυματισμός" : "Νέος τραυματισμός / ενόχληση", `<form id="if">
    <div class="frow"><div class="f"><label>Περιοχή</label><input name="area" required list="areas" value="${esc(x.area || "")}"><datalist id="areas">${["Γόνατο", "Αχίλλειος", "Γάμπα", "Μηριαίοι", "Ισχίο", "Μέση", "Ώμος", "Αστράγαλος", "Πέλμα (fasciitis)", "Λαγονοκνημιαία ταινία", "Κνήμη (shin splints)"].map((o) => `<option>${o}</option>`).join("")}</datalist></div>
    <div class="f"><label>Πλευρά</label><select name="side">${opts({ L: "Αριστερά", R: "Δεξιά", both: "Και τα δύο" }, x.side, "—")}</select></div><div class="f"><label>Είδος</label><select name="kind">${opts({ "Τραυματισμός": "Τραυματισμός", "Ενόχληση": "Ενόχληση", "Ασθένεια": "Ασθένεια", "Πτώση": "Πτώση" }, x.kind || "Ενόχληση")}</select></div></div>
    <div class="frow"><div class="f"><label>Από</label><input type="date" name="start_date" value="${x.start_date || today()}"></div><div class="f"><label>Έως</label><input type="date" name="end_date" value="${x.end_date || ""}"></div><div class="f"><label>Σοβαρότητα 1-5</label><input type="number" min="1" max="5" name="severity" value="${x.severity ?? ""}"></div><div class="f"><label>Κατάσταση</label><select name="status">${opts({ active: "Ενεργός", rehab: "Αποκατάσταση", resolved: "Ξεπεράστηκε" }, x.status || "active")}</select></div></div>
    <div class="f"><label>Επηρεάζει</label><div class="btns">${["swim", "bike", "run"].map((s) => `<label class="check"><input type="checkbox" data-af="${s}" ${(x.affects || []).includes(s) ? "checked" : ""}> ${SPORTS[s].ic} ${SPORTS[s].n}</label>`).join("")}</div></div>
    <div class="f"><label>Σημειώσεις (διάγνωση, φυσικοθεραπεία, οδηγίες επιστροφής)</label><textarea name="notes">${esc(x.notes || "")}</textarea></div>
    <div class="btns"><button class="btn pri">Αποθήκευση</button>${x.id ? `<button type="button" class="btn danger" id="delI">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    $("#if", el).onsubmit = async (e) => { e.preventDefault(); const d = formData(e.target); d.severity = num(d.severity); d.affects = $$("[data-af]", el).filter((c) => c.checked).map((c) => c.dataset.af); if (d.status === "resolved" && !d.end_date) d.end_date = today();
      if (x.id) guard(await sb.from("injuries").update(d).eq("id", x.id)); else guard(await sb.from("injuries").insert({ ...d, athlete_id: x.athlete_id })); closeSheet(); route(); };
    $("#delI", el) && ($("#delI", el).onclick = async () => { if (!confirm("Διαγραφή;")) return; guard(await sb.from("injuries").delete().eq("id", x.id)); closeSheet(); route(); });
  });
}

// ------------------------------------------------------------ ημερολόγιο επιδόσεων
const DIARY_KINDS = { session: ["🔑", "Προπόνηση-κλειδί"], wellness: ["💤", "Ευεξία"], note: ["📝", "Σημείωση"], comm: ["💬", "Επικοινωνία"] };
async function athDiary(a, head) {
  const days = cache.diaryDays || 90, from = iso(new Date(Date.now() - days * 86400000));
  const [entries, tests, races, inj] = await Promise.all([
    sb.from("diary_entries").select("*").eq("athlete_id", a.id).gte("date", from).then(guard),
    sb.from("tests").select("*").eq("athlete_id", a.id).gte("date", from).then(guard),
    sb.from("athlete_races").select("*").eq("athlete_id", a.id).gte("date", from).lte("date", today()).then(guard),
    sb.from("injuries").select("*").eq("athlete_id", a.id).then(guard),
  ]);
  let pit = [];
  if (a.user_id) { try { const [gs, ms] = await Promise.all([sb.from("gym_sessions").select("id,date,title,duration_min,rpe").eq("user_id", a.user_id).gte("date", from), sb.from("metrics").select("date,kind,value").eq("user_id", a.user_id).gte("date", from)]); pit = [...(gs.data || []).map((x) => ({ t: "gym", date: x.date, x })), ...(ms.data || []).map((x) => ({ t: "metric", date: x.date, x }))]; } catch (_) {} }
  const f = cache.diaryF || "all";
  const items = [
    ...entries.map((x) => ({ t: "entry", k: x.kind, date: x.date, x })),
    ...tests.map((x) => ({ t: "test", k: "test", date: x.date, x })),
    ...races.map((x) => ({ t: "race", k: "race", date: x.date, x })),
    ...inj.filter((x) => x.start_date >= from).map((x) => ({ t: "inj", k: "health", date: x.start_date, x })),
    ...inj.filter((x) => x.end_date && x.end_date >= from).map((x) => ({ t: "injend", k: "health", date: x.end_date, x })),
    ...pit.map((p) => ({ ...p, k: "pitbox" })),
  ].filter((i) => f === "all" || i.k === f || (f === "entry" && i.t === "entry")).sort((p, q) => q.date.localeCompare(p.date));
  const byDay = {}; items.forEach((i) => (byDay[i.date] = byDay[i.date] || []).push(i));
  const scale = (n, v, inv) => v ? `<span class="pill p${inv ? 6 - v : v}">${n} ${v}</span>` : "";
  const render = (i) => {
    if (i.t === "entry") { const x = i.x, [ic, kn] = DIARY_KINDS[x.kind] || ["•", ""]; const meta = [x.sport && SPORTS[x.sport]?.ic, x.duration_min && x.duration_min + "′", x.distance_km && n1(x.distance_km) + " km", x.avg_hr && "♥ " + x.avg_hr, x.avg_power && x.avg_power + " W", x.pace && x.pace, x.rpe && "RPE " + x.rpe].filter(Boolean).join(" · ");
      return `<div class="tl-item click" data-de="${x.id}" style="cursor:pointer"><div class="tl-ic" style="background:#f1f3ef">${ic}</div><div><b>${esc(x.title || kn)}</b> ${x.private ? `<span class="lock">🔒</span>` : `<span class="tag" title="Το βλέπει ο αθλητής">κοινό</span>`}<div class="s muted" style="font-size:12.5px">${meta}</div>
        ${x.kind === "wellness" ? `<div style="margin-top:3px">${scale("Ύπνος", x.sleep)} ${scale("Κόπωση", x.fatigue, true)} ${scale("Μυϊκός πόνος", x.soreness, true)} ${scale("Διάθεση", x.mood)}</div>` : ""}${x.body ? `<div style="font-size:13.5px;margin-top:3px">${esc(x.body).replace(/\n/g, "<br>")}</div>` : ""}</div></div>`; }
    if (i.t === "test") return `<div class="tl-item"><div class="tl-ic" style="background:#f3f0ff">🧪</div><div><b>${esc(PROTOCOLS[i.x.protocol]?.n || i.x.protocol)}</b><div style="font-size:13.5px">${resultSummary(i.x)}</div></div></div>`;
    if (i.t === "race") return `<div class="tl-item"><div class="tl-ic" style="background:#fff4e6">🏁</div><div><b>${esc(i.x.name)}</b> <span class="tag ${i.x.priority}">${i.x.priority}</span><div style="font-size:13.5px">${i.x.total_s ? `<b class="num">${hms(i.x.total_s)}</b>` : esc(i.x.status)}${i.x.rank_ag ? " · AG " + i.x.rank_ag : ""}</div></div></div>`;
    if (i.t === "inj") return `<div class="tl-item"><div class="tl-ic" style="background:#fff5f5">🩹</div><div><b>Αρχή: ${esc(i.x.area)}</b> <span class="muted">${esc(i.x.kind || "")}</span></div></div>`;
    if (i.t === "injend") return `<div class="tl-item"><div class="tl-ic" style="background:#ebfbee">✅</div><div><b>Επιστροφή: ${esc(i.x.area)}</b></div></div>`;
    if (i.t === "gym") return `<div class="tl-item"><div class="tl-ic" style="background:#f3f0ff">🏋️</div><div><b>${esc(i.x.title || "Γυμναστήριο")}</b> <span class="tag">Pitbox</span><div class="s muted" style="font-size:12.5px">${i.x.duration_min ? i.x.duration_min + "′" : ""}${i.x.rpe ? " · RPE " + i.x.rpe : ""}</div></div></div>`;
    if (i.t === "metric") return `<div class="tl-item"><div class="tl-ic" style="background:#f1f3ef">📏</div><div>${esc(METRICS[i.x.kind]?.n || i.x.kind)}: <b class="num">${n1(i.x.value)}</b> ${esc(METRICS[i.x.kind]?.u || "")} <span class="tag">Pitbox</span></div></div>`;
    return "";
  };
  main().innerHTML = head + `
    <div class="chips">${[["all", "Όλα"], ["session", "🔑 Προπονήσεις"], ["wellness", "💤 Ευεξία"], ["note", "📝 Σημειώσεις"], ["comm", "💬 Επικοινωνία"], ["test", "🧪 Τεστ"], ["race", "🏁 Αγώνες"], ["health", "🩹 Υγεία"], ...(a.user_id ? [["pitbox", "Pitbox"]] : [])].map(([k, n]) => `<button class="chip ${f === k ? "on" : ""}" data-df="${k}">${n}</button>`).join("")}</div>
    <div class="card">${Object.entries(byDay).map(([d, l]) => `<div class="tl-day"><div class="tl-date">${fmtDay(d)}</div><div>${l.map(render).join("")}</div></div>`).join("") || `<div class="empty">Τίποτα τις τελευταίες ${days} ημέρες. Πάτα «+ Ημερολόγιο» για προπόνηση-κλειδί, ευεξία ή σημείωση.</div>`}</div>
    <div class="btns" style="margin-top:10px"><button class="btn sm" id="more">Εμφάνιση ${days < 365 ? "τελευταίου έτους" : "2 ετών"}</button></div>`;
  $$("[data-df]").forEach((b) => b.onclick = () => { cache.diaryF = b.dataset.df; route(); });
  $("#more").onclick = () => { cache.diaryDays = days < 365 ? 365 : 730; route(); };
  $$("[data-de]").forEach((r) => r.onclick = () => diaryForm(entries.find((x) => x.id === r.dataset.de)));
}
function diaryForm(x = {}) {
  const kind = x.kind || cache.lastDiaryKind || "session";
  openSheet(x.id ? "Εγγραφή ημερολογίου" : "Νέα εγγραφή ημερολογίου", `<form id="df">
    ${!x.athlete_id ? `<div class="f"><label>Αθλητής</label><select name="athlete_id" required>${opts(Object.fromEntries((cache.team || []).filter((a) => !a.archived).map((a) => [a.id, fullName(a)])), null, "— επιλογή —")}</select></div>` : ""}
    <div class="chips" id="dk">${Object.entries(DIARY_KINDS).map(([k, [ic, n]]) => `<button type="button" class="chip ${k === kind ? "on" : ""}" data-k="${k}">${ic} ${n}</button>`).join("")}</div><input type="hidden" name="kind" value="${kind}">
    <div class="frow"><div class="f"><label>Ημερομηνία</label><input type="date" name="date" value="${x.date || today()}"></div><div class="f" data-for="session note comm"><label>Τίτλος</label><input name="title" value="${esc(x.title || "")}" placeholder="π.χ. 3×10′ στο κατώφλι"></div></div>
    <div data-for="session"><div class="frow"><div class="f"><label>Άθλημα</label><select name="sport">${opts({ swim: "🏊 Κολύμβηση", bike: "🚴 Ποδήλατο", run: "🏃 Τρέξιμο", brick: "🧱 Brick", gym: "🏋️ Δύναμη", other: "Άλλο" }, x.sport, "—")}</select></div><div class="f"><label>Διάρκεια (′)</label><input name="duration_min" inputmode="numeric" value="${x.duration_min ?? ""}"></div><div class="f"><label>Απόσταση (km)</label><input name="distance_km" inputmode="decimal" value="${x.distance_km ?? ""}"></div></div>
      <div class="frow"><div class="f"><label>Μέσοι παλμοί</label><input name="avg_hr" inputmode="numeric" value="${x.avg_hr ?? ""}"></div><div class="f"><label>Μέση ισχύς (W)</label><input name="avg_power" inputmode="numeric" value="${x.avg_power ?? ""}"></div><div class="f"><label>Ρυθμός</label><input name="pace" value="${esc(x.pace || "")}" placeholder="4:15/km ή 1:32/100m"></div><div class="f"><label>RPE (1-10)</label><input name="rpe" inputmode="decimal" value="${x.rpe ?? ""}"></div></div></div>
    <div data-for="wellness"><p class="muted" style="margin:0 0 6px;font-size:13px">1 = πολύ κακό · 5 = εξαιρετικό (για κόπωση/πόνο: 1 = καθόλου, 5 = πολύ)</p><div class="frow">${[["sleep", "Ύπνος"], ["fatigue", "Κόπωση"], ["soreness", "Μυϊκός πόνος"], ["mood", "Διάθεση"]].map(([k, n]) => `<div class="f"><label>${n}</label><select name="${k}">${opts({ 1: "1", 2: "2", 3: "3", 4: "4", 5: "5" }, x[k], "—")}</select></div>`).join("")}</div></div>
    <div class="f"><label>Σχόλια</label><textarea name="body" placeholder="Πώς πήγε, splits, αίσθηση, τι αλλάζουμε">${esc(x.body || "")}</textarea></div>
    <label class="check"><input type="checkbox" name="shared" ${x.private === false ? "checked" : ""}> Κοινό με τον αθλητή <span class="muted">(αλλιώς το βλέπεις μόνο εσύ)</span></label>
    <div class="btns" style="margin-top:8px"><button class="btn pri">Αποθήκευση</button>${x.id ? `<button type="button" class="btn danger" id="delD">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    const show = () => { const k = $("[name=kind]", el).value; $$("[data-for]", el).forEach((b) => b.style.display = b.dataset.for.split(" ").includes(k) ? "" : "none"); };
    $$("#dk .chip", el).forEach((b) => b.onclick = () => { $$("#dk .chip", el).forEach((c) => c.classList.remove("on")); b.classList.add("on"); $("[name=kind]", el).value = b.dataset.k; show(); });
    show();
    $("#df", el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target); d.private = !d.shared; delete d.shared;
      ["duration_min", "distance_km", "avg_hr", "avg_power", "rpe", "sleep", "fatigue", "soreness", "mood"].forEach((k) => d[k] = num(d[k]));
      cache.lastDiaryKind = d.kind; if (!d.athlete_id) d.athlete_id = x.athlete_id;
      if (x.id) guard(await sb.from("diary_entries").update(d).eq("id", x.id)); else guard(await sb.from("diary_entries").insert(d));
      closeSheet(); toast("✓ Αποθηκεύτηκε"); if (!location.hash.includes("/diary") && d.athlete_id) location.hash = `#/ath/${d.athlete_id}/diary`; else route();
    };
    $("#delD", el) && ($("#delD", el).onclick = async () => { if (!confirm("Διαγραφή;")) return; guard(await sb.from("diary_entries").delete().eq("id", x.id)); closeSheet(); route(); });
  });
}

// ============================================================ ΤΕΣΤ
function protoOptions(sel) {
  const g = {}; Object.entries(PROTOCOLS).filter(([k, p]) => !p.archived || k === sel).forEach(([k, p]) => (g[p.sport] = g[p.sport] || []).push([k, p]));
  return Object.entries(g).map(([s, l]) => `<optgroup label="${SPORT_N[s] || s}">${l.map(([k, p]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${p.custom ? "★ " : ""}${esc(p.n)}</option>`).join("")}</optgroup>`).join("");
}
function fieldInput(f, val) {
  const [k, n, type, o] = f;
  if (type === "sel") return `<div class="f"><label>${n}</label><select name="${k}">${opts(o, val)}</select></div>`;
  if (type === "area") return `<div class="f" style="grid-column:1/-1"><label>${n}</label><textarea name="${k}" class="mono" style="min-height:140px" placeholder="φορτίο;παλμοί;γαλακτικό">${esc(val ?? "")}</textarea></div>`;
  return `<div class="f"><label>${n}</label><input name="${k}" value="${esc(val ?? "")}" ${type === "time" ? `placeholder="λλ:δδ ή δδ,δ"` : type === "num" ? `inputmode="decimal"` : ""}></div>`;
}
function testForm({ athlete_id, test, protocol }) {
  const t = test || {}; let proto = t.protocol || protocol || cache.lastProto || "css";
  const aid = t.athlete_id || athlete_id;
  openSheet(t.id ? "Τεστ" : "Νέο τεστ", `<form id="tf">
    ${!aid ? `<div class="f"><label>Αθλητής</label><select name="athlete_id" required>${opts(Object.fromEntries((cache.team || []).filter((a) => !a.archived).map((a) => [a.id, fullName(a)])), null, "— επιλογή —")}</select></div>` : ""}
    <div class="frow"><div class="f"><label>Πρωτόκολλο</label><select id="tp" ${t.id ? "disabled" : ""}>${protoOptions(proto)}</select></div><div class="f"><label>Ημερομηνία</label><input type="date" name="date" value="${t.date || today()}"></div></div>
    <p class="muted" id="tdesc" style="font-size:13px;margin:0 0 10px"></p>
    <div class="frow" id="tfields"></div>
    <div id="tres" class="note" style="margin:6px 0 12px;display:none"></div>
    <div class="f"><label>Συνθήκες</label><input name="conditions" value="${esc(t.conditions || "")}" placeholder="π.χ. πισίνα 25 m, trainer, πίστα, ζέστη"></div>
    <div class="f"><label>Σημειώσεις</label><input name="notes" value="${esc(t.notes || "")}"></div>
    <div class="btns"><button class="btn pri">Αποθήκευση</button>${t.id ? `<button type="button" class="btn danger" id="delT">Διαγραφή</button>` : ""}</div></form>`, (el) => {
    const draw = () => {
      const p = PROTOCOLS[proto]; $("#tdesc", el).textContent = p.desc || "";
      $("#tfields", el).innerHTML = p.fields.map((f) => fieldInput(f, t.protocol === proto ? (t.inputs || {})[f[0]] : f[2] === "sel" ? Object.keys(f[3])[0] : (proto === "custom" && f[0] === "label" ? t.label : ""))).join("");
      $$("#tfields input, #tfields select, #tfields textarea", el).forEach((i) => i.oninput = preview); preview();
    };
    const inputs = () => { const o = {}; $$("#tfields [name]", el).forEach((i) => o[i.name] = i.value); return o; };
    const preview = () => { const r = PROTOCOLS[proto].calc(inputs()); const box = $("#tres", el); if (!r) { box.style.display = "none"; return; } box.style.display = ""; box.innerHTML = "Αποτέλεσμα: " + resultSummary({ protocol: proto, results: r }); };
    $("#tp", el).onchange = (e) => { proto = e.target.value; draw(); };
    draw();
    $("#tf", el).onsubmit = async (e) => {
      e.preventDefault(); const inp = inputs(); const res = PROTOCOLS[proto].calc(inp);
      if (!res) return toast("Συμπλήρωσε τα πεδία του τεστ");
      const d = { date: $("[name=date]", el).value, conditions: $("[name=conditions]", el).value || null, notes: $("[name=notes]", el).value || null, sport: proto === "lactate" ? (inp.mode || "bike") : PROTOCOLS[proto].sport, protocol: proto, label: proto === "custom" ? inp.label : PROTOCOLS[proto].custom ? PROTOCOLS[proto].n : null, inputs: inp, results: res };
      if (proto === "lactate") d.sport = "lab";
      const athSel = $("[name=athlete_id]", el); const athlete = aid || athSel?.value;
      cache.lastProto = proto;
      if (t.id) guard(await sb.from("tests").update(d).eq("id", t.id)); else guard(await sb.from("tests").insert({ ...d, athlete_id: athlete }));
      closeSheet(); toast("✓ " + resultSummary({ protocol: proto, results: res }).replace(/<[^>]+>/g, "") + " · 📤 για αποστολή στον αθλητή", 4500);
      if (!t.id && !location.hash.includes(athlete)) location.hash = `#/ath/${athlete}/tests`; else route();
    };
    $("#delT", el) && ($("#delT", el).onclick = async () => { if (!confirm("Διαγραφή τεστ;")) return; guard(await sb.from("tests").delete().eq("id", t.id)); closeSheet(); route(); });
  });
}

async function cTests(tab = "due") {
  const ath = await loadTeam();
  const head = `<div class="page-head"><div><h1>Τεστ</h1><p class="sub" style="margin:0">Πρωτόκολλα, αυτόματες ζώνες, ομαδικά τεστ</p></div><div class="btns"><button class="btn" id="grpT">+ Ομαδικό τεστ</button><button class="btn acc" id="newT">+ Τεστ</button></div></div>`
    + tabs("tests", [["due", "Λήγουν"], ["recent", "Πρόσφατα"], ["protocols", "Πρωτόκολλα"]], tab);
  const tests = await fetchAll(() => sb.from("tests").select("*").eq("coach_id", me.id).order("date", { ascending: false }));
  const aById = Object.fromEntries(ath.map((a) => [a.id, a]));
  if (tab === "protocols") {
    const mine = Object.entries(PROTOCOLS).filter(([, p]) => p.custom && !p.archived);
    main().innerHTML = head + `<div class="page-head"><h2 style="margin:0">★ Δικά μου πρωτόκολλα</h2><button class="btn acc" id="newP">+ Δικό μου πρωτόκολλο</button></div>
      ${mine.length ? `<div class="grid g2" style="margin-bottom:8px">${mine.map(([k, p]) => `<div class="card"><div class="page-head" style="margin:0 0 6px"><b>★ ${esc(p.n)}</b><span class="tag">${SPORT_N[p.sport] || p.sport}</span></div>${p.desc ? `<p style="margin:0 0 8px;font-size:13.5px">${esc(p.desc)}</p>` : ""}<div class="muted" style="font-size:12.5px">Μετράς: ${p.measures.map((m) => esc(m.label) + (m.type === "time" ? " (χρόνος)" : m.unit ? " (" + esc(m.unit) + ")" : "") + (m.lower ? " ↓" : " ↑")).join(", ")}</div><div class="btns" style="margin-top:8px"><button class="btn sm" data-np="${k}">Νέο τεστ</button><button class="btn sm" data-ep="${p.def.id}">Επεξεργασία</button></div></div>`).join("")}</div>`
        : `<div class="card" style="margin-bottom:8px"><p style="margin:0">Φτιάξε δικά σου τεστ, π.χ. <i>«4×50 kick»</i>, <i>«Brick 20′ + 5 km»</i> ή <i>«Plank»</i>. Ορίζεις τι μετράς (χρόνος ή αριθμός με μονάδα) και αν το μικρότερο είναι καλύτερο. Εμφανίζονται στη λίστα πρωτοκόλλων με ★ και έχουν γράφημα προόδου.</p></div>`}
      <h2>Έτοιμα πρωτόκολλα</h2><div class="grid g2">${Object.entries(PROTOCOLS).filter(([, p]) => !p.custom).map(([k, p]) => `<div class="card"><div class="page-head" style="margin:0 0 6px"><b>${esc(p.n)}</b><span class="tag">${SPORT_N[p.sport]}</span></div><p style="margin:0 0 8px;font-size:13.5px">${esc(p.desc || "")}</p><div class="muted" style="font-size:12.5px">Πεδία: ${p.fields.map((f) => esc(f[1])).join(", ")}</div><button class="btn sm" style="margin-top:8px" data-np="${k}">Νέο τεστ</button></div>`).join("")}</div>
      <p class="muted" style="font-size:12.5px;margin-top:12px">Οι συντελεστές (95% για 20′, 75% για ramp, 90% για 2×8′, ρυθμοί VDOT, όρια 2/4 mmol/L) είναι οι καθιερωμένοι στην πράξη. Δεν ταιριάζουν σε κάθε αθλητή· κρίνε με το ημερολόγιό του.</p>`;
    $$("[data-np]").forEach((b) => b.onclick = () => testForm({ protocol: b.dataset.np }));
    $("#newP").onclick = () => protocolForm();
    $$("[data-ep]").forEach((b) => b.onclick = () => protocolForm(cache.cp.find((p) => p.id === b.dataset.ep)));
  } else if (tab === "recent") {
    main().innerHTML = head + `<div class="list">${tests.slice(0, 80).map((t) => `<div class="row click" data-t="${t.id}"><div class="sport-ic" style="background:${SPORTS[t.sport]?.hex || "#7048e8"}1a">${(SPORT_N[t.sport] || "🧪").split(" ")[0]}</div><div class="main"><div class="t">${esc(fullName(aById[t.athlete_id]) || "?")} · ${esc(PROTOCOLS[t.protocol]?.n || t.protocol)}</div><div class="s">${fmtDate(t.date)} · ${resultSummary(t)}</div></div></div>`).join("") || `<div class="empty">Κανένα τεστ</div>`}</div>`;
    $$("[data-t]").forEach((r) => r.onclick = () => testForm({ test: tests.find((t) => t.id === r.dataset.t) }));
  } else {
    const byA = {}; tests.forEach((t) => (byA[t.athlete_id] = byA[t.athlete_id] || []).push(t));
    const rows = []; ath.forEach((a) => { const l = sportLastTest(byA[a.id] || []); ["swim", "bike", "run"].forEach((s) => { const d = l[s] ? daysAgo(l[s]) : 9999; if (d > TEST_DUE_DAYS) rows.push({ a, s, d, last: l[s] }); }); });
    rows.sort((x, y) => y.d - x.d);
    main().innerHTML = head + `<p class="muted" style="margin-top:0">Αθλήματα χωρίς τεστ τις τελευταίες ${TEST_DUE_DAYS / 7} εβδομάδες.</p>
      <div class="list">${rows.map((r) => `<div class="row"><div class="sport-ic" style="background:${SPORTS[r.s].hex}1a">${SPORTS[r.s].ic}</div><div class="main"><div class="t"><a href="#/ath/${r.a.id}/tests">${esc(fullName(r.a))}</a> · ${SPORTS[r.s].n}</div><div class="s ${r.last ? "" : "due"}">${r.last ? `τελευταίο ${fmtDate(r.last)} (${r.d} ημ.)` : "κανένα τεστ"}</div></div><button class="btn sm" data-a="${r.a.id}" data-s="${r.s}">+ Τεστ</button></div>`).join("") || `<div class="empty">✓ Όλοι οι αθλητές έχουν πρόσφατα τεστ</div>`}</div>`;
    $$("[data-a]").forEach((b) => b.onclick = () => testForm({ athlete_id: b.dataset.a, protocol: { swim: "css", bike: "ftp20", run: "run30" }[b.dataset.s] }));
  }
  $("#newT").onclick = () => testForm({});
  $("#grpT").onclick = () => groupTestForm();
}

function protocolForm(p = null) {
  const rows = (p?.measures || [{ key: "m1", label: "Χρόνος", type: "time", unit: "", lower: true }]).map((m) => ({ ...m }));
  openSheet(p ? "Επεξεργασία πρωτοκόλλου" : "Δικό μου πρωτόκολλο", `<form id="pf2">
    <div class="frow"><div class="f"><label>Όνομα τεστ</label><input name="name" required value="${esc(p?.name || "")}" placeholder="π.χ. 4×50 kick, Brick 20′ + 5 km"></div><div class="f"><label>Άθλημα</label><select name="sport">${opts({ swim: "🏊 Κολύμβηση", bike: "🚴 Ποδήλατο", run: "🏃 Τρέξιμο", lab: "🧪 Εργαστήριο", body: "⚖️ Σώμα", other: "📋 Άλλο" }, p?.sport || "other")}</select></div></div>
    <div class="f"><label>Πρωτόκολλο / οδηγίες</label><textarea name="description" placeholder="π.χ. 4×50 μόνο πόδια με σανίδα, 20″ διάλειμμα· καταγράφεται ο μέσος χρόνος">${esc(p?.description || "")}</textarea></div>
    <div class="lbl2" style="margin:6px 0">Τι μετράς <span class="muted" style="font-weight:500">(η πρώτη γραμμή είναι η κύρια μέτρηση, με γράφημα προόδου)</span></div>
    <div id="mrows"></div>
    <button type="button" class="btn sm" id="addM2">+ Μέτρηση</button>
    <div class="btns" style="margin-top:14px"><button class="btn pri">Αποθήκευση</button>${p ? `<button type="button" class="btn danger" id="arcP">Απόσυρση</button>` : ""}</div></form>`, (el) => {
    const draw = () => {
      $("#mrows", el).innerHTML = rows.map((m, i) => `<div class="frow" style="align-items:end;border:1px solid var(--line);border-radius:10px;padding:8px;margin-bottom:8px">
        <div class="f" style="margin:0"><label>Μέτρηση</label><input data-i="${i}" data-k="label" value="${esc(m.label)}" placeholder="π.χ. Χρόνος, Ισχύς, Επαναλήψεις"></div>
        <div class="f" style="margin:0"><label>Τύπος</label><select data-i="${i}" data-k="type">${opts({ time: "Χρόνος (λλ:δδ)", number: "Αριθμός" }, m.type)}</select></div>
        <div class="f" style="margin:0"><label>Μονάδα</label><input data-i="${i}" data-k="unit" value="${esc(m.unit || "")}" placeholder="W, m, bpm, φορές" ${m.type === "time" ? "disabled" : ""}></div>
        <label class="check" style="margin:0 0 8px"><input type="checkbox" data-i="${i}" data-k="lower" ${m.lower ? "checked" : ""}> μικρότερο = καλύτερο</label>
        ${rows.length > 1 ? `<button type="button" class="icon" data-rm="${i}" style="margin-bottom:6px">✕</button>` : ""}</div>`).join("");
      $$("[data-k]", el).forEach((inp) => inp.oninput = inp.onchange = () => { const m = rows[inp.dataset.i]; m[inp.dataset.k] = inp.type === "checkbox" ? inp.checked : inp.value; if (inp.dataset.k === "type") { if (inp.value === "time") m.lower = true; draw(); } });
      $$("[data-rm]", el).forEach((b) => b.onclick = () => { rows.splice(+b.dataset.rm, 1); draw(); });
    };
    $("#addM2", el).onclick = () => { const used = rows.map((m) => +String(m.key).slice(1)); rows.push({ key: "m" + (Math.max(0, ...used) + 1), label: "", type: "number", unit: "", lower: false }); draw(); };
    draw();
    $("#pf2", el).onsubmit = async (e) => {
      e.preventDefault();
      const d = { name: $("[name=name]", el).value.trim(), sport: $("[name=sport]", el).value, description: $("[name=description]", el).value || null, measures: rows.filter((m) => String(m.label).trim()).map((m) => ({ key: m.key, label: String(m.label).trim(), type: m.type, unit: m.type === "time" ? "" : (m.unit || ""), lower: !!m.lower })) };
      if (!d.measures.length) return toast("Πρόσθεσε τουλάχιστον μία μέτρηση");
      if (p) guard(await sb.from("test_protocols").update(d).eq("id", p.id)); else guard(await sb.from("test_protocols").insert(d));
      await loadProtocols(true); closeSheet(); toast("✓ Αποθηκεύτηκε"); route();
    };
    $("#arcP", el) && ($("#arcP", el).onclick = async () => { if (!confirm("Απόσυρση πρωτοκόλλου; Τα τεστ που έχουν γίνει μένουν, απλώς δεν θα εμφανίζεται για νέα τεστ.")) return; guard(await sb.from("test_protocols").update({ archived: true }).eq("id", p.id)); await loadProtocols(true); closeSheet(); route(); });
  });
}

function groupTestForm() {
  let proto = cache.lastProto && cache.lastProto !== "lactate" ? cache.lastProto : "css";
  const ath = (cache.team || []).filter((a) => !a.archived);
  openSheet("Ομαδικό τεστ", `<form id="gtf">
    <div class="frow"><div class="f"><label>Πρωτόκολλο</label><select id="gtp">${protoOptions(proto).replace(/<option value="lactate"[^<]*<\/option>/, "")}</select></div><div class="f"><label>Ημερομηνία</label><input type="date" name="date" value="${today()}"></div><div class="f"><label>Συνθήκες</label><input name="conditions" placeholder="π.χ. πισίνα 50 m"></div></div>
    <div class="chips" style="margin:6px 0"><button type="button" class="chip" id="allA">Επιλογή όλων</button>${allGroups().map((g) => `<button type="button" class="chip" data-gg="${esc(g)}">${esc(g)}</button>`).join("")}</div>
    <div class="tblwrap"><table class="t" id="gtt"></table></div>
    <div class="btns" style="margin-top:12px"><button class="btn pri">Αποθήκευση όσων συμπληρώθηκαν</button></div></form>`, (el) => {
    const sel = new Set();
    const draw = () => {
      const p = PROTOCOLS[proto];
      $("#gtt", el).innerHTML = `<thead><tr><th></th><th>Αθλητής</th>${p.fields.map((f) => `<th>${esc(f[1])}</th>`).join("")}<th>Αποτέλεσμα</th></tr></thead><tbody>${ath.map((a) => `<tr data-row="${a.id}"><td><input type="checkbox" data-sel="${a.id}" ${sel.has(a.id) ? "checked" : ""}></td><td style="white-space:nowrap">${esc(fullName(a))}</td>${p.fields.map((f) => `<td>${f[2] === "sel" ? `<select data-f="${f[0]}">${opts(f[3])}</select>` : `<input data-f="${f[0]}" style="min-width:90px" ${f[2] === "time" ? `placeholder="λλ:δδ"` : ""}>`}</td>`).join("")}<td class="res" style="font-size:12.5px"></td></tr>`).join("")}</tbody>`;
      $$("[data-row]", el).forEach((tr) => { const upd = () => { const o = {}; $$("[data-f]", tr).forEach((i) => o[i.dataset.f] = i.value); const r = p.calc(o); $(".res", tr).innerHTML = r ? resultSummary({ protocol: proto, results: r }) : ""; if (r) { sel.add(tr.dataset.row); $("[data-sel]", tr).checked = true; } }; $$("[data-f]", tr).forEach((i) => i.oninput = upd); });
      $$("[data-sel]", el).forEach((c) => c.onchange = () => c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel));
    };
    $("#gtp", el).onchange = (e) => { proto = e.target.value; draw(); };
    $("#allA", el).onclick = () => { ath.forEach((a) => sel.add(a.id)); draw(); };
    $$("[data-gg]", el).forEach((b) => b.onclick = () => { ath.filter((a) => (a.groups || []).includes(b.dataset.gg)).forEach((a) => sel.add(a.id)); draw(); });
    draw();
    $("#gtf", el).onsubmit = async (e) => {
      e.preventDefault(); const p = PROTOCOLS[proto], date = $("[name=date]", el).value, cond = $("[name=conditions]", el).value || null;
      const rows = $$("[data-row]", el).filter((tr) => sel.has(tr.dataset.row)).map((tr) => { const o = {}; $$("[data-f]", tr).forEach((i) => o[i.dataset.f] = i.value); return { athlete_id: tr.dataset.row, date, conditions: cond, sport: p.sport, protocol: proto, label: proto === "custom" ? o.label : p.custom ? p.n : null, inputs: o, results: p.calc(o) }; }).filter((r) => r.results);
      if (!rows.length) return toast("Συμπλήρωσε τουλάχιστον έναν αθλητή");
      guard(await sb.from("tests").insert(rows)); cache.lastProto = proto; closeSheet(); toast(`✓ ${rows.length} τεστ αποθηκεύτηκαν`); location.hash = "#/tests/recent"; route();
    };
  });
}

// ============================================================ ΑΓΩΝΕΣ ΟΜΑΔΑΣ
async function cTeamRaces(tab = "upcoming") {
  const ath = await loadTeam(true);
  const races = await fetchAll(() => sb.from("athlete_races").select("*").eq("coach_id", me.id).order("date"));
  cache.raceNames = races.map((r) => r.name);
  const aById = Object.fromEntries(ath.map((a) => [a.id, a]));
  const head = `<div class="page-head"><div><h1>Αγώνες ομάδας</h1><p class="sub" style="margin:0">Ημερολόγιο συμμετοχών και αποτελέσματα</p></div><div class="btns"><button class="btn" id="one">+ Αγώνας αθλητή</button><button class="btn acc" id="batch">+ Αγώνας για πολλούς</button></div></div>`
    + tabs("teamraces", [["upcoming", "Επερχόμενοι"], ["results", "Αποτελέσματα"]], tab);
  if (tab === "results") {
    const done = races.filter((r) => r.date <= today() && r.status !== "planned").reverse();
    const g = {}; done.forEach((r) => { const k = r.date + "|" + r.name + "|" + (r.distance_type || ""); (g[k] = g[k] || []).push(r); });
    main().innerHTML = head + (Object.entries(g).map(([k, l]) => { const r0 = l[0]; l.sort((x, y) => (x.total_s || 1e9) - (y.total_s || 1e9));
      return `<h2>${esc(r0.name)} <span class="muted" style="font-weight:500;font-size:14px">· ${fmtDate(r0.date)} · ${esc(r0.distance_type || RACE_SPORTS[r0.sport] || "")}</span></h2>
      <div class="tblwrap"><table class="t"><thead><tr><th>Αθλητής</th><th class="n">Σύνολο</th><th class="n">🏊</th><th class="n">T1</th><th class="n">🚴</th><th class="n">T2</th><th class="n">🏃</th><th class="n">AG</th><th class="n">Γεν.</th></tr></thead><tbody>
      ${l.map((r) => `<tr class="click" data-r="${r.id}"><td>${esc(fullName(aById[r.athlete_id]) || "?")} <span class="muted" style="font-size:12px">${esc(r.age_group || "")}</span> ${r.status !== "done" ? `<span class="tag bad">${r.status.toUpperCase()}</span>` : ""}</td><td class="n"><b>${hms(r.total_s) || "–"}</b></td><td class="n">${hms(r.swim_s) || "–"}</td><td class="n">${hms(r.t1_s) || "–"}</td><td class="n">${hms(r.bike_s) || "–"}</td><td class="n">${hms(r.t2_s) || "–"}</td><td class="n">${hms(r.run_s) || "–"}</td><td class="n">${r.rank_ag || "–"}</td><td class="n">${r.rank_overall || "–"}${r.participants ? "/" + r.participants : ""}</td></tr>`).join("")}</tbody></table></div>`; }).join("") || `<div class="card empty">Κανένα αποτέλεσμα ακόμα</div>`);
    $$("[data-r]").forEach((x) => x.onclick = () => coachRaceForm(races.find((r) => r.id === x.dataset.r)));
  } else {
    const up = races.filter((r) => r.date >= today());
    const months = {}; up.forEach((r) => (months[r.date.slice(0, 7)] = months[r.date.slice(0, 7)] || []).push(r));
    main().innerHTML = head + (Object.entries(months).map(([m, l]) => `<h2>${new Date(m + "-01").toLocaleDateString("el-GR", { month: "long", year: "numeric" })} <span class="muted" style="font-size:14px">· ${l.length} συμμετοχές</span></h2>${racesByDate(l)}`).join("") || `<div class="card empty">Δεν υπάρχουν προγραμματισμένοι αγώνες. Πάτα «+ Αγώνας για πολλούς» για να δηλώσεις συμμετοχές.</div>`);
  }
  $("#one").onclick = () => coachRaceForm({});
  $("#batch").onclick = () => batchRaceForm();
}
function batchRaceForm() {
  const ath = (cache.team || []).filter((a) => !a.archived);
  const dists = (s) => (RACE_DIST[s] || []).map((d) => `<option>${d}</option>`).join("");
  openSheet("Αγώνας για πολλούς αθλητές", `<form id="brf">
    <div class="frow"><div class="f"><label>Αγώνας</label><input name="name" required list="rn2"><datalist id="rn2">${[...new Set(cache.raceNames || [])].map((n) => `<option>${esc(n)}</option>`).join("")}</datalist></div><div class="f"><label>Ημερομηνία</label><input type="date" name="date" required></div></div>
    <div class="frow"><div class="f"><label>Τοποθεσία</label><input name="location"></div><div class="f"><label>Άθλημα</label><select name="sport" id="brs">${opts(RACE_SPORTS, "triathlon")}</select></div><div class="f"><label>Απόσταση</label><input name="distance_type" list="brd"><datalist id="brd">${dists("triathlon")}</datalist></div><div class="f"><label>Συνθήκες</label><input name="conditions"></div></div>
    <p class="muted" style="font-size:13px">Για δήλωση συμμετοχής άφησε κενούς τους χρόνους. Για αποτελέσματα συμπλήρωσε ω:λλ:δδ.</p>
    <div class="tblwrap"><table class="t"><thead><tr><th></th><th>Αθλητής</th><th>Πρ.</th><th>Κατ.</th><th>Σύνολο</th><th>🏊</th><th>T1</th><th>🚴</th><th>T2</th><th>🏃</th><th>AG</th><th>Γεν.</th></tr></thead><tbody>
    ${ath.map((a) => `<tr data-row="${a.id}"><td><input type="checkbox" data-sel></td><td style="white-space:nowrap">${esc(fullName(a))}</td><td><select data-f="priority" style="width:56px">${opts({ A: "A", B: "B", C: "C" }, "B")}</select></td><td><select data-f="status" style="width:84px">${opts({ planned: "Προγρ.", done: "OK", dnf: "DNF", dns: "DNS", dsq: "DSQ" }, "planned")}</select></td>${["total_s", "swim_s", "t1_s", "bike_s", "t2_s", "run_s"].map((k) => `<td><input data-f="${k}" style="width:78px" placeholder="–"></td>`).join("")}<td><input data-f="rank_ag" style="width:52px"></td><td><input data-f="rank_overall" style="width:58px"></td></tr>`).join("")}
    </tbody></table></div>
    <div class="btns" style="margin-top:12px"><button class="btn pri">Αποθήκευση</button></div></form>`, (el) => {
    $("#brs", el).onchange = (e) => $("#brd", el).innerHTML = dists(e.target.value);
    $$("[data-row] input[data-f], [data-row] select[data-f]", el).forEach((i) => i.addEventListener("input", () => { i.closest("tr").querySelector("[data-sel]").checked = true; if (i.dataset.f.endsWith("_s") && i.value) { const st = i.closest("tr").querySelector('[data-f="status"]'); if (st.value === "planned") st.value = "done"; } }));
    $("#brf", el).onsubmit = async (e) => {
      e.preventDefault(); const base = formData(e.target); delete base.undefined;
      const rows = $$("[data-row]", el).filter((tr) => $("[data-sel]", tr).checked).map((tr) => {
        const o = { ...base, athlete_id: tr.dataset.row }; $$("[data-f]", tr).forEach((i) => o[i.dataset.f] = i.value || null);
        ["total_s", "swim_s", "t1_s", "bike_s", "t2_s", "run_s"].forEach((k) => o[k] = parseHms(o[k])); ["rank_ag", "rank_overall"].forEach((k) => o[k] = num(o[k]));
        if (!o.total_s && o.swim_s && o.bike_s && o.run_s) o.total_s = ["swim_s", "t1_s", "bike_s", "t2_s", "run_s"].reduce((x, k) => x + (o[k] || 0), 0);
        const a = ath.find((x) => x.id === o.athlete_id); o.age_group = ageGroup(a, +String(o.date).slice(0, 4)); return o;
      });
      if (!rows.length) return toast("Επίλεξε τουλάχιστον έναν αθλητή");
      guard(await sb.from("athlete_races").insert(rows)); closeSheet(); toast(`✓ ${rows.length} συμμετοχές`); route();
    };
  });
}

// ============================================================ ΑΝΑΛΥΣΗ
async function cAnalysis(tab = "compare") {
  const ath = await loadTeam();
  const head = `<div class="page-head"><div><h1>Ανάλυση</h1><p class="sub" style="margin:0">Σύγκριση αθλητών, αγώνων και προόδου</p></div></div>`
    + tabs("analysis", [["compare", "Σύγκριση αθλητών"], ["races", "Αγώνες"], ["progress", "Πρόοδος 12 μηνών"]], tab);
  const g = cache.anGroup || "all"; const shown = ath.filter((a) => g === "all" || (a.groups || []).includes(g));
  const chips = allGroups().length ? `<div class="chips">${[["all", "Όλοι"], ...allGroups().map((x) => [x, x])].map(([k, n]) => `<button class="chip ${g === k ? "on" : ""}" data-g="${esc(k)}">${esc(n)}</button>`).join("")}</div>` : "";
  const tests = await fetchAll(() => sb.from("tests").select("athlete_id,date,protocol,results").eq("coach_id", me.id));
  const byA = {}; tests.forEach((t) => (byA[t.athlete_id] = byA[t.athlete_id] || []).push(t));
  if (tab === "compare") {
    const cols = [["css_s", "CSS /100m"], ["ftp", "FTP W"], ["wkg", "W/kg"], ["run_thr_s", "Κατώφλι /km"], ["vdot", "VDOT"], ["lthr_bike", "LTHR ποδ."], ["lthr_run", "LTHR τρ."], ["weight", "Βάρος"]];
    const rows = shown.map((a) => { const m = latestMetrics(byA[a.id] || []); const w = m.weight?.v || a.weight_kg; const o = { a }; cols.forEach(([k]) => o[k] = m[k] ? m[k] : null); if (m.ftp && w) o.wkg = { v: m.ftp.v / w, date: m.ftp.date }; return o; });
    const sk = cache.anSort || "css_s", low = ["css_s", "run_thr_s", "weight"].includes(sk);
    rows.sort((x, y) => (x[sk] ? x[sk].v : low ? 1e9 : -1e9) - (y[sk] ? y[sk].v : low ? 1e9 : -1e9)); if (!low) rows.reverse();
    const fm = (k, m) => !m ? `<span class="muted">–</span>` : `<span class="${daysAgo(m.date) > TEST_DUE_DAYS ? "due" : ""}" title="${fmtDate(m.date)}">${k === "wkg" ? n1(m.v) : TM[k].f(m.v)}</span>`;
    main().innerHTML = head + chips + `<div class="tblwrap"><table class="t"><thead><tr><th>#</th><th>Αθλητής</th>${cols.map(([k, n]) => `<th class="n" style="cursor:pointer;${sk === k ? "color:var(--ink)" : ""}" data-sk="${k}">${n}${sk === k ? " ▾" : ""}</th>`).join("")}</tr></thead><tbody>
      ${rows.map((r, i) => `<tr class="click" onclick="location.hash='#/ath/${r.a.id}/zones'"><td class="muted">${i + 1}</td><td><b>${esc(fullName(r.a))}</b> <span class="muted" style="font-size:12px">${esc(ageGroup(r.a))}</span></td>${cols.map(([k]) => `<td class="n">${fm(k, r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="muted" style="font-size:12.5px">Τελευταία τιμή κάθε αθλητή. Πάτα επικεφαλίδα για ταξινόμηση. Κόκκινο = τεστ > 8 εβδομάδων.</p>`;
    $$("[data-sk]").forEach((th) => th.onclick = () => { cache.anSort = th.dataset.sk; route(); });
  } else if (tab === "races") {
    const races = await fetchAll(() => sb.from("athlete_races").select("*").eq("coach_id", me.id).eq("status", "done"));
    const keys = [...new Set(races.filter((r) => r.total_s).map((r) => (r.sport || "") + "|" + (r.distance_type || "—")))];
    const sel = cache.anRace && keys.includes(cache.anRace) ? cache.anRace : keys[0];
    const sp = [["total_s", "Σύνολο"], ["swim_s", "🏊"], ["t1_s", "T1"], ["bike_s", "🚴"], ["t2_s", "T2"], ["run_s", "🏃"]];
    let html = head + chips;
    if (!sel) html += `<div class="card empty">Δεν υπάρχουν ολοκληρωμένοι αγώνες με χρόνους.</div>`;
    else {
      const list = races.filter((r) => (r.sport || "") + "|" + (r.distance_type || "—") === sel && r.total_s && shown.some((a) => a.id === r.athlete_id));
      const best = {}; list.forEach((r) => { if (!best[r.athlete_id] || r.total_s < best[r.athlete_id].total_s) best[r.athlete_id] = r; });
      const rows = Object.values(best).sort((x, y) => x.total_s - y.total_s); const aById = Object.fromEntries(ath.map((a) => [a.id, a]));
      const fastest = {}; sp.forEach(([k]) => fastest[k] = Math.min(...rows.map((r) => r[k] || 1e9)));
      html += `<div class="f" style="max-width:360px"><label>Απόσταση</label><select id="rk">${keys.map((k) => `<option value="${esc(k)}" ${k === sel ? "selected" : ""}>${esc(RACE_SPORTS[k.split("|")[0]] || "")} · ${esc(k.split("|")[1])}</option>`).join("")}</select></div>
        <h2 style="margin-top:6px">Καλύτερος χρόνος ανά αθλητή</h2>
        <div class="tblwrap"><table class="t"><thead><tr><th>Αθλητής</th><th>Αγώνας</th>${sp.map(([, n]) => `<th class="n">${n}</th>`).join("")}</tr></thead><tbody>
        ${rows.map((r) => `<tr><td><b>${esc(fullName(aById[r.athlete_id]))}</b></td><td>${esc(r.name)}<div class="muted" style="font-size:12px">${fmtDate(r.date)}</div></td>${sp.map(([k]) => `<td class="n" style="${r[k] && r[k] === fastest[k] ? "font-weight:800;color:var(--ok)" : ""}">${hms(r[k]) || "–"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <h2>Αγώνας εναντίον αγώνα</h2>
        <div class="frow"><div class="f"><label>Α</label><select id="va">${list.map((r) => `<option value="${r.id}">${esc(fullName(aById[r.athlete_id]))} · ${esc(r.name)} ${r.date.slice(0, 4)}</option>`).join("")}</select></div><div class="f"><label>Β</label><select id="vb">${list.map((r, i) => `<option value="${r.id}" ${i === 1 ? "selected" : ""}>${esc(fullName(aById[r.athlete_id]))} · ${esc(r.name)} ${r.date.slice(0, 4)}</option>`).join("")}</select></div></div>
        <div id="vs"></div>`;
      main().innerHTML = html;
      const vs = () => { const A = list.find((r) => r.id === $("#va").value), B = list.find((r) => r.id === $("#vb").value); if (!A || !B) return;
        $("#vs").innerHTML = `<div class="tblwrap"><table class="t"><thead><tr><th></th><th class="n">Α</th><th class="n">Β</th><th class="n">Β − Α</th></tr></thead><tbody>${sp.map(([k, n]) => { const d = A[k] != null && B[k] != null ? B[k] - A[k] : null; return `<tr><td>${n}</td><td class="n">${hms(A[k]) || "–"}</td><td class="n">${hms(B[k]) || "–"}</td><td class="n" style="color:${d == null ? "" : d < 0 ? "var(--ok)" : d > 0 ? "var(--bad)" : ""}">${d == null ? "–" : (d < 0 ? "−" : d > 0 ? "+" : "") + hms(Math.abs(d))}</td></tr>`; }).join("")}</tbody></table></div>`; };
      $("#va").onchange = vs; $("#vb").onchange = vs; vs();
      $("#rk").onchange = (e) => { cache.anRace = e.target.value; route(); };
    }
    if (!sel) main().innerHTML = html;
  } else {
    const from = iso(new Date(Date.now() - 365 * 86400000));
    const ks = ["css_s", "ftp", "run_thr_s", "vdot", "weight"];
    const rows = shown.map((a) => { const ts = (byA[a.id] || []).filter((t) => t.date >= from).sort((x, y) => x.date.localeCompare(y.date)); const o = { a }; ks.forEach((k) => { const v = ts.filter((t) => t.results?.[k] != null); if (v.length >= 2) o[k] = { first: v[0].results[k], last: v[v.length - 1].results[k], d0: v[0].date, d1: v[v.length - 1].date }; }); return o; });
    const cellP = (k, x) => { if (!x) return `<span class="muted">–</span>`; const pct = (x.last - x.first) / x.first * 100, good = TM[k].low ? pct < 0 : pct > 0; return `${TM[k].f(x.first)} → <b>${TM[k].f(x.last)}</b><div style="font-size:12px;color:${Math.abs(pct) < 0.5 ? "var(--mute)" : good ? "var(--ok)" : "var(--bad)"}">${pct > 0 ? "+" : ""}${n1(pct)}%</div>`; };
    main().innerHTML = head + chips + `<div class="tblwrap"><table class="t"><thead><tr><th>Αθλητής</th>${ks.map((k) => `<th class="n">${TM[k].n}</th>`).join("")}</tr></thead><tbody>
      ${rows.map((r) => `<tr class="click" onclick="location.hash='#/ath/${r.a.id}/tests'"><td><b>${esc(fullName(r.a))}</b></td>${ks.map((k) => `<td class="n">${cellP(k, r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="muted" style="font-size:12.5px">Πρώτο → τελευταίο τεστ των τελευταίων 12 μηνών. Πράσινο = βελτίωση (για CSS, κατώφλι και βάρος, μικρότερη τιμή είναι καλύτερη).</p>`;
  }
  $$("[data-g]").forEach((b) => b.onclick = () => { cache.anGroup = b.dataset.g; route(); });
}

// ============================================================ ΠΛΕΥΡΑ ΑΘΛΗΤΗ: τα τεστ μου
async function aMyTests() {
  const recs = cache.myRecords || [];
  if (!recs.length) { main().innerHTML = `<h1>Τεστ & ζώνες</h1><div class="card empty">Δεν είσαι συνδεδεμένος με καρτέλα προπονητή. Βάλε τον κωδικό στις <a href="#/settings">Ρυθμίσεις</a>.</div>`; return; }
  await loadProtocols();
  try { localStorage.setItem("pitbox_seen_" + me.id, new Date().toISOString()); } catch (_) {}
  cache.newCount = 0;
  let html = `<div class="page-head"><div><h1>Τεστ & ζώνες</h1><p class="sub" style="margin:0">Από τον προπονητή σου · μόνο ανάγνωση</p></div><a class="btn acc" href="#/myreport/${recs[0].id}">📊 Αναφορά προόδου</a></div>`;
  for (const r of recs) {
    const [tests, races, notes] = await Promise.all([
      sb.from("tests").select("*").eq("athlete_id", r.id).order("date", { ascending: false }).then(guard),
      sb.from("athlete_races").select("*").eq("athlete_id", r.id).order("date", { ascending: false }).then(guard),
      sb.from("diary_entries").select("*").eq("athlete_id", r.id).eq("private", false).order("date", { ascending: false }).limit(20).then(guard),
    ]);
    const L = latestMetrics(tests);
    html += `${recs.length > 1 ? `<h2>Καρτέλα: ${esc(fullName(r))}</h2>` : ""}<h2>Οι ζώνες μου</h2>${zonesHtml(L, L.weight?.v)}
      <h2>Τεστ</h2><div class="list">${tests.map((t) => `<div class="row"><div class="main"><div class="t">${esc(PROTOCOLS[t.protocol]?.n || t.protocol)}</div><div class="s">${fmtDate(t.date)} · ${resultSummary(t)}</div></div></div>`).join("") || `<div class="empty">—</div>`}</div>
      <h2>Αγώνες</h2>${raceRows(races, true)}
      ${notes.length ? `<h2>Σημειώσεις προπονητή</h2><div class="list">${notes.map((n) => `<div class="row"><div class="main"><div class="t">${esc(n.title || DIARY_KINDS[n.kind]?.[1] || "")}</div><div class="s">${fmtDate(n.date)}</div>${n.body ? `<div style="font-size:13.5px;margin-top:3px">${esc(n.body).replace(/\n/g, "<br>")}</div>` : ""}</div></div>`).join("")}</div>` : ""}`;
  }
  main().innerHTML = html;
}

// ============================================================ ΑΝΑΦΟΡΑ ΠΡΟΟΔΟΥ & ΑΠΟΣΤΟΛΗ
const plain = (html) => String(html || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const monthLabel = (ym) => new Date(ym + "-01T12:00:00").toLocaleDateString("el-GR", { month: "long", year: "numeric" });
function reportPeriod() {
  const r = cache.rep || { preset: "month", month: today().slice(0, 7) };
  const t = today(), y = t.slice(0, 4);
  if (r.preset === "month") { const m = r.month || t.slice(0, 7); const end = iso(new Date(+m.slice(0, 4), +m.slice(5, 7), 0)); return { from: m + "-01", to: end < t ? end : t, label: monthLabel(m) }; }
  if (r.preset === "3m") return { from: iso(new Date(Date.now() - 90 * 86400000)), to: t, label: "Τελευταίοι 3 μήνες" };
  if (r.preset === "year") return { from: y + "-01-01", to: t, label: "Από την αρχή του " + y };
  return { from: r.from || iso(new Date(Date.now() - 30 * 86400000)), to: r.to || t, label: `${fmtDate(r.from)} – ${fmtDate(r.to)}` };
}
function periodControls() {
  const r = cache.rep || { preset: "month", month: today().slice(0, 7) };
  const months = [...Array(12)].map((_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return iso(d).slice(0, 7); });
  return `<div class="card no-print" style="margin-bottom:14px"><div class="btns" style="align-items:center">
    <button class="chip ${r.preset === "month" ? "on" : ""}" data-pp="month">Μήνας</button>
    <select id="rpMonth" style="max-width:190px" ${r.preset === "month" ? "" : "disabled"}>${months.map((m) => `<option value="${m}" ${m === (r.month || today().slice(0, 7)) ? "selected" : ""}>${monthLabel(m)}</option>`).join("")}</select>
    <button class="chip ${r.preset === "3m" ? "on" : ""}" data-pp="3m">3 μήνες</button>
    <button class="chip ${r.preset === "year" ? "on" : ""}" data-pp="year">Από αρχή έτους</button>
    <button class="chip ${r.preset === "custom" ? "on" : ""}" data-pp="custom">Διάστημα</button>
    ${r.preset === "custom" ? `<input type="date" id="rpFrom" value="${r.from || ""}" style="max-width:160px"> – <input type="date" id="rpTo" value="${r.to || today()}" style="max-width:160px"><button class="btn sm" id="rpGo">Εμφάνιση</button>` : ""}
  </div></div>`;
}
function bindPeriod() {
  $$("[data-pp]").forEach((b) => b.onclick = () => { const p = b.dataset.pp; cache.rep = { ...(cache.rep || {}), preset: p, month: cache.rep?.month || today().slice(0, 7) }; if (p === "custom" && !cache.rep.from) { cache.rep.from = iso(new Date(Date.now() - 30 * 86400000)); cache.rep.to = today(); } route(); });
  $("#rpMonth") && ($("#rpMonth").onchange = (e) => { cache.rep = { preset: "month", month: e.target.value }; route(); });
  $("#rpGo") && ($("#rpGo").onclick = () => { cache.rep = { preset: "custom", from: $("#rpFrom").value, to: $("#rpTo").value }; route(); });
}
// κοινοποίηση: Viber / WhatsApp / email / σύστημα / αντιγραφή
function shareButtons(getText, email, subject) {
  return `<div class="btns no-print">
    ${navigator.share ? `<button class="btn acc" data-sh="native">📱 Κοινοποίηση</button>` : ""}
    <button class="btn" data-sh="viber">💜 Viber</button><button class="btn" data-sh="wa">💬 WhatsApp</button>
    <button class="btn" data-sh="mail">✉️ Email${email ? "" : " (χωρίς διεύθυνση)"}</button>
    <button class="btn" data-sh="copy">📋 Αντιγραφή</button><button class="btn" data-sh="print">🖨️ PDF / Εκτύπωση</button></div>`;
}
function bindShare(getText, email, subject, root = document) {
  $$("[data-sh]", root).forEach((b) => b.onclick = async () => {
    const text = getText(), k = b.dataset.sh;
    if (k === "native") { try { await navigator.share({ title: subject, text }); } catch (_) {} }
    else if (k === "viber") location.href = "viber://forward?text=" + encodeURIComponent(text);
    else if (k === "wa") window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank");
    else if (k === "mail") location.href = `mailto:${encodeURIComponent(email || "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    else if (k === "copy") { try { await navigator.clipboard.writeText(text); toast("✓ Αντιγράφηκε"); } catch (_) { prompt("Αντέγραψε:", text); } }
    else if (k === "print") window.print();
  });
}
const keyThresholds = (L, weight) => [
  L.css_s && `🏊 CSS ${pace(L.css_s.v)}/100m`, L.ftp && `🚴 FTP ${Math.round(L.ftp.v)} W${weight ? ` (${n1(L.ftp.v / weight)} W/kg)` : ""}`,
  L.lthr_bike && `🚴 LTHR ${Math.round(L.lthr_bike.v)}`, L.run_thr_s && `🏃 Κατώφλι ${pace(L.run_thr_s.v)}/km`, L.lthr_run && `🏃 LTHR ${Math.round(L.lthr_run.v)}`, L.vdot && `🏃 VDOT ${n1(L.vdot.v)}`,
].filter(Boolean);

// κοινό σώμα αναφοράς (προπονητής και αθλητής)
async function buildReport(a, { coach }) {
  const P = reportPeriod();
  const [tests, races, notes] = await Promise.all([
    sb.from("tests").select("*").eq("athlete_id", a.id).lte("date", P.to).order("date").then(guard),
    sb.from("athlete_races").select("*").eq("athlete_id", a.id).order("date").then(guard),
    sb.from("diary_entries").select("*").eq("athlete_id", a.id).eq("private", false).gte("date", P.from).lte("date", P.to).order("date").then(guard),
  ]);
  const inP = tests.filter((t) => t.date >= P.from);
  const byP = {}; inP.forEach((t) => (byP[t.protocol + "|" + (t.label || "")] = byP[t.protocol + "|" + (t.label || "")] || []).push(t));
  const rows = Object.values(byP).map((list) => {
    const pr = primaryOf(list[0].protocol, list[0]); const key = pr?.key;
    const before = tests.filter((t) => t.date < P.from && t.protocol === list[0].protocol && (t.label || "") === (list[0].label || "") && t.results?.[key] != null).pop();
    const last = list.filter((t) => t.results?.[key] != null).pop() || list[list.length - 1];
    const base = before || (list.length > 1 ? list.find((t) => t.results?.[key] != null) : null);
    let delta = null, better = null;
    if (base && last && base !== last && base.results?.[key] != null && last.results?.[key] != null) { delta = last.results[key] - base.results[key]; better = Math.abs(delta) < 1e-9 ? null : pr.low ? delta < 0 : delta > 0; }
    return { p: PROTOCOLS[list[0].protocol] || { n: list[0].label || list[0].protocol, sport: list[0].sport }, list, last, base, delta, better, pr };
  });
  const L = latestMetrics(tests), weight = L.weight?.v || a.weight_kg;
  const racesP = races.filter((r) => r.date >= P.from && r.date <= P.to && r.status !== "planned");
  const next = races.find((r) => r.date > today() && r.status === "planned");
  const sessions = notes.filter((n) => n.kind === "session");
  const comments = notes.filter((n) => n.kind !== "session" && n.kind !== "wellness");
  const coachName = coach ? (profile?.full_name || "") : "";

  const dTxt = (r) => r.delta == null ? "" : `${r.delta < 0 ? "−" : "+"}${r.pr.fmt(Math.abs(r.delta))}`;
  const html = `
    <div class="card" style="margin-bottom:14px"><div style="display:flex;gap:12px;align-items:center"><img src="icon-192.png" style="width:44px;height:44px;border-radius:12px" alt=""><div><h2 style="margin:0">Αναφορά προόδου · ${esc(fullName(a))}</h2><div class="muted">${esc(P.label)} (${fmtDate(P.from)} – ${fmtDate(P.to)})${coachName ? " · προπονητής: " + esc(coachName) : ""}</div></div></div></div>
    <div class="grid g4">
      <div class="card kpi"><div class="lbl">Τεστ</div><div class="val num">${inP.length}</div><div class="foot">${rows.filter((r) => r.better).length} με βελτίωση</div></div>
      <div class="card kpi"><div class="lbl">Αγώνες</div><div class="val num">${racesP.length}</div><div class="foot">${((n) => n + (n === 1 ? " τερματισμός" : " τερματισμοί"))(racesP.filter((r) => r.status === "done").length)}</div></div>
      <div class="card kpi"><div class="lbl">Προπονήσεις-κλειδιά</div><div class="val num">${sessions.length}</div><div class="foot">κοινές στο ημερολόγιο</div></div>
      <div class="card kpi"><div class="lbl">Επόμενος στόχος</div><div class="val" style="font-size:16px">${next ? esc(next.name) : "–"}</div><div class="foot">${next ? `${fmtDate(next.date)} · σε ${daysBetween(today(), next.date)} ημ.` : ""}</div></div>
    </div>
    <h2>Τεστ της περιόδου</h2>
    ${rows.length ? `<div class="tblwrap"><table class="t"><thead><tr><th>Τεστ</th><th>Αποτέλεσμα</th><th class="n">Σύγκριση</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><b>${esc(r.p.n)}</b><div class="muted" style="font-size:12px">${r.list.map((t) => fmtDate(t.date)).join(", ")}</div></td><td>${resultSummary(r.last)}</td>
        <td class="n">${r.delta == null ? `<span class="muted">πρώτο τεστ</span>` : `<span style="color:${r.better == null ? "var(--mute)" : r.better ? "var(--ok)" : "var(--bad)"};font-weight:700">${r.better ? "▲" : r.better === false ? "▼" : "="} ${dTxt(r)}</span><div class="muted" style="font-size:11.5px">από ${r.pr.fmt(r.base.results[r.pr.key])} (${fmtDate(r.base.date)})</div>`}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card empty">Δεν έγιναν τεστ σε αυτή την περίοδο.</div>`}
    <h2>Τρέχουσες τιμές αναφοράς</h2>
    <div class="card">${keyThresholds(L, weight).map((x) => `<span class="tag" style="font-size:13px;margin:3px;padding:5px 10px">${esc(x)}</span>`).join("") || `<span class="muted">—</span>`}
      <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">Όλες οι ζώνες</summary><div style="margin-top:10px">${zonesHtml(L, weight)}</div></details></div>
    ${racesP.length ? `<h2>Αγώνες</h2>${raceRows(racesP, true)}` : ""}
    ${comments.length ? `<h2>Σημειώσεις προπονητή</h2><div class="list">${comments.map((n) => `<div class="row"><div class="main"><div class="t">${esc(n.title || DIARY_KINDS[n.kind]?.[1] || "")}</div><div class="s">${fmtDate(n.date)}</div>${n.body ? `<div style="font-size:13.5px;margin-top:3px">${esc(n.body).replace(/\n/g, "<br>")}</div>` : ""}</div></div>`).join("")}</div>` : ""}`;

  const text = (comment) => [
    `📊 Αναφορά προόδου · ${fullName(a)}`, `${P.label} (${fmtDate(P.from)} – ${fmtDate(P.to)})`, "",
    ...(rows.length ? ["🧪 Τεστ:", ...rows.map((r) => `• ${r.p.n}: ${plain(resultSummary(r.last))}${r.delta != null ? ` (${r.better ? "▲" : r.better === false ? "▼" : "="} ${dTxt(r)})` : ""}`)] : ["Δεν έγιναν τεστ στην περίοδο."]),
    ...(keyThresholds(L, weight).length ? ["", "🎯 Τιμές αναφοράς: " + keyThresholds(L, weight).join(" · ")] : []),
    ...(racesP.length ? ["", "🏁 Αγώνες:", ...racesP.map((r) => `• ${r.name} (${fmtDate(r.date)}): ${r.total_s ? hms(r.total_s) : r.status.toUpperCase()}${r.rank_ag ? " · AG " + r.rank_ag : ""}`)] : []),
    ...(next ? ["", `➡️ Επόμενος στόχος: ${next.name}, ${fmtDate(next.date)} (σε ${daysBetween(today(), next.date)} ημ.)`] : []),
    ...(comment ? ["", "💬 " + comment] : []),
    ...(coachName ? ["", "— " + coachName] : []),
  ].join("\n");
  return { html, text, P };
}

async function athReport(a, head) {
  const { html, text, P } = await buildReport(a, { coach: true });
  main().innerHTML = head + periodControls() + html + `
    <h2 class="no-print">Σχόλιο προπονητή</h2>
    <div class="card no-print"><textarea id="rpC" placeholder="π.χ. Πολύ καλή βελτίωση στην κολύμβηση. Τον επόμενο μήνα δουλεύουμε το τρέξιμο μετά το ποδήλατο.">${esc(cache.repComment?.[a.id] || "")}</textarea>
      <label class="check" style="font-size:13px"><input type="checkbox" id="rpSave" checked> Αποθήκευση στο ημερολόγιο ως κοινή σημείωση${a.user_id ? " (τη βλέπει ο αθλητής στο Pitbox)" : ""}</label></div>
    <div id="rpPrintC" class="card" style="display:none"></div>
    <h2 class="no-print">Αποστολή στον αθλητή</h2>
    ${!a.consent_health ? `<div class="note no-print" style="margin-bottom:10px">⚠️ Δεν έχει καταγραφεί συγκατάθεση του αθλητή. Στείλε την αναφορά μόνο στον ίδιο.</div>` : ""}
    ${shareButtons()}
    <p class="muted no-print" style="font-size:12.5px">Η αναφορά δεν περιέχει τραυματισμούς, ιδιωτικές σημειώσεις ή δεδομένα Strava.${a.email ? "" : " Βάλε email στην καρτέλα του αθλητή για να συμπληρώνεται αυτόματα."}</p>`;
  bindPeriod();
  const ta = $("#rpC"); ta.oninput = () => { cache.repComment = { ...(cache.repComment || {}), [a.id]: ta.value }; const pc = $("#rpPrintC"); pc.style.display = ta.value ? "" : "none"; pc.innerHTML = `<b>💬 Σχόλιο προπονητή</b><p style="margin:6px 0 0">${esc(ta.value).replace(/\n/g, "<br>")}</p>`; };
  ta.oninput();
  const saveComment = async () => {
    const c = ta.value.trim(); if (!c || !$("#rpSave").checked || cache.repSaved?.[a.id + P.from + P.to + c]) return;
    try { guard(await sb.from("diary_entries").insert({ athlete_id: a.id, kind: "comm", title: "Αναφορά προόδου · " + P.label, body: c, private: false, date: today() })); cache.repSaved = { ...(cache.repSaved || {}), [a.id + P.from + P.to + c]: true }; } catch (_) {}
  };
  bindShare(() => text(ta.value.trim()), a.email, `Αναφορά προόδου · ${fullName(a)} · ${P.label}`);
  $$("[data-sh]").forEach((b) => b.addEventListener("click", saveComment));
}

// μήνυμα για ένα μόνο τεστ
function testShareText(a, t) {
  const p = PROTOCOLS[t.protocol] || { n: t.label || t.protocol };
  return [`🧪 ${p.n} · ${fullName(a)}`, fmtDate(t.date), plain(resultSummary(t)), t.notes ? "📝 " + t.notes : "", profile?.full_name ? "— " + profile.full_name : ""].filter(Boolean).join("\n");
}
function shareTestSheet(a, t) {
  const p = PROTOCOLS[t.protocol] || { n: t.label || t.protocol };
  openSheet("Αποστολή τεστ", `<pre style="white-space:pre-wrap;font:14px/1.5 Manrope,sans-serif;background:#f4f5f2;padding:12px;border-radius:10px">${esc(testShareText(a, t))}</pre>${shareButtons()}`, (el) => bindShare(() => testShareText(a, t), a.email, `${p.n} · ${fullName(a)} · ${fmtDate(t.date)}`, el));
}

// αθλητής: η αναφορά του
async function aMyReport(rid) {
  const recs = cache.myRecords || []; const r = recs.find((x) => x.id === rid) || recs[0];
  if (!r) { location.hash = "#/mytests"; return; }
  await loadProtocols();
  const a = guard(await sb.from("athletes").select("*").eq("id", r.id).single());
  const { html, text, P } = await buildReport(a, { coach: false });
  main().innerHTML = `<div class="page-head no-print"><div><h1>Αναφορά προόδου</h1><p class="sub" style="margin:0">Από τον προπονητή σου</p></div><a class="btn" href="#/mytests">← Τεστ & ζώνες</a></div>` + periodControls() + html + `<div style="margin-top:14px">${shareButtons()}</div>`;
  bindPeriod(); bindShare(() => text(""), "", `Αναφορά προόδου · ${P.label}`);
}
window.COACH_VIEWS.myreport = aMyReport;
