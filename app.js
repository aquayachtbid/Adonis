'use strict';
{
/* =========================================================
   Adonis – Looksmaxxing für Gesicht und Kopf
   Daten bleiben auf dem Gerät: localStorage (Werte) + IndexedDB (Fotos)
   ========================================================= */

/* ---------- Hilfsfunktionen ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const dayStr = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
const fmt = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('de-DE', {minimumFractionDigits: 0, maximumFractionDigits: d});
const fmtF = (n, d = 1) => n.toLocaleString('de-DE', {minimumFractionDigits: d, maximumFractionDigits: d});
const fmtD = t => new Date(t).toLocaleDateString('de-DE', {day: '2-digit', month: '2-digit'});
const fmtDL = t => new Date(t).toLocaleDateString('de-DE', {weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit'});
const DAY = 864e5;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const weekStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const AREA = id => AD.AREAS.find(a => a.id === id);
const valCol = v => v >= 7.5 ? 'var(--grn)' : v >= 6 ? 'var(--blue)' : v >= 4.5 ? 'var(--yel)' : 'var(--bad)';

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); }

/* ---------- Zustand ---------- */
const LS = 'lm_adonis_v1';
const blank = () => ({v: 1, settings: {sex: 'm', surgery: false, skin: 'auto', habitsOff: {}, habitsOn: {}, custom: []},
  rate: {}, crit: {}, log: [], products: [], photos: [], marks: {}, ext: [], done: {}, hist: [], profile: {}, started: {}, lastLog: {}, checks: [], draft: null, created: Date.now()});
let S = blank();
function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(S)); return true; } catch (e) { toast('Speichern fehlgeschlagen: Gerätespeicher voll?'); return false; } }
function loadLocal() { try { const t = localStorage.getItem(LS); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
function normalize() {
  const b = blank();
  for (const k in b) if (S[k] === undefined) S[k] = b[k];
  for (const k in b.settings) if (S.settings[k] === undefined) S.settings[k] = b.settings[k];
}
function save() { snap(); saveLocal(); }

/* ---------- Fotos: IndexedDB, Fallback im Speicher ---------- */
const mem = {};
const idb = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('adonis', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('photos', mode), q = fn(t.objectStore('photos')); t.oncomplete = () => res(q ? q.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  return {
    put: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => { mem[k] = v; }),
    get: k => tx('readonly', s => s.get(k)).catch(() => mem[k]),
    del: k => tx('readwrite', s => s.delete(k)).catch(() => { delete mem[k]; })
  };
})();
const urlCache = {};
async function photoUrl(id) {
  if (urlCache[id]) return urlCache[id];
  let v = await idb.get(id); if (v === undefined) v = mem[id];
  if (!v) return null;
  urlCache[id] = v instanceof Blob ? URL.createObjectURL(v) : v;
  return urlCache[id];
}
function blobToDataUrl(b) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); }); }
async function dataUrlToBlob(u) { const r = await fetch(u); return r.blob(); }
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function compress(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = await loadImg(src);
    const max = 1600, sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
    return {blob: blob || file, w: c.width, h: c.height};
  } finally { URL.revokeObjectURL(src); }
}
const latest = kind => S.photos.filter(p => p.kind === kind).sort((a, b) => b.t - a.t)[0] || null;
let pickCb = null;
$('#fileIn').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f || !pickCb) return;
  const cb = pickCb; pickCb = null;
  try { const r = await compress(f); cb(r); } catch (er) { toast('Das Bild konnte nicht geladen werden'); }
});
function pickPhoto(kind, after) {
  pickCb = async ({blob, w, h}) => {
    const id = 'ph_' + uid();
    await idb.put(id, blob);
    S.photos.push({id, t: Date.now(), kind, w, h, note: ''});
    save(); toast(kind === 'front' ? 'Frontfoto gespeichert' : kind === 'side' ? 'Profilfoto gespeichert' : 'Foto gespeichert');
    renderView(); if (after) after(id);
  };
  $('#fileIn').click();
}
async function deletePhoto(id) {
  await idb.del(id); delete S.marks[id];
  if (urlCache[id] && urlCache[id].startsWith('blob:')) URL.revokeObjectURL(urlCache[id]);
  delete urlCache[id];
  S.photos = S.photos.filter(p => p.id !== id); save();
}

/* ---------- Bewertung ---------- */
const critKey = (a, c) => a + '.' + c;
const critState = (a, c) => S.crit[critKey(a, c)] || '';
function critFactor(a) {
  const st = a.crit.map(c => critState(a.id, c.id)).filter(Boolean);
  if (!st.length) return 1;
  const bad = st.filter(x => x === 'b').length, mid = st.filter(x => x === 'n').length;
  return 0.4 + 0.6 * (bad + 0.5 * mid) / st.length;
}
const cur = a => S.rate[a.id] ?? null;
function pot(a) {
  const c = cur(a); if (c === null) return null;
  const g = (S.settings.surgery ? a.hard : a.soft) * critFactor(a);
  return Math.min(10, c + g * (10 - c) / 7);
}
/* Normalverteilung: Mittel 50, Standardabweichung 15 (5/10 = Durchschnitt, 8/10 ≈ Top 2 %) */
const MU = 50, SD = 15;
function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }
const pct = score => 50 * (1 + erf((score - MU) / (SD * Math.SQRT2)));
const pdf = x => Math.exp(-0.5 * ((x - MU) / SD) ** 2);
function total() {
  const rated = AD.AREAS.filter(a => cur(a) !== null);
  if (!rated.length) return null;
  const W = rated.reduce((x, a) => x + a.w, 0);
  const self = rated.reduce((x, a) => x + a.w * cur(a), 0) / W * 10;
  const potS = rated.reduce((x, a) => x + a.w * pot(a), 0) / W * 10;
  const ex = S.ext.length ? S.ext.reduce((x, e) => x + e.v, 0) / S.ext.length * 10 : null;
  const we = ex === null ? 0 : Math.min(0.5, 0.17 * S.ext.length);
  const score = ex === null ? self : self * (1 - we) + ex * we;
  const p = Math.min(100, potS + (score - self));
  return {score, self, ext: ex, we, pot: Math.max(score, p), cover: W, n: rated.length};
}
function tier(r) { return AD.TIERS.find(t => r >= t[0]) || AD.TIERS[AD.TIERS.length - 1]; }
function snap() {
  const t = total(); if (!t) return;
  const d = dayStr(), e = {d, s: Math.round(t.score * 10) / 10, p: Math.round(t.pot * 10) / 10};
  const i = S.hist.findIndex(h => h.d === d);
  if (i >= 0) S.hist[i] = e; else S.hist.push(e);
}

/* ---------- Geometrie der Messpunkte ---------- */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function angAt(a, b, c) { const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]]; const d = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2)); return Math.acos(clamp(d, -1, 1)) * 180 / Math.PI; }
function toPx(ph, pts) { const o = {}; for (const k in pts) o[k] = [pts[k][0] * ph.w, pts[k][1] * ph.h]; return o; }
function metricScore(key, v) {
  const m = AD.METRICS[key], [a, b] = S.settings.sex === 'f' && m.f ? m.f : m.ideal;
  if (v >= a && v <= b) return 10;
  const d = v < a ? a - v : v - b;
  return Math.max(1, 10 - 4 * d / m.tol);
}
const idealOf = key => { const m = AD.METRICS[key]; return S.settings.sex === 'f' && m.f ? m.f : m.ideal; };
function frontMetrics(ph) {
  const mk = S.marks[ph.id]; if (!mk) return null;
  const need = AD.FRONT_PTS.map(p => p.k); if (!need.every(k => mk[k])) return null;
  let P = toPx(ph, mk);
  // Kopfneigung über die Pupillenlinie ausgleichen
  const a = Math.atan2(P.pr[1] - P.pl[1], P.pr[0] - P.pl[0]), ca = Math.cos(-a), sa = Math.sin(-a), o = P.pl, R = {};
  for (const k in P) { const x = P[k][0] - o[0], y = P[k][1] - o[1]; R[k] = [x * ca - y * sa, x * sa + y * ca]; }
  P = R;
  const out = {};
  const up = P.gla[1] - P.tri[1], mid = P.sn[1] - P.gla[1], low = P.me[1] - P.sn[1], tot = up + mid + low;
  if (tot > 0) { const sh = [up, mid, low].map(x => x / tot * 100); out.thirds = {v: Math.max(...sh.map(x => Math.abs(x - 100 / 3))), extra: sh}; }
  const lo2 = P.me[1] - P.sto[1]; if (lo2 > 0) out.lower = {v: (P.sto[1] - P.sn[1]) / lo2};
  const biz = Math.abs(P.zyr[0] - P.zyl[0]);
  const hh = P.sto[1] - P.gla[1]; if (hh > 0) out.fwhr = {v: biz / hh};
  const tiltOf = (en, ex) => Math.atan2(en[1] - ex[1], Math.abs(ex[0] - en[0])) * 180 / Math.PI;
  const tl = tiltOf(P.enl, P.exl), tr = tiltOf(P.enr, P.exr); out.tilt = {v: (tl + tr) / 2, extra: [tl, tr]};
  const ipd = Math.abs(P.pr[0] - P.pl[0]);
  if (biz) { out.esr = {v: ipd / biz}; out.jaw = {v: Math.abs(P.gor[0] - P.gol[0]) / biz}; }
  const mh = P.sto[1] - (P.pl[1] + P.pr[1]) / 2; if (mh > 0) out.midface = {v: ipd / mh};
  const icd = Math.abs(P.enr[0] - P.enl[0]), eyeW = (Math.abs(P.enl[0] - P.exl[0]) + Math.abs(P.exr[0] - P.enr[0])) / 2;
  if (eyeW) out.eyes = {v: icd / eyeW};
  const nw = Math.abs(P.alr[0] - P.all[0]);
  if (icd) out.nose = {v: nw / icd};
  if (nw) out.mouth = {v: Math.abs(P.chr[0] - P.chl[0]) / nw};
  // Symmetrie: Abstand gepaarter Punkte zur Mittellinie Glabella–Kinn
  const m0 = P.gla, md = [P.me[0] - m0[0], P.me[1] - m0[1]], ml = Math.hypot(...md), u = [md[0] / ml, md[1] / ml];
  const perp = p => Math.abs((p[0] - m0[0]) * u[1] - (p[1] - m0[1]) * u[0]), along = p => (p[0] - m0[0]) * u[0] + (p[1] - m0[1]) * u[1];
  const pairs = [['exl', 'exr'], ['enl', 'enr'], ['zyl', 'zyr'], ['all', 'alr'], ['chl', 'chr'], ['gol', 'gor'], ['pl', 'pr']];
  const asy = pairs.map(([l, r]) => { const dl = perp(P[l]), dr = perp(P[r]); return (Math.abs(dl - dr) + Math.abs(along(P[l]) - along(P[r]))) / (dl + dr || 1); });
  out.sym = {v: asy.reduce((x, y) => x + y, 0) / asy.length * 100};
  for (const k in out) out[k].s = metricScore(k, out[k].v);
  return out;
}
function sideMetrics(ph) {
  const mk = S.marks[ph.id]; if (!mk) return null;
  if (!AD.SIDE_PTS.every(p => mk[p.k])) return null;
  const P = toPx(ph, mk), dir = Math.sign(P.prn[0] - P.go[0]) || 1, out = {};
  out.convex = {v: angAt(P.gla, P.sn, P.pog)};
  // Liegt das Kinn vor der Linie Stirn–Nasenbasis, ist das Profil konkav: Winkel über 180° darstellen
  const cr = (P.sn[0] - P.gla[0]) * (P.pog[1] - P.gla[1]) - (P.sn[1] - P.gla[1]) * (P.pog[0] - P.gla[0]);
  if (cr * dir < 0) out.convex.v = 360 - out.convex.v;
  out.nasolab = {v: angAt(P.prn, P.sn, P.ls)};
  out.gonial = {v: angAt(P.ram, P.go, P.me)};
  out.cervico = {v: angAt(P.me, P.cer, P.nk)};
  const d = [P.pog[0] - P.prn[0], P.pog[1] - P.prn[1]], L = Math.hypot(...d);
  let n = [d[1] / L, -d[0] / L]; if (Math.sign(n[0]) !== dir) n = [-n[0], -n[1]];
  out.eline = {v: ((P.li[0] - P.prn[0]) * n[0] + (P.li[1] - P.prn[1]) * n[1]) / L * 100};
  for (const k in out) out[k].s = metricScore(k, out[k].v);
  return out;
}
function allMetrics() {
  const f = latestMarked('front'), s = latestMarked('side');
  return {front: f ? frontMetrics(f) : null, side: s ? sideMetrics(s) : null, fph: f, sph: s};
}
function latestMarked(kind) {
  return S.photos.filter(p => p.kind === kind && S.marks[p.id] && (kind === 'front' ? AD.FRONT_PTS : AD.SIDE_PTS).every(q => S.marks[p.id][q.k])).sort((a, b) => b.t - a.t)[0] || null;
}
function areaMeasured(areaId) {
  const m = allMetrics(), list = [];
  for (const grp of [m.front, m.side]) if (grp) for (const k in grp) if (AD.METRICS[k].area === areaId) list.push(grp[k].s);
  return list.length ? {v: list.reduce((x, y) => x + y, 0) / list.length, n: list.length} : null;
}

/* ---------- Diagramm (wie Herakles) ---------- */
function ticks(a, b, n) {
  if (a === b) { a -= 1; b += 1; }
  const step0 = (b - a) / n, mag = 10 ** Math.floor(Math.log10(step0)), f = step0 / mag;
  const st = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = [];
  for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) out.push(+v.toFixed(10));
  return out;
}
function chart(el, cfg) {
  const draw = () => {
    const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const small = W < 420, m = {l: 40, r: 12, t: 12, b: 24};
    const pts = cfg.series.flatMap(s => s.pts);
    if (!pts.length) { el.innerHTML = ''; return; }
    let x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0]));
    if (x0 === x1) { x0 -= DAY; x1 += DAY; }
    let y0 = cfg.yMin ?? Math.min(...pts.map(p => p[1])), y1 = cfg.yMax ?? Math.max(...pts.map(p => p[1]));
    if (cfg.yMin === undefined) { const pd = (y1 - y0) * 0.15 || 1; y0 -= pd; y1 += pd; }
    const yt = ticks(y0, y1, small ? 3 : 4); y0 = Math.min(y0, yt[0]); y1 = Math.max(y1, yt[yt.length - 1]);
    const X = x => m.l + (x - x0) / (x1 - x0) * (W - m.l - m.r), Y = y => m.t + (1 - (y - y0) / (y1 - y0)) * (H - m.t - m.b);
    let o = '';
    yt.forEach(v => { o += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mut)">${esc((cfg.yFmt || fmt)(v))}</text>`; });
    const nx = small ? 3 : 5, span = x1 - x0;
    for (let i = 0; i <= nx; i++) { const x = x0 + span * i / nx; o += `<text x="${X(x)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === nx ? 'end' : 'middle'}" font-size="11" fill="var(--mut)">${esc(fmtD(x))}</text>`; }
    cfg.series.forEach(s => {
      if (!s.pts.length) return;
      const d = s.pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join('');
      o += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="${s.w || 2.5}" stroke-dasharray="${s.dash || ''}" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (s.dots) s.pts.forEach(p => { o += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3.5" fill="var(--card)" stroke="${s.c}" stroke-width="2"/>`; });
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cfg.label || 'Diagramm')}">${o}</svg>`;
  };
  draw();
  if (el._ro) el._ro.disconnect();
  if (window.ResizeObserver) { el._ro = new ResizeObserver(draw); el._ro.observe(el); }
}

/* ---------- Glockenkurve ---------- */
function bell(el, t) {
  const draw = () => {
    const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const m = {l: 8, r: 8, t: 30, b: 34}, X = x => m.l + x / 100 * (W - m.l - m.r), Y = y => m.t + (1 - y) * (H - m.t - m.b);
    const curve = [], fill = [];
    for (let x = 0; x <= 100; x += 0.5) curve.push([X(x), Y(pdf(x))]);
    const sc = t ? clamp(t.score, 0, 100) : null, pt = t ? clamp(t.pot, 0, 100) : null;
    let o = '';
    // Standardabweichungs-Bänder
    [[MU - 2 * SD, MU - SD, .05], [MU - SD, MU + SD, .1], [MU + SD, MU + 2 * SD, .05]].forEach(([a, b, op]) => {
      const seg = curve.filter(p => p[0] >= X(a) - .1 && p[0] <= X(b) + .1);
      o += `<path d="M${X(a)},${Y(0)}L${seg.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')}L${X(b)},${Y(0)}Z" fill="var(--ink)" opacity="${op}"/>`;
    });
    if (sc !== null) {
      for (const p of curve) if (p[0] <= X(sc)) fill.push(p);
      o += `<path d="M${X(0)},${Y(0)}L${fill.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')}L${X(sc)},${Y(pdf(sc))}L${X(sc)},${Y(0)}Z" fill="var(--red)" opacity=".22"/>`;
    }
    o += `<path d="M${curve.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
    o += `<line x1="${X(0)}" x2="${X(100)}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)" stroke-width="1.5"/>`;
    for (let r = 1; r <= 10; r++) o += `<line x1="${X(r * 10)}" x2="${X(r * 10)}" y1="${Y(0)}" y2="${Y(0) + 5}" stroke="var(--mut)"/><text x="${X(r * 10)}" y="${Y(0) + 18}" text-anchor="${r === 10 ? 'end' : 'middle'}" font-size="11" fill="var(--mut)">${r}</text>`;
    o += `<text x="${X(50)}" y="${H - 2}" text-anchor="middle" font-size="11" fill="var(--mut)">Bewertung 1–10 · Bevölkerung normalverteilt, 5 = Durchschnitt</text>`;
    const mark = (x, c, label, dash, up) => {
      const yTop = Y(pdf(x));
      return `<line x1="${X(x)}" x2="${X(x)}" y1="${Y(0)}" y2="${Math.min(yTop, Y(0)) - (up ? 22 : 6)}" stroke="${c}" stroke-width="2.5" stroke-dasharray="${dash || ''}"/>` +
        `<text x="${clamp(X(x), 40, W - 40)}" y="${Math.min(yTop, Y(0)) - (up ? 26 : 10)}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${c}" stroke="var(--card)" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${esc(label)}</text>`;
    };
    if (t && t.prev !== undefined && t.prev !== null && Math.abs(t.prev - sc) >= 0.3) o += mark(clamp(t.prev, 0, 100), 'var(--mut)', 'Vorher ' + fmtF(t.prev / 10), '2 3', true);
    if (pt !== null && pt - sc >= 0.5 && !(t && t.prev !== undefined)) o += mark(pt, 'var(--yel)', 'Potenzial ' + fmtF(pt / 10), '5 4', Math.abs(pt - sc) < 14);
    if (sc !== null) o += mark(sc, 'var(--red)', 'Du ' + fmtF(sc / 10), '', false);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Glockenkurve der Attraktivität${sc !== null ? ', deine Position ' + fmtF(sc / 10) + ' von 10' : ''}">${o}</svg>`;
  };
  draw();
  if (el._ro) el._ro.disconnect();
  if (window.ResizeObserver) { el._ro = new ResizeObserver(draw); el._ro.observe(el); }
}
function coinHtml(v, c) {
  const R = 58, C = 2 * Math.PI * R;
  return `<div class="coinw" aria-hidden="true"><svg viewBox="0 0 124 124"><circle cx="62" cy="62" r="${R}" fill="none" stroke="var(--line)" stroke-width="5"/><circle cx="62" cy="62" r="${R}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C * v / 100} ${C}" transform="rotate(-90 62 62)"/>${Array.from({length: 40}, (_, i) => { const a = i / 40 * 2 * Math.PI; return `<circle cx="${(62 + 51 * Math.cos(a)).toFixed(1)}" cy="${(62 + 51 * Math.sin(a)).toFixed(1)}" r="1.3" fill="rgba(70,40,12,.35)"/>`; }).join('')}</svg><div class="coin"><span>${Math.round(v)}</span></div></div>`;
}
/* Museumsbilder: laden nur, wo das Netz es erlaubt; sonst Bronze mit Spiegel */
function artHtml(key, style = '') {
  const a = AD.ART[key]; if (!a) return '';
  return `<figure class="art" data-art="${key}" style="${style}"><img data-src="${esc(a.src)}" alt="${esc(a.t + ', ' + a.d)}" style="object-position:${a.pos}" loading="lazy" referrerpolicy="no-referrer"><span class="fb" aria-hidden="true"><span>${AD.EMBLEM}</span></span></figure>`;
}
const artCap = key => { const a = AD.ART[key]; return a ? `<div class="cap" data-cap="${key}" hidden><b>${esc(a.t)}</b> · ${esc(a.d)} · ${esc(a.c)}</div>` : ''; };
function loadArt(root) {
  $$('figure.art img[data-src]', root).forEach(img => {
    const fig = img.closest('figure');
    img.addEventListener('load', () => { fig.classList.add('ok'); const c = (fig.closest('.card') || document).querySelector('[data-cap="' + fig.dataset.art + '"]'); if (c) c.hidden = false; }, {once: true});
    img.addEventListener('error', () => fig.classList.remove('ok'), {once: true});
    img.src = img.dataset.src; img.removeAttribute('data-src');
  });
}

/* ---------- Dialog ---------- */
function openSheet(html, onBind) { const sh = $('#sheet'); sh.onclick = sh.oninput = sh.onchange = null; sh.innerHTML = html; $('#sheetbg').classList.add('on'); sh.scrollTop = 0; document.body.style.overflow = 'hidden'; if (onBind) onBind(sh); }
function closeSheet() { $('#sheetbg').classList.remove('on'); $('#sheet').innerHTML = ''; document.body.style.overflow = ''; }
$('#sheetbg').addEventListener('click', e => { if (e.target.id === 'sheetbg' || e.target.closest('[data-close]')) closeSheet(); });
const sheetHead = t => `<div class="sh"><h2 class="grow" style="margin:0">${t}</h2><button class="btn s" data-close>Schließen</button></div>`;
function confirmSheet(title, text, btn, fn) {
  openSheet(`${sheetHead(esc(title))}<p>${esc(text)}</p><div class="row"><button class="btn p" id="cOk">${esc(btn)}</button><button class="btn" data-close>Abbrechen</button></div>`,
    sh => $('#cOk', sh).onclick = () => { closeSheet(); fn(); });
}

/* ---------- Navigation ---------- */
let view = 'home';
const TITLES = {home: 'Adonis', areas: 'Bereiche', scan: 'Analyse', routine: 'Routine', hist: 'Verlauf'};
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) go(b.dataset.v); });
function go(v) {
  view = v;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  $('#ttl').textContent = TITLES[v];
  window.scrollTo(0, 0);
  renderView();
}
function renderView() { ({home: renderHome, areas: renderAreas, scan: renderScan, routine: renderRoutine, hist: renderHist})[view](); }

/* ---------- Stärken und Schwächen ---------- */
function points() {
  const good = [], bad = [];
  AD.AREAS.forEach(a => {
    a.crit.forEach(c => { const s = critState(a.id, c.id); if (s === 'g') good.push({t: c.n, a, src: 'Eingeschätzt'}); if (s === 'b') bad.push({t: c.n, a, src: 'Eingeschätzt', w: a.w}); });
    const r = cur(a);
    if (r !== null && r >= 8 && !a.crit.some(c => critState(a.id, c.id) === 'g')) good.push({t: a.n + ' (' + r + '/10)', a, src: 'Bereich'});
    if (r !== null && r <= 4 && !a.crit.some(c => critState(a.id, c.id) === 'b')) bad.push({t: a.n + ' (' + r + '/10)', a, src: 'Bereich', w: a.w});
  });
  const m = allMetrics();
  for (const grp of [m.front, m.side]) if (grp) for (const k in grp) {
    const x = grp[k], M = AD.METRICS[k];
    if (x.s >= 9.5) good.push({t: M.n + ': ' + fmt(x.v, M.fmt) + M.unit, a: AREA(M.area), src: 'Gemessen'});
    else if (x.s < 6) bad.push({t: M.n + ': ' + fmt(x.v, M.fmt) + M.unit, a: AREA(M.area), src: 'Gemessen', w: AREA(M.area).w * 0.6});
  }
  bad.sort((x, y) => (y.w || 0) - (x.w || 0));
  return {good, bad};
}
function levers() {
  return AD.AREAS.filter(a => cur(a) !== null).map(a => ({a, gain: (pot(a) - cur(a)) * a.w / 10}))
    .filter(x => x.gain > 0.05).sort((x, y) => y.gain - x.gain).slice(0, 3);
}
function firstSteps(a) {
  const bad = a.crit.filter(c => critState(a.id, c.id) === 'b');
  const src = bad.length ? bad : a.crit.filter(c => critState(a.id, c.id) !== 'g');
  return src.flatMap(c => c.tips).slice(0, 2);
}


/* =========================================================
   Checks: Basis festhalten, nach 3 Monaten neu fotografieren,
   neu bewerten, vergleichen und auswerten, was geholfen hat.
   ========================================================= */
const PHASE = 90;
const lastCheck = () => S.checks.length ? S.checks[S.checks.length - 1] : null;
const daysSince = t => Math.floor((parseDay(dayStr()) - parseDay(dayStr(new Date(t)))) / DAY);
function phaseInfo() {
  const c = lastCheck(); if (!c) return null;
  const d = daysSince(c.t) + 1, due = c.t + PHASE * DAY;
  return {c, day: d, left: Math.max(0, PHASE - d + 1), due, over: d > PHASE, n: S.checks.length};
}
function snapMetrics(phId, kind) {
  const ph = S.photos.find(p => p.id === phId); if (!ph || !S.marks[phId]) return null;
  const m = kind === 'front' ? frontMetrics(ph) : sideMetrics(ph); if (!m) return null;
  const o = {}; for (const k in m) o[k] = {v: m[k].v, s: m[k].s}; return o;
}
function baseMissing() {
  const miss = [];
  if (!latest('front')) miss.push('Frontfoto');
  if (!latest('side')) miss.push('Profilfoto');
  const un = AD.AREAS.filter(a => cur(a) === null);
  if (un.length) miss.push(un.length + ' ' + (un.length === 1 ? 'Bereich' : 'Bereiche') + ' bewerten');
  return miss;
}
function makeCheck(kind, photos) {
  const t = total();
  return {id: 'ck_' + uid(), t: Date.now(), kind, photos: clone(photos), rate: clone(S.rate), crit: clone(S.crit),
    metrics: {front: photos.front ? snapMetrics(photos.front, 'front') : null, side: photos.side ? snapMetrics(photos.side, 'side') : null},
    score: t ? Math.round(t.score * 10) / 10 : null, self: t ? Math.round(t.self * 10) / 10 : null, pot: t ? Math.round(t.pot * 10) / 10 : null};
}
function finalizeBase() {
  const miss = baseMissing();
  if (miss.length) { toast('Es fehlt noch: ' + miss.join(', ')); return; }
  confirmSheet('Bewertung abschließen?', 'Deine Fotos und Bewertungen werden als Ausgangspunkt gespeichert. Für die nächsten 3 Monate zeigt der Start deinen Fortschritt und deine Routine. Danach machst du neue Fotos und vergleichst ehrlich.', 'Abschließen und Phase starten', () => {
    S.checks.push(makeCheck('basis', {front: latest('front').id, side: latest('side').id}));
    save(); homeClassic = false; go('home'); toast('Ausgangspunkt gespeichert – deine 90 Tage beginnen heute');
  });
}

/* ---------- Auswertung: was hat geholfen? ---------- */
function analyze(prev, curC) {
  const t0 = prev.t, t1 = curC ? curC.t : Date.now(), days = Math.max(1, Math.round((parseDay(dayStr(new Date(t1))) - parseDay(dayStr(new Date(t0)))) / DAY));
  const dayKeys = []; for (let i = 0; i < days; i++) dayKeys.push(dayStr(new Date(parseDay(dayStr(new Date(t0))) + i * DAY)));
  const R = buildRoutine(), every = {}; [...R.due, ...R.later].forEach(x => every[x.id] = x.every);
  const names = {}; [...R.am, ...R.day, ...R.pm, ...R.due, ...R.later].forEach(x => names[x.id] = x);
  const stepRate = id => {
    const cnt = dayKeys.filter(k => (S.done[k] || {})[id]).length;
    const st = AD.STEPS.find(x => x.id === id), slot = st ? st.slot : (S.settings.custom.find(c => c.id === id) || {}).t;
    const exp = slot === 'due' || slot === 'wk' ? Math.max(1, days / (every[id] || 7)) : days;
    return {cnt, rate: Math.min(1, cnt / exp)};
  };
  const stepIds = [...new Set([...AD.STEPS.map(x => x.id), ...S.settings.custom.map(c => c.id)])];
  const steps = stepIds.map(id => {
    const st = AD.STEPS.find(x => x.id === id), r = stepRate(id), active = !!names[id];
    if (!r.cnt && !active) return null;
    const nm = names[id] ? names[id].n : st ? (typeof st.n === 'function' ? st.n(rctx()) : st.n) : (S.settings.custom.find(c => c.id === id) || {}).n;
    return {id, area: st ? st.area : '', n: nm, ...r};
  }).filter(Boolean);
  const coreIds = new Set(dailyCore(R).map(x => x.id));
  const core = steps.filter(x => coreIds.has(x.id));
  const adherence = core.length ? core.reduce((a, x) => a + x.rate, 0) / core.length : 0;
  // Herakles (gleiche Adresse): Nackentraining und Gewicht im Zeitraum
  let her = null;
  try {
    const h = JSON.parse(localStorage.getItem('lm_train_v1') || 'null');
    if (h) {
      const neckIds = new Set(['neck_curl', 'neck_ext', 'chin_tuck', 'face_pull', 'shrug', 'c_adonis_neck_side', 'c_adonis_wall_angel', 'c_adonis_ytw']);
      const ws = (h.workouts || []).filter(w => w.start >= t0 && w.start <= t1);
      const neck = ws.filter(w => (w.items || []).some(it => neckIds.has(it.ex))).length;
      const wl = (h.weights || []).filter(w => w.t >= t0 - 7 * DAY && w.t <= t1).sort((a, b) => a.t - b.t);
      const bf = (h.measures || []).filter(m => m.v && m.v.bf !== undefined && m.t >= t0 - 7 * DAY && m.t <= t1).sort((a, b) => a.t - b.t);
      her = {workouts: ws.length, neck, kg: wl.length >= 2 ? wl[wl.length - 1].kg - wl[0].kg : null, bf: bf.length >= 2 ? bf[bf.length - 1].v.bf - bf[0].v.bf : null};
    }
  } catch (e) {}
  const after = curC ? curC.rate : S.rate;
  const areas = AD.AREAS.map(a => {
    const b0 = prev.rate[a.id] ?? null, b1 = after[a.id] ?? null;
    const st = steps.filter(x => x.area === a.id).sort((x, y) => y.rate - x.rate);
    const adh = st.length ? st.reduce((s0, x) => s0 + x.rate, 0) / st.length : null;
    const prods = S.products.filter(p => p.area === a.id && p.since <= t1 && (!p.end || p.end >= t0));
    const lg = S.log.filter(l => l.area === a.id && l.v && l.t >= t0 && l.t <= t1).sort((x, y) => x.t - y.t);
    const md = [];
    for (const grp of ['front', 'side']) {
      const m0 = prev.metrics && prev.metrics[grp], m1 = curC ? curC.metrics && curC.metrics[grp] : null;
      if (m0 && m1) for (const k in m1) if (m0[k] && AD.METRICS[k].area === a.id) md.push({k, v0: m0[k].v, v1: m1[k].v, ds: m1[k].s - m0[k].s});
    }
    return {a, b0, b1, d: b0 !== null && b1 !== null ? b1 - b0 : null, st, adh, prods, lg: lg.length >= 2 ? {v0: lg[0].v, v1: lg[lg.length - 1].v, n: lg.length} : null, md};
  });
  const reasons = x => {
    const r = [];
    x.st.filter(s0 => s0.rate >= 0.5).slice(0, 3).forEach(s0 => r.push(`${s0.n} – ${Math.round(s0.rate * 100)} % der Zeit`));
    x.prods.slice(0, 2).forEach(p => r.push(`${p.n} (seit ${fmtD(p.since)})`));
    if (her) {
      if ((x.a.id === 'profil' || x.a.id === 'kiefer') && her.neck) r.push(`${her.neck} Trainings mit Nacken- oder Haltungsübungen in Herakles`);
      if ((x.a.id === 'fett' || x.a.id === 'kiefer') && her.kg !== null && her.kg < -0.5) r.push(`${fmt(Math.abs(her.kg), 1)} kg weniger Körpergewicht (Herakles)`);
      if ((x.a.id === 'fett' || x.a.id === 'kiefer') && her.bf !== null && her.bf < -0.5) r.push(`${fmt(Math.abs(her.bf), 1)} % weniger Körperfett (Herakles)`);
    }
    if (x.lg && x.lg.v1 > x.lg.v0) r.push(`Tagebuch: Zustand von ${x.lg.v0} auf ${x.lg.v1} gestiegen`);
    x.md.filter(m => m.ds > 0.3).forEach(m => r.push(`Messung ${AD.METRICS[m.k].n}: ${fmt(m.v0, AD.METRICS[m.k].fmt)} → ${fmt(m.v1, AD.METRICS[m.k].fmt)}${AD.METRICS[m.k].unit}`));
    return r;
  };
  const helped = areas.filter(x => x.d !== null && x.d > 0).sort((x, y) => y.d * y.a.w - x.d * x.a.w).map(x => ({...x, why: reasons(x)}));
  const notYet = areas.filter(x => x.d !== null && x.d <= 0 && (x.st.length || x.a.crit.some(c => critState(x.a.id, c.id) === 'b'))).map(x => ({...x,
    hint: x.adh === null ? 'Keine Routine-Schritte für diesen Bereich erledigt.' : x.adh < 0.5 ? `Routine hier nur zu ${Math.round(x.adh * 100)} % gemacht – das ist der Hebel, nicht neue Produkte.` : `Trotz ${Math.round(x.adh * 100)} % Routine noch keine sichtbare Veränderung. Realistische Zeit: ${x.a.time}. Bleib dran oder lass es ärztlich prüfen.`}))
    .sort((x, y) => y.a.w - x.a.w);
  return {days, adherence, steps, areas, helped, notYet, her};
}
function verdict(d) { return d >= 5 ? ['g', 'Deutlich verbessert'] : d >= 2 ? ['g', 'Verbessert'] : d > -2 ? ['y', 'Stabil'] : ['bad', 'Verschlechtert']; }

/* ---------- Ergebnisseite ---------- */
function resultHtml(prev, c, idx) {
  const A = analyze(prev, c), d = (c.score ?? 0) - (prev.score ?? 0), v = verdict(d);
  const rows = A.areas.filter(x => x.d !== null).sort((x, y) => y.d - x.d).map(x => {
    const w = Math.min(100, Math.abs(x.d) * 25);
    return `<div class="dl"><span>${esc(x.a.n)}</span><span class="dbar"><i class="${x.d > 0 ? 'up' : x.d < 0 ? 'down' : ''}" style="width:${x.d ? w : 2}%"></i></span><span class="dv">${x.b0} → <b>${x.b1}</b> <span class="${x.d > 0 ? 'pos' : x.d < 0 ? 'neg' : 'mut'}">${x.d > 0 ? '+' + x.d : x.d < 0 ? x.d : '±0'}</span></span></div>`;
  }).join('');
  const mrows = [];
  for (const grp of ['front', 'side']) {
    const m0 = prev.metrics && prev.metrics[grp], m1 = c.metrics && c.metrics[grp];
    if (m0 && m1) for (const k in m1) if (m0[k]) { const M = AD.METRICS[k], ds = m1[k].s - m0[k].s; mrows.push(`<tr><td>${esc(M.n)}</td><td class="n">${fmt(m0[k].v, M.fmt)}${M.unit} → ${fmt(m1[k].v, M.fmt)}${M.unit}</td><td class="n"><span class="${ds > 0.3 ? 'pos' : ds < -0.3 ? 'neg' : 'mut'}">${ds > 0.3 ? 'besser' : ds < -0.3 ? 'schlechter' : 'gleich'}</span></td></tr>`); }
  }
  return `<div class="card"><div class="row"><div class="grow"><div class="xs mut">${idx ? 'Check ' + idx : 'Check'} · ${fmtDL(c.t)} · nach ${A.days} Tagen</div><h2 style="margin:4px 0 0">${esc(v[1])}</h2></div><span class="chip ${v[0]}">${d >= 0 ? '+' : ''}${fmtF(d / 10)} Punkte</span></div>
      <div class="vs"><div>${coinHtml(prev.score || 0, 'var(--mut)')}<div class="xs mut">Vorher ${fmtF((prev.score || 0) / 10)}</div></div><span class="arrow">→</span><div>${coinHtml(c.score || 0, valCol((c.score || 0) / 10))}<div class="xs"><b>Jetzt ${fmtF((c.score || 0) / 10)}</b></div></div></div>
      <div class="bell" id="rsBell"></div>
      <p class="sm" style="margin:6px 0 0">Routine-Treue im Zeitraum: <b>${Math.round(A.adherence * 100)} %</b>${A.her ? ` · Herakles: ${A.her.workouts} Trainings${A.her.kg !== null ? `, ${A.her.kg > 0 ? '+' : ''}${fmt(A.her.kg, 1)} kg` : ''}` : ''}</p></div>
    ${c.photos.front && prev.photos.front ? `<div class="card"><h3>Vorher – Nachher</h3><div class="seg" id="rsSeg" style="margin:8px 0 10px"><button data-rk="front" class="on">Front</button>${c.photos.side && prev.photos.side ? '<button data-rk="side">Profil</button>' : ''}</div>
      <div class="cmp" id="rsCmp"><img id="rsA" alt="Vorher"><img id="rsB" class="after" alt="Nachher"><span class="bar" id="rsBar"></span><span class="tag" style="left:8px">${fmtD(prev.t)}</span><span class="tag" style="right:8px">${fmtD(c.t)}</span></div><p class="xs mut">Über das Bild wischen.</p></div>` : ''}
    <div class="card"><h3>Bereiche</h3><div class="dls">${rows}</div><p class="xs mut">Ehrlich: Selbstbewertungen schwanken um etwa einen Punkt. Glaub den Fotos und Messwerten mehr als einer einzelnen Zahl.</p></div>
    ${mrows.length ? `<div class="card"><h3>Messwerte</h3><table class="t">${mrows.join('')}</table></div>` : ''}
    <div class="card"><h3 style="color:var(--grn)">Was geholfen hat</h3>${A.helped.length ? A.helped.map(x => `<div class="why"><b>${esc(x.a.n)} <span class="pos">+${x.d}</span></b>${x.why.length ? `<ul class="tips">${x.why.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : '<p class="sm mut">Keine erledigten Routine-Schritte oder Einträge dazu – die Verbesserung kam von woanders (oder die Bewertung schwankt).</p>'}</div>`).join('') : '<p class="sm mut">In diesem Zeitraum hat sich kein Bereich verbessert.</p>'}
      <p class="xs mut">Zusammenhang, kein Beweis: Die App sieht nur, was du abgehakt und eingetragen hast.</p></div>
    ${A.notYet.length ? `<div class="card"><h3 style="color:var(--bad)">Was noch nicht wirkt</h3>${A.notYet.slice(0, 5).map(x => `<div class="why"><b>${esc(x.a.n)} ${x.d < 0 ? `<span class="neg">${x.d}</span>` : '<span class="mut">±0</span>'}</b><p class="sm" style="margin:4px 0">${esc(x.hint)}</p></div>`).join('')}</div>` : ''}
    ${A.steps.length ? `<details class="card"><summary style="cursor:pointer;font-weight:600">Routine im Detail (${A.steps.length} Schritte)</summary><table class="t" style="margin-top:8px">${A.steps.sort((x, y) => y.rate - x.rate).map(s0 => `<tr><td>${esc(s0.n)}</td><td class="n">${Math.round(s0.rate * 100)} %</td></tr>`).join('')}</table></details>` : ''}`;
}
function bindResult(sh, prev, c) {
  const b = $('#rsBell', sh); if (b) bell(b, {score: c.score || 0, pot: c.pot || 0, prev: prev.score || 0});
  const setup = async kind => {
    const a = await photoUrl(prev.photos[kind]), b2 = await photoUrl(c.photos[kind]); if (!$('#rsCmp', sh)) return;
    $('#rsA', sh).src = a || ''; $('#rsB', sh).src = b2 || '';
    const box = $('#rsCmp', sh), set = x => { const r = box.getBoundingClientRect(), p = clamp((x - r.left) / r.width * 100, 0, 100); $('#rsB', sh).style.clipPath = `inset(0 0 0 ${p}%)`; $('#rsBar', sh).style.left = p + '%'; };
    let on = false;
    box.onpointerdown = e => { on = true; try { box.setPointerCapture(e.pointerId); } catch (er) {} set(e.clientX); };
    box.onpointermove = e => { if (on) set(e.clientX); }; box.onpointerup = box.onpointercancel = () => { on = false; };
  };
  if ($('#rsCmp', sh)) setup('front');
  const seg = $('#rsSeg', sh); if (seg) seg.onclick = e => { const x = e.target.closest('[data-rk]'); if (!x) return; $$('[data-rk]', seg).forEach(y => y.classList.toggle('on', y === x)); setup(x.dataset.rk); };
}
function openCheckResult(i) {
  const c = S.checks[i], prev = S.checks[i - 1]; if (!c || !prev) return;
  openSheet(`${sheetHead('Ergebnis')}${resultHtml(prev, c, i)}<button class="btn full" data-close>Schließen</button>`, sh => bindResult(sh, prev, c));
}

/* ---------- Check-in: Schritt für Schritt ---------- */
function startCheck() {
  if (!S.checks.length) { finalizeBase(); return; }
  if (!S.draft) { S.draft = {t0: Date.now(), step: 0, photos: {}, rate: clone(S.rate)}; saveLocal(); }
  drawCheck();
}
function drawCheck() {
  const D = S.draft, prev = lastCheck(); if (!D || !prev) return;
  const steps = ['Fotos', 'Messpunkte', 'Bewerten', 'Ergebnis'];
  const head = `<div class="sh"><h2 class="grow" style="margin:0">Neuer Check</h2><button class="btn s" id="ckLater">Später</button></div>
    <div class="steps4">${steps.map((s0, i) => `<span class="${i === D.step ? 'on' : i < D.step ? 'done' : ''}">${i + 1}. ${s0}</span>`).join('')}</div>`;
  let body = '';
  if (D.step === 0) {
    body = `<p class="sm">Mach neue Fotos – <b>genau wie beim letzten Mal</b>: gleiches Licht, gleicher Abstand, gleiche Kopfhaltung, neutraler Ausdruck. Nur so ist der Vergleich ehrlich.</p>
      <div class="ckph">${['front', 'side'].map(k => `<div class="ckcol"><div class="xs mut">${k === 'front' ? 'Front' : 'Profil'} vorher (${fmtD(prev.t)})</div><div class="ckimg"><img data-shot-img="${esc(prev.photos[k] || '')}" alt="" hidden></div>
        <div class="xs mut" style="margin-top:6px">Jetzt</div><button class="ckimg add" data-ckadd="${k}">${D.photos[k] ? `<img data-shot-img="${esc(D.photos[k])}" alt="Neues Foto" hidden>` : '<span>+ Foto</span>'}</button></div>`).join('')}</div>
      <button class="btn p full" id="ckNext" ${D.photos.front ? '' : 'disabled'}>Weiter</button>${D.photos.front && !D.photos.side ? '<p class="xs mut">Ohne Profilfoto geht es auch, dann fehlt der Profilvergleich.</p>' : ''}`;
  } else if (D.step === 1) {
    const it = ['front', 'side'].filter(k => D.photos[k]).map(k => { const defs = k === 'front' ? AD.FRONT_PTS : AD.SIDE_PTS, mk = S.marks[D.photos[k]] || {}, n = defs.filter(d => mk[d.k]).length;
      return `<div class="hab"><span class="check ${n === defs.length ? 'on' : ''}">${n === defs.length ? '✓' : ''}</span><span><b>${k === 'front' ? 'Frontfoto' : 'Profilfoto'}</b><br><span class="xs mut">${n} von ${defs.length} Punkten${prev.photos[k] && S.marks[prev.photos[k]] && !n ? ' · werden vom letzten Mal übernommen' : ''}</span></span><button class="btn s p" data-ckmark="${k}">${n ? 'Bearbeiten' : 'Setzen'}</button></div>`; }).join('');
    body = `<p class="sm">Damit die Messwerte vergleichbar sind, setzt du die Punkte auf den neuen Fotos. Die Punkte vom letzten Mal werden übernommen – du schiebst sie nur an die richtige Stelle.</p>${it}
      <button class="btn p full" id="ckNext" style="margin-top:12px">Weiter</button><button class="btn g full" id="ckBack">Zurück</button>`;
  } else if (D.step === 2) {
    body = `<p class="sm">Bewerte jeden Bereich <b>so, wie er heute auf dem Foto aussieht</b> – nicht wie du ihn dir wünschst. Grau steht die Bewertung vom letzten Check.</p>
      <div class="ckth">${['front', 'side'].filter(k => D.photos[k] && prev.photos[k]).map(k => `<div class="ckimg sm"><img data-shot-img="${esc(prev.photos[k])}" alt="Vorher" hidden></div><div class="ckimg sm"><img data-shot-img="${esc(D.photos[k])}" alt="Jetzt" hidden></div>`).join('')}</div>
      ${AD.AREAS.map(a => { const p0 = prev.rate[a.id], v = D.rate[a.id] ?? p0 ?? 5, dd = p0 !== undefined ? v - p0 : 0;
        return `<div class="rr"><span><b style="font-weight:600">${esc(a.n)}</b><br><span class="xs mut">vorher ${p0 ?? '–'}</span></span><span class="stp"><button data-ckr="${a.id}" data-dv="-1" aria-label="${esc(a.n)} weniger">−</button><b>${v}</b><button data-ckr="${a.id}" data-dv="1" aria-label="${esc(a.n)} mehr">+</button></span><span class="dd ${dd > 0 ? 'pos' : dd < 0 ? 'neg' : 'mut'}">${dd > 0 ? '+' : ''}${dd || '±0'}</span></div>`; }).join('')}
      <button class="btn p full" id="ckNext" style="margin-top:12px">Auswerten</button><button class="btn g full" id="ckBack">Zurück</button>`;
  } else {
    const keep = clone(S.rate); S.rate = clone(D.rate);
    const c = makeCheck('check', {front: D.photos.front || null, side: D.photos.side || null});
    S.rate = keep;
    body = resultHtml(prev, c, S.checks.length) + `<button class="btn p full" id="ckSave">Check speichern und neue Phase starten</button><button class="btn g full" id="ckBack">Zurück</button>`;
    D._c = c;
  }
  openSheet(head + body, sh => {
    fillShots(sh);
    if (D.step === 3) bindResult(sh, prev, D._c);
    sh.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'ckLater') { closeSheet(); toast('Check gemerkt – du kannst später weitermachen'); renderView(); return; }
      if (b.id === 'ckBack') { D.step = Math.max(0, D.step - 1); saveLocal(); drawCheck(); return; }
      if (b.id === 'ckNext' && !b.disabled) { D.step++; saveLocal(); drawCheck(); return; }
      if (b.dataset.ckadd) { const k = b.dataset.ckadd; closeSheet(); pickPhoto(k, id => { D.photos[k] = id; saveLocal(); drawCheck(); }); return; }
      if (b.dataset.ckmark) {
        const k = b.dataset.ckmark, id = D.photos[k], seed = prev.photos[k] && S.marks[prev.photos[k]] ? clone(S.marks[prev.photos[k]]) : null;
        closeSheet(); openEditor(id, {seed, onDone: () => drawCheck()}); return;
      }
      if (b.dataset.ckr) { const a = b.dataset.ckr, p0 = prev.rate[a]; D.rate[a] = clamp((D.rate[a] ?? p0 ?? 5) + +b.dataset.dv, 1, 10); saveLocal(); const sc = $('#sheet').scrollTop; drawCheck(); $('#sheet').scrollTop = sc; return; }
      if (b.id === 'ckSave') {
        S.rate = clone(D.rate); const c = D._c; c.t = Date.now(); c.rate = clone(D.rate);
        S.checks.push(c); S.draft = null; save(); closeSheet(); homeClassic = false; go('home');
        toast('Check gespeichert – Phase ' + S.checks.length + ' beginnt');
      }
    };
  });
}

/* ---------- Startbildschirm in der Phase ---------- */
let homeClassic = false;
function renderPhase() {
  const el = $('#v-home'), P = phaseInfo(), t = total(), L = levers();
  const R = buildRoutine(), core = dailyCore(R), dn = core.filter(x => isDone(x.id)).length;
  const dueDate = new Date(P.due).toLocaleDateString('de-DE', {day: 'numeric', month: 'long', year: 'numeric'});
  const pct0 = Math.min(1, (P.day - 1) / PHASE), Rr = 52, C = 2 * Math.PI * Rr;
  // Konsequenz der letzten 7 Tage
  const last7 = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const k = dayStr(d), cr = dailyCore(buildRoutine(d)); last7.push({k, d, v: cr.length ? cr.filter(x => (S.done[k] || {})[x.id]).length / cr.length : 0}); }
  const A = analyze(P.c, null);
  let h = `<div class="card phase"><div class="pring" aria-hidden="true"><svg viewBox="0 0 124 124"><circle cx="62" cy="62" r="${Rr}" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="62" cy="62" r="${Rr}" fill="none" stroke="var(--red)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C * pct0} ${C}" transform="rotate(-90 62 62)"/></svg><div class="pin"><span class="num">${Math.min(P.day, PHASE)}</span><small>von ${PHASE}</small></div></div>
    <div><div class="insc">ΦΑΣΙΣ ${['Α', 'Β', 'Γ', 'Δ', 'Ε', 'ϛ', 'Ζ', 'Η'][(P.n - 1) % 8]}</div><h2 style="margin:4px 0">${P.over ? 'Zeit für deinen Check' : 'Phase ' + P.n + ' läuft'}</h2>
    <p class="sm" style="margin:0">${P.over ? `Die 90 Tage sind um (Tag ${P.day}). Mach neue Fotos und vergleiche ehrlich.` : `Nächster Check am <b>${dueDate}</b> – noch ${P.left} ${P.left === 1 ? 'Tag' : 'Tage'}.`}</p></div>
    ${P.over ? '<button class="btn p full" id="phCheck" style="grid-column:1/-1">Jetzt neue Fotos machen</button>' : ''}</div>`;
  if (S.draft) h += `<div class="card plaque"><h3>Check angefangen</h3><p class="sm" style="margin:6px 0 10px">Du hast einen Check begonnen, aber noch nicht abgeschlossen.</p><button class="btn p full" id="phResume">Weitermachen</button></div>`;
  const open = ['am', 'day', 'pm'].flatMap(k => R[k].filter(x => !x.optional && !x.rest && !isDone(x.id))).concat(R.due.filter(x => !isDone(x.id)));
  h += `<div class="card"><div class="row"><h2 class="grow" style="margin:0">Heute</h2><span class="chip ${dn === core.length ? 'g' : ''}">${dn} von ${core.length}</span></div>
    <div class="progress"><i style="width:${core.length ? dn / core.length * 100 : 0}%"></i></div>
    ${open.slice(0, 5).map(x => habRow(x)).join('') || '<p class="sm" style="color:var(--grn);font-weight:600">Alles erledigt. Stark.</p>'}
    <button class="btn full" data-go="routine" style="margin-top:10px">Ganze Routine</button></div>`;
  h += `<div class="card"><h2>Konsequenz</h2><div class="w7">${last7.map(x => `<span title="${x.k}"><i style="height:${Math.max(4, x.v * 100)}%;background:${x.v >= 0.8 ? 'var(--grn)' : x.v >= 0.5 ? 'var(--yel)' : 'var(--bad)'}"></i><b>${AD.DOW[(x.d.getDay() + 6) % 7]}</b></span>`).join('')}</div>
    <div class="kpis" style="margin:12px 0 0"><div class="kpi"><div class="n">${Math.round(A.adherence * 100)} %</div><div class="k">Routine in dieser Phase</div></div><div class="kpi"><div class="n">${streak()}</div><div class="k">Tage in Folge</div></div><div class="kpi"><div class="n">${S.log.filter(l => l.t >= P.c.t).length}</div><div class="k">Tagebuch-Einträge</div></div></div>
    <p class="xs mut" style="margin:10px 0 0">${A.adherence >= 0.8 ? 'Sehr konsequent. Genau so entstehen sichtbare Ergebnisse.' : A.adherence >= 0.5 ? 'Solide, aber da geht mehr. Konsequenz schlägt jedes Produkt.' : 'Ehrlich: Mit unter 50 % Routine wirst du beim Check wenig Veränderung sehen.'}</p></div>`;
  if (L.length) h += `<div class="card"><h2>Fokus dieser Phase</h2>${L.map((x, i) => { const st = firstSteps(x.a); return `<button class="lev" data-area="${x.a.id}"><span class="no">${i + 1}</span><span><b>${esc(x.a.n)}</b> <span class="chip">${cur(x.a)} → ${fmtF(pot(x.a))}</span><br><span class="xs mut">${esc(st[0] || x.a.honest)}</span></span><span class="mut">›</span></button>`; }).join('')}</div>`;
  const prevC = S.checks.length >= 2 ? S.checks[S.checks.length - 2] : null;
  h += `<div class="card"><div class="row"><div class="grow"><div class="xs mut">${P.c.kind === 'basis' ? 'Ausgangspunkt' : 'Letzter Check'} vom ${fmtDL(P.c.t)}</div><h3 style="margin-top:2px">Bewertung ${fmtF((P.c.score || 0) / 10)} · Potenzial ${fmtF((P.c.pot || 0) / 10)}</h3>${prevC ? `<div class="sm mut">Davor ${fmtF((prevC.score || 0) / 10)} – ${(P.c.score - prevC.score) >= 0 ? '+' : ''}${fmtF((P.c.score - prevC.score) / 10)}</div>` : ''}</div>${t ? `<div class="coin sm-coin"><span>${fmtF(t.score / 10)}</span></div>` : ''}</div>
    <div class="grid2" style="margin-top:12px"><button class="btn" id="phClassic">Fotos & Übersicht</button><button class="btn" id="phCheckNow">${P.over ? 'Check starten' : 'Zwischen-Check'}</button></div>
    ${prevC ? '<button class="btn g full" id="phLastRes">Ergebnis des letzten Checks</button>' : ''}</div>`;
  el.innerHTML = h;
}
$('#v-home').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'phCheck' || b.id === 'phCheckNow' || b.id === 'phResume' || b.id === 'ckStart') return startCheck();
  if (b.id === 'phClassic') { homeClassic = true; renderHome(); window.scrollTo(0, 0); return; }
  if (b.id === 'phBack') { homeClassic = false; renderHome(); window.scrollTo(0, 0); return; }
  if (b.id === 'phLastRes') return openCheckResult(S.checks.length - 1);
  if (b.id === 'baseDone') return finalizeBase();
});

/* ---------- Start ---------- */
const SIL_FRONT = '<svg viewBox="0 0 100 120" fill="none" stroke="currentColor" stroke-width="3"><ellipse cx="50" cy="52" rx="28" ry="36"/><path d="M38 48h6M56 48h6M50 52v12M43 74q7 5 14 0M22 120c2-18 14-26 28-26s26 8 28 26"/></svg>';
const SIL_SIDE = '<svg viewBox="0 0 100 120" fill="none" stroke="currentColor" stroke-width="3"><path d="M40 18c18-4 34 8 34 26 0 6 4 10 6 14l-6 3c1 4 0 7-3 8 2 3 1 6-2 7-2 6-8 8-14 8l-2 14H26c4-10 2-20-4-30-8-14 0-46 18-50z"/><circle cx="62" cy="44" r="2" fill="currentColor"/></svg>';
let shotsToken = 0;
async function fillShots(root) {
  const tok = ++shotsToken;
  for (const el of $$('[data-shot-img]', root)) {
    const u = await photoUrl(el.dataset.shotImg); if (tok !== shotsToken) return;
    if (u) { el.src = u; el.hidden = false; }
  }
}
function shotHtml(kind) {
  const p = latest(kind), lab = kind === 'front' ? 'Frontansicht' : 'Seitenansicht', n = S.photos.filter(x => x.kind === kind).length;
  return `<button class="shot" data-shot="${kind}" aria-label="${lab}${p ? ' ändern' : ' hinzufügen'}">
    <span class="win">${p ? `<img data-shot-img="${esc(p.id)}" alt="${lab} vom ${fmtD(p.t)}" hidden>` : `<span class="ph">${kind === 'front' ? SIL_FRONT : SIL_SIDE}<span>Foto hinzufügen</span></span>`}</span>
    <span class="plq"><b>${lab}</b>${p ? fmtDL(p.t) + ' · ' + n + (n === 1 ? ' Aufnahme' : ' Aufnahmen') : 'noch leer'}</span></button>`;
}
function renderHome() {
  if (S.checks.length && !homeClassic) return renderPhase();
  const el = $('#v-home'), t = total(), P = points(), L = levers();
  const fresh = !S.photos.length && !Object.keys(S.rate).length;
  let h = S.checks.length ? `<div class="card plaque"><div class="row"><span class="grow sm">Übersicht deiner Fotos und Bewertung</span><button class="btn s p" id="phBack">Zurück zur Phase</button></div></div>` : '';
  h += `<div class="card hero"><div class="tx"><span class="gr" lang="grc">ΓΝΩΘΙ<br>ΣΑΥΤΟΝ</span><span class="sm"><b>Erkenne dich selbst.</b> Inschrift am Apollontempel in Delphi.</span><span class="xs mut">Ehrlich hinschauen, dann gezielt verbessern.</span></div>${artHtml('hero')}</div>
    <div class="shots">${shotHtml('front')}${shotHtml('side')}</div>`;
  if (fresh) h += `<div class="card"><h2>So startest du</h2><ol class="tips" style="font-size:15px">
      <li><b>Fotos:</b> Front- und Seitenansicht, Tageslicht, Kamera auf Augenhöhe, mindestens 1,5 m Abstand (oder Zoom), neutraler Ausdruck, Haare aus dem Gesicht.</li>
      <li><b>Bereiche bewerten:</b> ehrlich, 1–10, und pro Bereich einordnen, was gut ist und was nicht.</li>
      <li><b>Analyse:</b> Messpunkte auf deine Fotos setzen, die App berechnet Proportionen und Winkel.</li>
      <li><b>Routine:</b> Die App stellt dir daraus deine tägliche Routine zusammen.</li></ol>
      <button class="btn p full" data-go="areas">Mit der Bewertung beginnen</button></div>`;
  if (t) {
    const r = t.score / 10, tr = tier(r), pc = pct(t.score);
    h += `<div class="card"><div class="score">${coinHtml(t.score, valCol(r))}<div>
        <div class="xs mut">Gesamtbewertung</div>
        <div class="big">${fmtF(r)} <span style="font-size:20px" class="mut">/ 10</span></div>
        <div style="font-weight:600">${esc(tr[1])}${tr[2] ? ' · ' + esc(tr[2]) : ''}</div>
        <div class="sm mut">Attraktiver als etwa ${fmt(pc, pc > 99 ? 1 : 0)} % der Menschen</div></div></div>
      <div class="row" style="margin-top:12px"><span class="chip y">Potenzial ${fmtF(t.pot / 10)} / 10 (${Math.round(t.pot)})</span><span class="chip">+${fmtF((t.pot - t.score) / 10)} möglich</span>${t.cover < 100 ? `<span class="chip bad">${t.n} von ${AD.AREAS.length} Bereichen bewertet</span>` : ''}</div>
      ${t.ext !== null ? `<p class="sm" style="margin:10px 0 0">Selbst: <b>${fmtF(t.self / 10)}</b> · Fremd: <b>${fmtF(t.ext / 10)}</b> (${S.ext.length} ${S.ext.length === 1 ? 'Bewertung' : 'Bewertungen'}, fließen zu ${Math.round(t.we * 100)} % ein)${Math.abs(t.self - t.ext) >= 5 ? ` · Du schätzt dich ${t.self > t.ext ? 'höher' : 'niedriger'} ein als andere.` : ''}</p>` : ''}
      <div class="bell" id="bell"></div>
      <div class="legend"><span><i style="background:var(--red)"></i>Du heute</span><span><i style="background:var(--yel)"></i>Realistisches Potenzial ${S.settings.surgery ? 'mit Eingriffen' : 'ohne Eingriffe'}</span><span><i style="background:var(--ink);opacity:.15"></i>±1 und ±2 Standardabweichungen</span></div>
      <p class="note">Ehrlich bleiben: Die meisten Menschen bewerten sich etwa einen halben bis ganzen Punkt zu hoch. Hol dir neutrale Fremdbewertungen (unten), um das auszugleichen.</p></div>`;
  } else if (!fresh) h += `<div class="card"><h2>Gesamtbewertung</h2><div class="bell" id="bell"></div><p class="sm mut">Bewerte mindestens einen Bereich, dann siehst du deine Position auf der Glockenkurve.</p><button class="btn p full" data-go="areas">Bereiche bewerten</button></div>`;

  if (!S.checks.length && (t || S.photos.length)) {
    const miss = baseMissing();
    h += `<div class="card plaque"><h2>Bewertung abschließen</h2><p class="sm" style="margin:0 0 10px">Halte deinen Ausgangspunkt fest. Danach zeigt der Start 90 Tage lang deinen Fortschritt, und nach 3 Monaten vergleichst du mit neuen Fotos.</p>${miss.length ? `<p class="sm" style="margin:0 0 10px">Es fehlt noch: <b>${esc(miss.join(' · '))}</b></p>` : ''}<button class="btn p full" id="baseDone" ${miss.length ? 'disabled' : ''}>Ausgangspunkt speichern</button></div>`;
  }
  if (P.good.length || P.bad.length) {
    const li = (x, c) => `<li><span class="dot" style="background:${c}"></span><span class="grow"><b style="font-weight:600">${esc(x.t)}</b><br><span class="xs mut">${esc(x.a.n)} · ${esc(x.src)}</span></span></li>`;
    h += `<div class="card"><h2>Stärken und Schwachstellen</h2>
      <h3 style="color:var(--grn);margin-top:6px">Stärken</h3>${P.good.length ? `<ul class="pts">${P.good.slice(0, 8).map(x => li(x, 'var(--grn)')).join('')}</ul>` : '<p class="sm mut">Noch nichts als gut eingeordnet.</p>'}
      <h3 style="color:var(--bad);margin-top:14px">Schwachstellen</h3>${P.bad.length ? `<ul class="pts">${P.bad.slice(0, 8).map(x => li(x, 'var(--bad)')).join('')}</ul>` : '<p class="sm mut">Noch nichts als Problem eingeordnet.</p>'}</div>`;
  }
  if (L.length) h += `<div class="card"><h2>Deine größten Hebel</h2><p class="xs mut" style="margin-top:-6px">Wo du mit realistischem Aufwand am meisten Punkte gewinnst.</p>
    ${L.map((x, i) => { const st = firstSteps(x.a); return `<button class="lev" data-area="${x.a.id}"><span class="no">${i + 1}</span><span><b>${esc(x.a.n)}</b> <span class="chip y">+${fmtF(x.gain)} Gesamtpunkte</span><br><span class="xs mut">${esc(st[0] || x.a.honest)}</span></span><span class="mut">›</span></button>`; }).join('')}</div>`;

  if (t || S.photos.length) {
    const R = buildRoutine(), core = dailyCore(R), dn = core.filter(x => isDone(x.id)).length, p = R.c.p;
    const nowM = new Date().getHours() * 60 + new Date().getMinutes();
    const phase = nowM < AD.toMin(p.wake) + 90 ? 'am' : nowM < AD.toMin(R.pmStart) - 30 ? 'day' : 'pm';
    const order = phase === 'am' ? ['am', 'day', 'pm'] : phase === 'day' ? ['day', 'am', 'pm'] : ['pm', 'day', 'am'];
    const open = order.flatMap(k => R[k].filter(x => !x.optional && !x.rest && !isDone(x.id))).concat(R.due.filter(x => !isDone(x.id)));
    h += `<div class="card"><div class="row"><h2 class="grow" style="margin:0">Jetzt dran</h2><span class="chip ${dn === core.length ? 'g' : ''}">${dn} von ${core.length}</span></div>
    <p class="xs mut" style="margin:2px 0 0">${AD.SLOTS[phase]}${profileMissing().length ? ' · Steckbrief ausfüllen für eine genauere Routine' : ''}</p>
    <div class="progress"><i style="width:${core.length ? dn / core.length * 100 : 0}%"></i></div>
    ${open.slice(0, 4).map(x => habRow(x)).join('') || '<p class="sm" style="color:var(--grn);font-weight:600">Alles erledigt. Stark.</p>'}
    <button class="btn full" data-go="routine" style="margin-top:10px">Ganze Routine</button></div>`;
  }

  if (t) {
    const ex = S.ext.length ? S.ext.reduce((x, e) => x + e.v, 0) / S.ext.length : null;
    h += `<div class="card"><h2>Fremdbewertung</h2><p class="sm mut" style="margin-top:-6px">Lass dich von Menschen bewerten, die dir nichts schulden (z. B. anonym über Photofeeler oder ehrliche Bekannte). Das ist ehrlicher als jede Selbsteinschätzung.</p>
      ${ex !== null ? `<div class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="kpi"><div class="n">${fmtF(ex)}</div><div class="k">Ø Fremdbewertung</div></div><div class="kpi"><div class="n">${S.ext.length}</div><div class="k">Bewertungen</div></div></div>` : ''}
      <div class="grid2"><div><label class="l" for="exV">Bewertung (1–10)</label><input class="f" id="exV" inputmode="decimal" placeholder="z. B. 6,5"></div><div><label class="l" for="exS">Von wem / Quelle</label><input class="f" id="exS" placeholder="z. B. Photofeeler"></div></div>
      <button class="btn full" id="exAdd" style="margin-top:10px">Fremdbewertung speichern</button>
      ${S.ext.length ? `<table class="t" style="margin-top:10px"><tbody>${[...S.ext].reverse().map(e => `<tr><td>${fmtDL(e.t)}</td><td>${esc(e.src || '–')}</td><td class="n">${fmtF(e.v)}</td><td class="n"><button class="btn s g" data-delext="${esc(e.id)}">Löschen</button></td></tr>`).join('')}</tbody></table>` : ''}</div>`;
  }
  el.innerHTML = h;
  fillShots(el); loadArt(el);
  const b = $('#bell', el); if (b) bell(b, t);
}
$('#v-home').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.go) return go(b.dataset.go);
  if (b.dataset.shot) return shotMenu(b.dataset.shot);
  if (b.dataset.area) return openArea(b.dataset.area);
  if (b.dataset.hab) return toggleHabit(b.dataset.hab);
  if (b.dataset.step) return stepSheet(b.dataset.step);
  if (b.id === 'exAdd') {
    const v = parseFloat(String($('#exV').value).replace(',', '.'));
    if (!(v >= 1 && v <= 10)) { toast('Bitte eine Zahl von 1 bis 10 eingeben'); return; }
    S.ext.push({id: uid(), t: Date.now(), v: Math.round(v * 10) / 10, src: $('#exS').value.trim()}); save(); renderHome(); toast('Fremdbewertung gespeichert');
  }
  if (b.dataset.delext) { S.ext = S.ext.filter(x => x.id !== b.dataset.delext); save(); renderHome(); }
});
function shotMenu(kind) {
  const p = latest(kind), lab = kind === 'front' ? 'Frontansicht' : 'Seitenansicht';
  if (!p) return pickPhoto(kind, () => offerMarks(kind));
  const marked = !!latestMarked(kind) && latestMarked(kind).id === p.id;
  openSheet(`${sheetHead(lab)}<p class="sm mut" style="margin-top:-6px">Aktuelles Foto vom ${fmtDL(p.t)}.</p>
    <button class="btn p full" id="smNew">Neues Foto hinzufügen</button>
    <button class="btn full" id="smMark" style="margin-top:8px">${marked ? 'Messpunkte bearbeiten' : 'Messpunkte setzen (Analyse)'}</button>
    <button class="btn full" id="smHist" style="margin-top:8px">Alle Fotos und Vergleich</button>
    <div class="note">Für vergleichbare Fotos: gleiches Licht (Tageslicht von vorne), gleicher Abstand (mindestens 1,5 m oder 2× Zoom), Kamera auf Augenhöhe, ${kind === 'front' ? 'gerade in die Kamera schauen' : 'genau 90° zur Seite, Blick geradeaus'}, neutraler Ausdruck, Haare aus dem Gesicht.</div>`, sh => {
    $('#smNew', sh).onclick = () => { closeSheet(); pickPhoto(kind, () => offerMarks(kind)); };
    $('#smMark', sh).onclick = () => { closeSheet(); openEditor(p.id); };
    $('#smHist', sh).onclick = () => { closeSheet(); histKind = kind; go('hist'); };
  });
}
function offerMarks(kind) {
  const p = latest(kind); if (!p) return;
  openSheet(`${sheetHead('Foto gespeichert')}<p>Möchtest du jetzt die Messpunkte setzen? Das dauert etwa ${kind === 'front' ? '2' : '1'} Minuten und liefert Proportionen und Winkel.</p>
    <div class="row"><button class="btn p" id="omGo">Messpunkte setzen</button><button class="btn" data-close>Später</button></div>`, sh => { $('#omGo', sh).onclick = () => { closeSheet(); openEditor(p.id); }; });
}

/* ---------- Bereiche ---------- */
function renderAreas() {
  const el = $('#v-areas'), t = total();
  el.innerHTML = `<div class="card" style="padding:12px 16px"><div class="row"><span class="grow sm">${t ? `Gesamt <b>${fmtF(t.score / 10)}</b> · Potenzial <b>${fmtF(t.pot / 10)}</b>` : 'Tippe einen Bereich an und bewerte ihn ehrlich von 1 bis 10.'}</span>
    <label class="row sm" style="gap:6px"><input type="checkbox" id="surg" ${S.settings.surgery ? 'checked' : ''} style="width:20px;height:20px">Eingriffe einrechnen</label></div></div>` +
    AD.AREAS.map(a => {
      const c = cur(a), p = pot(a), nb = a.crit.filter(x => critState(a.id, x.id) === 'b').length, ng = a.crit.filter(x => critState(a.id, x.id) === 'g').length;
      return `<button class="card area" data-area="${a.id}">
        <span><b>${esc(a.n)}</b><br><span class="xs mut">Gewicht ${a.w} % · ${a.soft >= 2.5 ? 'gut veränderbar' : a.soft >= 1.2 ? 'teilweise veränderbar' : 'kaum veränderbar ohne Eingriff'}</span></span>
        <span style="text-align:right">${c !== null ? `<span class="val" style="color:${valCol(c)}">${c}</span><span class="mut"> → ${fmtF(p)}</span>` : '<span class="chip">Bewerten</span>'}</span>
        <span class="meter">${c !== null ? `<i style="width:${p * 10}%;background:repeating-linear-gradient(45deg,var(--yelbg) 0 4px,transparent 4px 8px);border-right:2px solid var(--yel)"></i><i style="width:${c * 10}%;background:${valCol(c)}"></i>` : ''}</span>
        ${nb || ng ? `<span class="row" style="grid-column:1/-1;gap:6px">${ng ? `<span class="chip g">${ng} gut</span>` : ''}${nb ? `<span class="chip bad">${nb} Problem${nb > 1 ? 'e' : ''}</span>` : ''}</span>` : ''}
      </button>`;
    }).join('') + `<p class="xs mut">Balken: heutiger Wert, gestreift das realistische Potenzial. Das Potenzial hängt davon ab, wie veränderbar ein Bereich ist und wie viele Probleme du dort eingeordnet hast.</p>`;
}
$('#v-areas').addEventListener('click', e => { const b = e.target.closest('[data-area]'); if (b) openArea(b.dataset.area); });
$('#v-areas').addEventListener('change', e => { if (e.target.id === 'surg') { S.settings.surgery = e.target.checked; save(); renderAreas(); toast(S.settings.surgery ? 'Potenzial inklusive ärztlicher Eingriffe' : 'Potenzial ohne Eingriffe'); } });

function openArea(id, keepScroll) {
  const a = AREA(id); if (!a) return;
  const sc = keepScroll ? $('#sheet').scrollTop : 0;
  const c = cur(a), p = pot(a), meas = areaMeasured(id);
  const logs = S.log.filter(x => x.area === id).sort((x, y) => y.t - x.t), prods = S.products.filter(x => x.area === id);
  const crit = a.crit.map(k => {
    const s = critState(id, k.id);
    const habs = (k.fix || []).map(h => AD.HABITS[h]).filter(Boolean);
    return `<div class="crit"><span><b style="font-weight:600">${esc(k.n)}</b></span>
      <span class="tri3" role="group" aria-label="${esc(k.n)}">${[['g', 'Gut'], ['n', 'Okay'], ['b', 'Problem']].map(([v, l]) => `<button class="${v} ${s === v ? 'on' : ''}" data-crit="${k.id}" data-st="${v}" aria-pressed="${s === v}">${l}</button>`).join('')}</span>
      ${s === 'b' || s === 'n' ? `<div style="grid-column:1/-1">${k.tips.length ? `<ul class="tips">${k.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${habs.length ? `<div class="row" style="gap:6px">${habs.map(hb => `<span class="chip b" style="white-space:normal">↻ ${esc(hb.n)}</span>`).join('')}</div>` : ''}</div>` : ''}</div>`;
  }).join('');
  const vals = logs.filter(x => x.v).sort((x, y) => x.t - y.t);
  openSheet(`${sheetHead(esc(a.n))}<p class="sm" style="margin-top:-4px">${esc(a.desc)}</p>
    <div class="note"><b>Ehrlich:</b> ${esc(a.honest)}</div>
    <div class="card"><div class="row"><h3 class="grow">Deine Bewertung</h3>${c !== null ? `<span class="num" style="font-size:26px;color:${valCol(c)}">${c}</span>` : ''}</div>
      <div class="rate" style="margin-top:10px">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button data-rate="${n}" class="${c === n ? 'on' : ''}" aria-label="${n} von 10">${n}</button>`).join('')}</div>
      <div class="row xs mut" style="justify-content:space-between;margin-top:4px"><span>schwach</span><span>Durchschnitt</span><span>herausragend</span></div>
      ${meas ? `<div class="row sm" style="margin-top:10px"><span class="grow">Messung (${meas.n} ${meas.n === 1 ? 'Kennzahl' : 'Kennzahlen'}, nur Geometrie): <b>${fmtF(meas.v)}</b></span><button class="btn s" data-take="${Math.round(meas.v)}">${Math.round(meas.v)} übernehmen</button></div>` : ''}
      ${c !== null ? `<div class="row" style="margin-top:12px"><span class="chip y">Potenzial ${fmtF(p)}</span><span class="xs mut">${esc(a.time)}</span></div>` : ''}</div>
    <div class="card"><h3>Was ist gut, was nicht?</h3><p class="xs mut" style="margin:2px 0 4px">Bei „Problem“ und „Okay“ zeigt die App, was du tun kannst. Probleme kommen automatisch in deine Routine.</p>${crit}</div>
    ${a.med.length ? `<details class="card"><summary style="cursor:pointer;font-weight:600">Ärztliche Optionen</summary><ul class="tips">${a.med.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="xs mut">Nur nach Beratung durch einen Facharzt. Eingriffe haben Risiken und Kosten. Ob sie ins Potenzial eingerechnet werden, stellst du unter Bereiche ein.</p></details>` : ''}
    <div class="card"><h3>Tagebuch</h3><p class="xs mut" style="margin:2px 0 8px">Was du machst, was du beobachtest, wie es heute aussieht.</p>
      <textarea class="f" id="lgT" rows="2" placeholder="${id === 'haut' ? 'z. B. 2 neue Pickel am Kinn, BPO seit 1 Woche' : 'Eintrag'}"></textarea>
      <div class="grid2" style="margin-top:8px"><div><label class="l" for="lgV">Zustand heute (optional)</label><select class="f" id="lgV"><option value="">–</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option>${n}</option>`).join('')}</select></div><div><label class="l" for="lgD">Datum</label><input class="f" type="date" id="lgD" value="${dayStr()}"></div></div>
      <button class="btn full" id="lgAdd" style="margin-top:8px">Eintrag speichern</button>
      ${vals.length >= 2 ? '<div class="fig" id="lgFig" style="height:150px;margin-top:10px"></div>' : ''}
      ${logs.slice(0, 20).map(x => `<div class="entry"><div class="row xs mut"><span class="grow">${fmtDL(x.t)}${x.v ? ' · Zustand ' + x.v + '/10' : ''}</span><button class="btn s g" data-dellog="${esc(x.id)}">Löschen</button></div><div class="sm" style="white-space:pre-wrap">${esc(x.text)}</div></div>`).join('')}</div>
    <div class="card"><h3>Produkte und Maßnahmen</h3><p class="xs mut" style="margin:2px 0 8px">Was du gerade anwendest. So weißt du später, was gewirkt hat.</p>
      <div class="row"><input class="f grow" id="prN" placeholder="${id === 'haut' ? 'z. B. Benzoylperoxid 5 %' : 'Produkt oder Maßnahme'}" style="width:auto"><button class="btn" id="prAdd">Hinzufügen</button></div>
      ${prods.length ? `<table class="t" style="margin-top:8px"><tbody>${prods.map(x => `<tr><td>${esc(x.n)}<br><span class="xs mut">seit ${fmtD(x.since)}${x.end ? ' · abgesetzt ' + fmtD(x.end) : ''}</span></td><td class="n"><button class="btn s" data-prtog="${esc(x.id)}">${x.end ? 'Wieder aktiv' : 'Absetzen'}</button> <button class="btn s g" data-prdel="${esc(x.id)}">Löschen</button></td></tr>`).join('')}</tbody></table>` : ''}</div>`, sh => {
    sh.scrollTop = sc;
    if (vals.length >= 2) chart($('#lgFig', sh), {label: 'Zustand ' + a.n, yMin: 0, yMax: 10, series: [{pts: vals.map(x => [x.t, x.v]), c: 'var(--red)', dots: true}], yFmt: v => fmt(v, 0)});
    sh.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.rate) { S.rate[id] = +b.dataset.rate; save(); openArea(id, true); renderView(); return; }
      if (b.dataset.take) { S.rate[id] = +b.dataset.take; save(); openArea(id, true); renderView(); toast('Messwert übernommen'); return; }
      if (b.dataset.crit) { const k = critKey(id, b.dataset.crit); if (S.crit[k] === b.dataset.st) delete S.crit[k]; else S.crit[k] = b.dataset.st; save(); openArea(id, true); renderView(); return; }
      if (b.id === 'lgAdd') {
        const text = $('#lgT', sh).value.trim(), v = $('#lgV', sh).value, d = $('#lgD', sh).value;
        if (!text && !v) { toast('Text oder Zustand eintragen'); return; }
        const t0 = d === dayStr() ? Date.now() : parseDay(d || dayStr());
        S.log.push({id: uid(), t: t0, area: id, text, v: v ? +v : null}); save(); openArea(id, true); toast('Eintrag gespeichert'); return;
      }
      if (b.dataset.dellog) { S.log = S.log.filter(x => x.id !== b.dataset.dellog); save(); openArea(id, true); return; }
      if (b.id === 'prAdd') { const n = $('#prN', sh).value.trim(); if (!n) { toast('Namen eingeben'); return; } S.products.push({id: uid(), area: id, n, since: Date.now(), end: null}); save(); openArea(id, true); return; }
      if (b.dataset.prtog) { const x = S.products.find(q => q.id === b.dataset.prtog); x.end = x.end ? null : Date.now(); if (!x.end) x.since = Date.now(); save(); openArea(id, true); return; }
      if (b.dataset.prdel) { S.products = S.products.filter(q => q.id !== b.dataset.prdel); save(); openArea(id, true); }
    };
  });
}

/* ---------- Routine: persönlich zusammengestellt ---------- */
const prof = () => Object.assign({}, AD.PROFILE_DEF, S.profile || {});
function profileMissing() {
  const p = prof(), f = S.settings.sex === 'f';
  return AD.PROFILE.filter(q => q.o && !q.type && !(q.male && f) && !(q.female && !f) && !p[q.k]).map(q => q.k);
}
function rctx(d = new Date()) {
  const st = (a, k) => critState(a, k);
  return {p: prof(), f: S.settings.sex === 'f', st, bad: (a, k) => st(a, k) === 'b', issue: (a, k) => { const x = st(a, k); return x === 'b' || x === 'n'; },
    r: a => S.rate[a] ?? null, dow: (d.getDay() + 6) % 7,
    wk: id => { const s0 = S.started[id]; return s0 ? Math.floor((parseDay(dayStr(d)) - parseDay(s0)) / (7 * DAY)) + 1 : 1; }};
}
const lastDone = id => { const l = S.lastLog[id] || []; return l.length ? Math.max(...l) : null; };
function buildRoutine(d = new Date()) {
  const c = rctx(d), p = c.p, out = {am: [], day: [], pm: [], due: [], later: []};
  const ap = AD.activePlan(c);
  if (ap.wantRet && !S.started.retinoid) { S.started.retinoid = dayStr(d); saveLocal(); }
  if (!ap.wantRet && S.started.retinoid && !S.settings.keepStart) { delete S.started.retinoid; saveLocal(); }
  const items = [];
  for (const st of AD.STEPS) {
    if (S.settings.habitsOff[st.id]) continue;
    let r = null; try { r = st.when(c); } catch (e) { r = null; }
    if (!r) continue;
    items.push({id: st.id, slot: st.slot, ord: st.ord || 0, min: st.min || 0, area: st.area, n: typeof st.n === 'function' ? st.n(c) : st.n, why: r.why, prio: r.prio, d: r.d || '', rest: !!r.rest, every: st.every ? st.every(c) : null});
  }
  S.settings.custom.forEach((x, i) => items.push({id: x.id, slot: x.t === 'wk' ? 'due' : x.t, ord: 90 + i, min: 2, area: '', n: x.n, why: 'Eigene Gewohnheit', prio: 50, own: true, every: x.t === 'wk' ? 7 : null}));
  // Zeitbudget morgens/abends: wichtigste Schritte zuerst, Pflicht ab Priorität 85
  for (const [slot, key] of [['am', 'tAm'], ['pm', 'tPm']]) {
    const l = items.filter(x => x.slot === slot).sort((x, y) => y.prio - x.prio), budget = +p[key] || 10;
    let used = 0;
    l.forEach(x => { if (x.prio >= 85 || x.rest || used + x.min <= budget) { if (!x.rest) used += x.min; } else x.optional = true; });
  }
  items.forEach(x => {
    if (x.slot !== 'due') { out[x.slot].push(x); return; }
    const ld = lastDone(x.id), ago = ld ? Math.floor((parseDay(dayStr(d)) - parseDay(dayStr(new Date(ld)))) / DAY) : null;
    x.ago = ago; x.doneToday = ago === 0;
    if (ago === null || ago >= x.every || x.doneToday) out.due.push(x); else { x.inDays = x.every - ago; out.later.push(x); }
  });
  ['am', 'day', 'pm'].forEach(k => out[k].sort((x, y) => x.ord - y.ord));
  out.due.sort((x, y) => y.prio - x.prio); out.later.sort((x, y) => x.inDays - y.inDays);
  // Uhrzeiten
  let t = AD.toMin(p.wake);
  out.am.filter(x => !x.optional).forEach(x => { x.at = AD.fromMin(t); t += x.min; });
  out.amEnd = AD.fromMin(t); out.amMin = t - AD.toMin(p.wake);
  const pmMin = out.pm.filter(x => !x.optional).reduce((a, x) => a + x.min, 0);
  let tp = AD.toMin(p.sleep) - 30 - pmMin;
  out.pmStart = AD.fromMin(tp); out.pmMin = pmMin;
  out.pm.filter(x => !x.optional && x.min).forEach(x => { x.at = AD.fromMin(tp); tp += x.min; });
  out.plan = ap; out.c = c;
  return out;
}
const isDone = id => !!(S.done[dayStr()] || {})[id];
function toggleHabit(id) {
  const d = dayStr(); S.done[d] = S.done[d] || {};
  const l = S.lastLog[id] = S.lastLog[id] || [];
  if (S.done[d][id]) { delete S.done[d][id]; S.lastLog[id] = l.filter(t => dayStr(new Date(t)) !== d); }
  else { S.done[d][id] = true; l.push(Date.now()); if (l.length > 60) l.splice(0, l.length - 60); }
  saveLocal(); renderView();
}
function dailyCore(R) { return [...R.am, ...R.day, ...R.pm].filter(x => !x.optional && !x.rest); }
function streak() {
  let n = 0;
  for (let d = new Date(); n < 999; d.setDate(d.getDate() - 1)) {
    const core = dailyCore(buildRoutine(new Date(d))); if (!core.length) break;
    const k = dayStr(d), dn = core.filter(h => (S.done[k] || {})[h.id]).length;
    if (dn / core.length >= 0.8) n++; else if (k !== dayStr()) break;
    if (n > 365) break;
  }
  return n;
}
function habRow(h, opt = {}) {
  const on = isDone(h.id), ar = h.area ? AREA(h.area) : null;
  return `<div class="hab ${h.rest ? 'rest' : ''}">${h.rest ? '<span class="check rest" aria-hidden="true">–</span>' : `<button class="check ${on ? 'on' : ''}" data-hab="${esc(h.id)}" aria-pressed="${on}" aria-label="${esc(h.n)} erledigt">${on ? '✓' : ''}</button>`}
    <button class="habt" data-step="${esc(h.id)}"><span class="hn">${esc(h.n)}</span>
      <span class="hw">${h.at && !opt.noTime ? `<b>${h.at}</b> · ` : ''}${h.own ? 'Eigene Gewohnheit' : 'Weil: ' + esc(h.why)}${h.every && opt.due ? ` · alle ${h.every} Tage` : ''}${opt.due && h.ago !== null && h.ago !== undefined && !h.doneToday ? ` · zuletzt vor ${h.ago} T.` : ''}${opt.due && (h.ago === null || h.ago === undefined) ? ' · noch nie' : ''}</span></button>
    ${h.min ? `<span class="hm">${h.min}′</span>` : '<span></span>'}</div>`;
}
let exSel = null;
function recommendedEx() {
  const ids = new Set();
  AD.AREAS.forEach(a => a.crit.forEach(c => { const s = critState(a.id, c.id); if (s === 'b' || s === 'n') (c.ex || []).forEach(x => ids.add(x)); }));
  ['profil', 'kiefer'].forEach(k => { const a = AREA(k); if (cur(a) !== null && cur(a) <= 6) ['neck_curl', 'neck_ext', 'chin_tuck'].forEach(x => ids.add(x)); });
  return ids;
}
function profileChips() {
  const p = prof(), f = S.settings.sex === 'f';
  return AD.PROFILE.filter(q => !(q.male && f) && !(q.female && !f) && p[q.k]).map(q => {
    const v = q.type === 'time' ? p[q.k] : ((q.o.find(o => o[0] === String(p[q.k])) || [])[1] || p[q.k]);
    return `<span class="chip">${esc(q.n)}: ${esc(v)}</span>`;
  }).join('');
}
function renderRoutine() {
  const el = $('#v-routine'), miss = profileMissing();
  const R = buildRoutine(), core = dailyCore(R), dn = core.filter(h => isDone(h.id)).length, st = streak(), p = R.c.p;
  const now = new Date(), wd = now.toLocaleDateString('de-DE', {weekday: 'long', day: 'numeric', month: 'long'});
  let h = '';
  if (miss.length) h += `<div class="card plaque"><h2>Dein Steckbrief fehlt</h2><p class="sm">Damit die Routine wirklich zu dir passt – Hauttyp, Bart, Haare, wann du aufstehst und wie viel Zeit du morgens und abends hast. Dauert eine Minute.</p><button class="btn p full" id="profEdit">Steckbrief ausfüllen</button></div>`;
  if (!S.settings.hideAthl) h += `<div class="card"><div class="athl">${artHtml('athletes')}<div><h3>Pflege hat Tradition</h3><p class="sm" style="margin:6px 0 0">Griechische Athleten ölten ihre Haut aus dem Aryballos und schabten sie danach mit der Strigilis sauber. Deine Routine ist dasselbe Prinzip – nur mit besserer Chemie.</p></div></div>${artCap('athletes')}<button class="btn g s" id="athlHide" style="margin-top:4px;padding:0">Ausblenden</button></div>`;
  h += `<div class="card dayhead"><div class="row"><div class="grow"><div class="xs mut">${esc(wd)}</div><h2 style="margin:2px 0 0">Dein Tag</h2></div><div class="coin sm-coin" aria-label="${dn} von ${core.length} erledigt"><span>${dn}<small>/${core.length}</small></span></div></div>
    <div class="progress"><i style="width:${core.length ? dn / core.length * 100 : 0}%"></i></div>
    <div class="row xs mut" style="margin-top:8px"><span>${st ? st + ' Tage in Folge' : 'Ab 80 % zählt ein Tag für deine Serie'}</span><span class="grow"></span><span>Morgens ${R.amMin} Min. · Abends ${R.pmMin} Min.</span></div></div>`;
  if (R.plan.wantRet || R.plan.wantBha) {
    h += `<div class="card"><h3>Wirkstoffplan dieser Woche</h3><p class="xs mut" style="margin:2px 0 8px">${R.plan.wantRet ? `Retinoid in Eingewöhnung, Woche ${Math.min(R.plan.week, 5)}${R.plan.week >= 5 ? '+' : ''}: langsam steigern, damit die Haut sich gewöhnt. ` : ''}${R.plan.sens ? 'Empfindliche Haut: etwas weniger Abende. ' : ''}Säure und Retinoid nie am selben Abend.</p>
      <div class="week">${R.plan.plan.map((t, i) => `<span class="wd ${i === R.c.dow ? 'today' : ''} ${t}"><b>${AD.DOW[i]}</b><i>${t === 'ret' ? 'Retinoid' : t === 'bha' ? 'BHA' : 'Pause'}</i></span>`).join('')}</div></div>`;
  }
  const slot = (k, title, sub) => {
    const l = R[k]; if (!l.length) return '';
    const main = l.filter(x => !x.optional), opt = l.filter(x => x.optional);
    return `<div class="card slot"><div class="row"><h2 class="grow" style="margin:0">${title}</h2><span class="xs mut">${sub}</span></div>
      ${main.map(x => habRow(x)).join('')}
      ${opt.length ? `<details class="opt"><summary>Wenn Zeit ist (${opt.length})</summary>${opt.map(x => habRow(x, {noTime: true})).join('')}</details>` : ''}</div>`;
  };
  h += slot('am', 'Morgens', `${p.wake}–${R.amEnd} · ${R.amMin} Min. von ${p.tAm}`);
  h += slot('day', 'Über den Tag', '');
  h += slot('pm', 'Abends', `ab ${R.pmStart} · ${R.pmMin} Min. von ${p.tPm}`);
  if (R.due.length || R.later.length) h += `<div class="card slot"><h2>Fällig</h2>${R.due.map(x => habRow(x, {due: true})).join('') || '<p class="sm mut">Heute ist nichts fällig.</p>'}
    ${R.later.length ? `<details class="opt"><summary>Demnächst (${R.later.length})</summary>${R.later.map(x => `<div class="hab"><span class="check rest" aria-hidden="true">${x.inDays}</span><button class="habt" data-step="${esc(x.id)}"><span class="hn">${esc(x.n)}</span><span class="hw">in ${x.inDays} ${x.inDays === 1 ? 'Tag' : 'Tagen'} · alle ${x.every} Tage</span></button><span></span></div>`).join('')}</details>` : ''}</div>`;
  const off = Object.keys(S.settings.habitsOff).filter(k => S.settings.habitsOff[k]);
  h += `<div class="card"><h2>Anpassen</h2>${miss.length ? '' : `<div class="row" style="gap:6px;margin-bottom:10px">${profileChips()}</div><button class="btn full" id="profEdit">Steckbrief ändern</button>`}
    <p class="xs mut" style="margin:10px 0 6px">Die Routine entsteht aus deinem Steckbrief und dem, was du in den Bereichen als Problem oder okay eingeordnet hast. Tippe einen Schritt an, um ihn zu erklären oder auszublenden.</p>
    <div class="row"><input class="f grow" id="ownN" placeholder="Eigene Gewohnheit" style="width:auto"><select class="f" id="ownT" style="width:auto"><option value="am">Morgens</option><option value="day">Über den Tag</option><option value="pm">Abends</option><option value="wk">Wöchentlich</option></select><button class="btn" id="ownAdd">Hinzufügen</button></div>
    ${S.settings.custom.length ? `<div class="row" style="gap:6px;margin-top:8px">${S.settings.custom.map(c => `<span class="chip">${esc(c.n)} <button data-delown="${esc(c.id)}" aria-label="${esc(c.n)} löschen" style="padding:0 2px">✕</button></span>`).join('')}</div>` : ''}
    ${off.length ? `<p class="xs mut" style="margin:10px 0 4px">Ausgeblendet:</p><div class="row" style="gap:6px">${off.map(k => { const s0 = AD.STEPS.find(x => x.id === k); return `<button class="chip" data-unhide="${esc(k)}">↺ ${esc(s0 ? (typeof s0.n === 'function' ? s0.n(R.c) : s0.n) : k)}</button>`; }).join('')}</div>` : ''}
    <button class="btn b full" id="toHabits" style="margin-top:12px">In Gewohnheits-App übernehmen</button>
    <p class="xs mut">Die Gewohnheits-App gibt es noch nicht. Die Routine wird mit Uhrzeiten und Abständen schon jetzt auf dem Gerät für sie bereitgelegt.</p></div>`;
  const rec = recommendedEx(); if (!exSel) exSel = new Set(rec.size ? rec : ['neck_curl', 'neck_ext', 'chin_tuck']);
  h += `<div class="card"><h2>Übungen für Herakles</h2><p class="sm mut" style="margin-top:-6px">Für Hals, Kieferlinie und Haltung. Vorausgewählt ist, was zu deinen Schwachstellen passt.</p>
    ${AD.EX.map(x => `<label class="exr"><input type="checkbox" data-exsel="${esc(x.id)}" ${exSel.has(x.id) ? 'checked' : ''}><span><b style="font-weight:600">${esc(x.n)}</b> ${rec.has(x.id) ? '<span class="chip y">empfohlen</span>' : ''}<br><span class="xs mut">${esc(x.de)} · ${x.sets} × ${x.min}–${x.max} · ${esc(x.why)}</span></span></label>`).join('')}
    <button class="btn p full" id="toHerakles" style="margin-top:12px">Ausgewählte in Herakles übernehmen</button>
    <p class="xs mut">Legt in Herakles die Vorlage „${esc(AD.HERAKLES_TPL.name)}“ an und fehlende Übungen als eigene Übungen. Funktioniert direkt, wenn beide Apps unter derselben GitHub-Pages-Adresse laufen.</p></div>`;
  el.innerHTML = h;
  loadArt(el);
}
$('#v-routine').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.hab) return toggleHabit(b.dataset.hab);
  if (b.dataset.step) return stepSheet(b.dataset.step);
  if (b.id === 'profEdit') return profileSheet();
  if (b.id === 'athlHide') { S.settings.hideAthl = true; save(); renderRoutine(); return; }
  if (b.dataset.unhide) { delete S.settings.habitsOff[b.dataset.unhide]; save(); renderRoutine(); return; }
  if (b.id === 'ownAdd') { const n = $('#ownN').value.trim(); if (!n) { toast('Text eingeben'); return; } S.settings.custom.push({id: 'u_' + uid(), n, t: $('#ownT').value}); save(); renderRoutine(); return; }
  if (b.dataset.delown) { S.settings.custom = S.settings.custom.filter(c => c.id !== b.dataset.delown); save(); renderRoutine(); return; }
  if (b.id === 'toHabits') return exportHabits();
  if (b.id === 'toHerakles') return exportHerakles();
});
$('#v-routine').addEventListener('change', e => { const x = e.target.dataset.exsel; if (x) { if (e.target.checked) exSel.add(x); else exSel.delete(x); } });
function stepSheet(id) {
  const R = buildRoutine(), all = [...R.am, ...R.day, ...R.pm, ...R.due, ...R.later], x = all.find(q => q.id === id); if (!x) return;
  const ar = x.area ? AREA(x.area) : null;
  openSheet(`${sheetHead(esc(AD.SLOTS[x.slot] || ''))}<h3 style="font-size:20px;line-height:1.25">${esc(x.n)}</h3>
    <p class="sm"><b>Warum bei dir:</b> ${esc(x.why)}</p>${x.d ? `<p class="sm">${esc(x.d)}</p>` : ''}
    <div class="row xs mut">${x.min ? `<span class="chip">${x.min} Min.</span>` : ''}${x.every ? `<span class="chip">alle ${x.every} Tage</span>` : ''}<span class="chip">Priorität ${x.prio}</span>${x.optional ? '<span class="chip y">passt nicht ins Zeitbudget</span>' : ''}</div>
    ${ar ? `<button class="btn full" id="stA" style="margin-top:12px">Zum Bereich ${esc(ar.n)}</button>` : ''}
    ${x.own ? '' : `<button class="btn d full" id="stOff" style="margin-top:8px">Aus meiner Routine ausblenden</button>`}`, sh => {
    const a = $('#stA', sh); if (a) a.onclick = () => openArea(x.area);
    const o = $('#stOff', sh); if (o) o.onclick = () => { S.settings.habitsOff[id] = true; save(); closeSheet(); renderView(); toast('Ausgeblendet. Unter „Anpassen“ wiederherstellen.'); };
  });
}
function profileSheet() {
  const f = S.settings.sex === 'f';
  S.profile = Object.assign({}, AD.PROFILE_DEF, S.profile || {});
  const draw = () => openSheet(`${sheetHead('Steckbrief')}<p class="sm mut" style="margin-top:-6px">Daraus baut Adonis deine Routine: welche Produkte, in welcher Reihenfolge, zu welcher Uhrzeit und wie viel in dein Zeitbudget passt.</p>
    ${AD.PROFILE.filter(q => !(q.male && f) && !(q.female && !f)).map(q => `<div class="pq"><div class="pqn">${esc(q.n)}${q.h ? `<span class="xs mut"> · ${esc(q.h)}</span>` : ''}</div>
      ${q.type === 'time' ? `<input class="f" type="time" data-pt="${q.k}" value="${esc(S.profile[q.k] || q.def)}" style="max-width:160px">` :
      `<div class="opts">${q.o.map(([v, l]) => `<button class="${String(S.profile[q.k]) === v ? 'on' : ''}" data-pk="${q.k}" data-pv="${v}">${esc(l)}</button>`).join('')}</div>`}</div>`).join('')}
    <button class="btn p full" data-close style="margin-top:14px">Fertig</button>`, sh => {
    sh.onclick = e => { const b = e.target.closest('button[data-pk]'); if (!b) return; S.profile[b.dataset.pk] = b.dataset.pv; save(); $$(`[data-pk="${b.dataset.pk}"]`, sh).forEach(x => x.classList.toggle('on', x === b)); renderView(); };
    sh.onchange = e => { const k = e.target.dataset.pt; if (k && e.target.value) { S.profile[k] = e.target.value; save(); renderView(); } };
  });
  draw();
}

/* ---------- Übergabe an andere Apps ---------- */
function exportHabits() {
  const R = buildRoutine();
  const list = [...R.am, ...R.day, ...R.pm, ...R.due, ...R.later].filter(h => !h.rest).map(h => ({id: 'adonis_' + h.id, n: h.n, t: h.slot === 'due' ? 'wk' : h.slot, at: h.at || null, every: h.every || null, optional: !!h.optional, why: h.why || '', area: h.area ? (AREA(h.area) || {}).n || '' : ''}));
  const pkg = {v: 2, from: 'adonis', at: Date.now(), wake: R.c.p.wake, sleep: R.c.p.sleep, habits: list};
  try { localStorage.setItem('lm_inbox_habits', JSON.stringify(pkg)); } catch (e) { toast('Konnte nicht gespeichert werden'); return; }
  const txt = ['am', 'day', 'pm'].map(k => AD.SLOTS[k] + ':\n' + list.filter(h => h.t === k).map(h => '• ' + (h.at ? h.at + ' ' : '') + h.n).join('\n')).join('\n\n') + '\n\nRegelmäßig:\n' + list.filter(h => h.t === 'wk').map(h => '• ' + h.n + (h.every ? ' (alle ' + h.every + ' Tage)' : '')).join('\n');
  openSheet(`${sheetHead('Für die Gewohnheits-App bereitgelegt')}<p>${list.length} Gewohnheiten mit Uhrzeiten und Abständen liegen auf diesem Gerät bereit. Sobald die Gewohnheits-App existiert und unter derselben Adresse läuft, übernimmt sie sie beim ersten Start.</p>
    <p class="sm mut">Bis dahin kannst du die Liste auch kopieren:</p><textarea class="f" rows="10" readonly id="hbTxt">${esc(txt)}</textarea>
    <button class="btn full" id="hbCopy" style="margin-top:8px">Liste kopieren</button>`, sh => { $('#hbCopy', sh).onclick = () => copyText(txt, $('#hbTxt', sh)); });
}
async function copyText(txt, ta) { try { await navigator.clipboard.writeText(txt); toast('Kopiert'); } catch (e) { ta.select(); toast('Text markiert: jetzt kopieren'); } }
function exportHerakles() {
  const chosen = AD.EX.filter(x => exSel.has(x.id));
  if (!chosen.length) { toast('Mindestens eine Übung auswählen'); return; }
  const tpl = {id: AD.HERAKLES_TPL.id, name: AD.HERAKLES_TPL.name, sub: AD.HERAKLES_TPL.sub,
    items: chosen.map((x, i) => ({ex: x.id, sets: x.sets, min: x.min, max: x.max, rest: x.rest, ss: false}))};
  const customs = chosen.filter(x => x.def).map(x => ({id: x.id, n: x.n, de: x.de, ...clone(x.def)}));
  let raw = null; try { raw = localStorage.getItem('lm_train_v1'); } catch (e) {}
  let st = null; try { st = raw ? JSON.parse(raw) : null; } catch (e) {}
  if (st && Array.isArray(st.templates)) {
    st.customEx = st.customEx || [];
    customs.forEach(c => { if (!st.customEx.some(x => x.id === c.id)) st.customEx.push(c); });
    const k = st.templates.findIndex(t => t.id === tpl.id);
    if (k >= 0) st.templates[k] = tpl; else st.templates.push(tpl);
    st.upd = st.upd || {}; st.upd.meta = Date.now();
    try { localStorage.setItem('lm_train_v1', JSON.stringify(st)); } catch (e) { toast('Herakles-Speicher voll'); return; }
    openSheet(`${sheetHead('In Herakles übernommen')}<p>Die Vorlage <b>${esc(tpl.name)}</b> mit ${chosen.length} Übungen ist jetzt in Herakles unter Training zu finden${customs.length ? `, ${customs.length} neue Übung${customs.length > 1 ? 'en' : ''} unter Übungen` : ''}.</p>
      <a class="btn p full" href="../herakles/" id="openHer">Herakles öffnen</a>
      <p class="xs mut">Der Link geht von einer Repo-Struktur …/adonis/ und …/herakles/ auf GitHub Pages aus. Passe ihn sonst in den Einstellungen an.</p>`, sh => { $('#openHer', sh).href = S.settings.heraklesUrl || '../herakles/'; });
    return;
  }
  // Herakles läuft nicht unter derselben Adresse: bereitlegen und als Text anbieten
  try { localStorage.setItem('lm_inbox_herakles', JSON.stringify({v: 1, from: 'adonis', at: Date.now(), template: tpl, customEx: customs})); } catch (e) {}
  const txt = tpl.name + '\n' + chosen.map(x => '• ' + x.n + ' – ' + x.sets + ' × ' + x.min + '–' + x.max + ', Pause ' + x.rest + ' s').join('\n');
  openSheet(`${sheetHead('Herakles nicht gefunden')}<p>Auf diesem Gerät gibt es unter dieser Adresse keine Herakles-Daten. Das passiert, wenn Herakles noch nie geöffnet wurde oder unter einer anderen Adresse läuft (z. B. als Claude-Artifact).</p>
    <p class="sm">So klappt es: Beide Apps im selben GitHub-Account über GitHub Pages veröffentlichen (z. B. <code>name.github.io/herakles</code> und <code>name.github.io/adonis</code>), Herakles einmal öffnen, dann hier erneut tippen.</p>
    <p class="sm mut">Bis dahin als Text:</p><textarea class="f" rows="8" readonly id="hkTxt">${esc(txt)}</textarea><button class="btn full" id="hkCopy" style="margin-top:8px">Plan kopieren</button>`, sh => { $('#hkCopy', sh).onclick = () => copyText(txt, $('#hkTxt', sh)); });
}

/* ---------- Analyse: Vorschau mit Messpunkten ---------- */
const TPL = {
  front: {tri: [50, 14], gla: [50, 40], pl: [37, 48], pr: [63, 48], exl: [28, 48], enl: [43, 48], enr: [57, 48], exr: [72, 48], zyl: [17, 58], zyr: [83, 58], all: [43, 72], alr: [57, 72], sn: [50, 76], chl: [40, 88], chr: [60, 88], sto: [50, 88], gol: [24, 100], gor: [76, 100], me: [50, 117]},
  side: {gla: [68, 40], prn: [88, 70], sn: [76, 76], ls: [79, 84], li: [78, 92], pog: [76, 104], me: [68, 113], cer: [55, 115], nk: [53, 129], go: [36, 101], ram: [34, 82]}
};
function schematic(kind, active) {
  const T = TPL[kind];
  const face = kind === 'front'
    ? '<ellipse cx="50" cy="66" rx="34" ry="53" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M18 46q2-34 32-34t32 34" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M30 42q8-4 15 0M55 42q7-4 15 0M30 48q7-4 14 0q-7 4-14 0M56 48q7-4 14 0q-7 4-14 0M47 56v14q-4 3 0 5h6q4-2 0-5V56M40 88q10 5 20 0q-10-3-20 0" fill="none" stroke="currentColor" stroke-width="1.2"/>'
    : '<path d="M44 12q22-2 26 26l-2 2q2 4 1 4l18 26q2 4-11 6q2 2 2 4l3 1q0 4-2 5l1 2q1 3-2 4l1 4q3 8-4 10l-10 3q-6 0-10 2l-2 18M30 128q-4-30 4-46q-8-30 10-70" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M34 82q1 12 2 19q16 10 32 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3"/><circle cx="73" cy="50" r="1.5" fill="currentColor"/>';
  const pts = Object.entries(T).map(([k, [x, y]]) => `<circle cx="${x}" cy="${y}" r="${k === active ? 4.2 : 2}" fill="${k === active ? 'var(--red)' : 'var(--mut)'}" ${k === active ? 'stroke="var(--card)" stroke-width="1.5"' : ''}/>`).join('');
  return `<svg viewBox="0 0 100 132" width="100%" height="100%" style="color:var(--mut)" aria-hidden="true">${face}${pts}</svg>`;
}
function drawMarks(ctx, ph, mk, sc, opt = {}) {
  const kind = ph.kind, P = {};
  for (const k in mk) P[k] = [mk[k][0] * ph.w * sc, mk[k][1] * ph.h * sc];
  ctx.lineWidth = Math.max(1.5, 2 * (opt.dpr || 1)); ctx.lineCap = 'round';
  const line = (a, b, c) => { if (!P[a] || !P[b]) return; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(...P[a]); ctx.lineTo(...P[b]); ctx.stroke(); };
  if (opt.lines) {
    if (kind === 'front') {
      const W = ph.w * sc;
      ['tri', 'gla', 'sn', 'me'].forEach(k => { if (P[k]) { ctx.strokeStyle = 'rgba(255,214,102,.75)'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(0, P[k][1]); ctx.lineTo(W, P[k][1]); ctx.stroke(); ctx.setLineDash([]); } });
      line('gla', 'me', 'rgba(255,255,255,.7)'); line('zyl', 'zyr', 'rgba(120,200,255,.9)'); line('gol', 'gor', 'rgba(120,200,255,.9)');
      line('enl', 'exl', 'rgba(255,120,140,.95)'); line('enr', 'exr', 'rgba(255,120,140,.95)'); line('chl', 'chr', 'rgba(255,255,255,.6)'); line('all', 'alr', 'rgba(255,255,255,.6)');
    } else {
      line('gla', 'sn', 'rgba(255,214,102,.9)'); line('sn', 'pog', 'rgba(255,214,102,.9)'); line('prn', 'pog', 'rgba(255,255,255,.7)');
      line('ram', 'go', 'rgba(120,200,255,.9)'); line('go', 'me', 'rgba(120,200,255,.9)'); line('me', 'cer', 'rgba(255,120,140,.95)'); line('cer', 'nk', 'rgba(255,120,140,.95)');
      line('prn', 'sn', 'rgba(255,255,255,.6)'); line('sn', 'ls', 'rgba(255,255,255,.6)');
    }
  }
  const r = (opt.r || 5) * (opt.dpr || 1);
  for (const k in P) {
    const on = k === opt.active;
    ctx.beginPath(); ctx.arc(P[k][0], P[k][1], on ? r * 1.5 : r, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ffd666' : 'rgba(255,255,255,.92)'; ctx.fill();
    ctx.lineWidth = 2 * (opt.dpr || 1); ctx.strokeStyle = on ? '#8f6a14' : '#b4263a'; ctx.stroke();
  }
}
let scanKind = 'front';
const scanSel = {front: null, side: null};
function renderScan() {
  const el = $('#v-scan'), list = S.photos.filter(p => p.kind === scanKind).sort((a, b) => b.t - a.t);
  let ph = list.find(p => p.id === scanSel[scanKind]) || list[0] || null;
  let h = `<div class="seg" id="scanSeg" style="margin-bottom:12px"><button data-k="front" class="${scanKind === 'front' ? 'on' : ''}">Frontansicht</button><button data-k="side" class="${scanKind === 'side' ? 'on' : ''}">Seitenansicht</button></div>`;
  if (!ph) {
    el.innerHTML = h + `<div class="card"><div class="refart">${artHtml(scanKind === 'front' ? 'front' : 'hero')}<div><h3>Proportionen messen</h3><p class="sm" style="margin:6px 0">Seit der Antike gelten bestimmte Verhältnisse als harmonisch – Bildhauer haben sie mit Zirkel und Lot gemessen. Adonis misst dein ${scanKind === 'front' ? 'Frontfoto' : 'Profilfoto'} genauso, ehrlich und als Orientierung.</p><button class="btn p" data-add="${scanKind}">Foto hinzufügen</button></div></div>${artCap(scanKind === 'front' ? 'front' : 'hero')}</div>`;
    loadArt(el);
    return;
  }
  const mk = S.marks[ph.id] || {}, defs = scanKind === 'front' ? AD.FRONT_PTS : AD.SIDE_PTS, nSet = defs.filter(d => mk[d.k]).length;
  const met = scanKind === 'front' ? frontMetrics(ph) : sideMetrics(ph);
  h += `${list.length > 1 ? `<select class="f" id="scanPh" style="margin-bottom:10px">${list.map(p => `<option value="${esc(p.id)}" ${p.id === ph.id ? 'selected' : ''}>Foto vom ${fmtDL(p.t)}${S.marks[p.id] ? ' · mit Messpunkten' : ''}</option>`).join('')}</select>` : ''}
    <div class="card" style="padding:10px"><div class="scanwrap" style="border-radius:10px"><canvas id="scanCv" aria-label="Foto mit Messpunkten"></canvas></div>
    <div class="row" style="margin-top:10px"><span class="grow sm mut">${nSet} von ${defs.length} Punkten gesetzt</span><button class="btn p" id="scanEdit">${nSet ? 'Punkte bearbeiten' : 'Punkte setzen'}</button></div></div>`;
  if (met) {
    const keys = scanKind === 'front' ? AD.FRONT_METRICS : AD.SIDE_METRICS, avg = keys.reduce((x, k) => x + met[k].s, 0) / keys.length;
    h += `<div class="card"><div class="row"><h2 class="grow" style="margin:0">Kennzahlen</h2><span class="chip ${avg >= 8 ? 'g' : avg >= 6 ? 'y' : 'bad'}">Ø ${fmtF(avg)} / 10</span></div>
      ${keys.map(k => metricRow(k, met[k])).join('')}</div>`;
  } else h += `<div class="card"><div class="refart" style="grid-template-columns:84px minmax(0,1fr)">${artHtml(scanKind === 'front' ? 'front' : 'hero')}<h3>So funktioniert die Analyse</h3></div><p class="sm">Du setzt ${defs.length} Punkte auf dein Foto, die App zeigt dir dabei auf einer Skizze, wo der Punkt liegt, und vergrößert die Stelle unter deinem Finger. Daraus berechnet sie ${scanKind === 'front' ? 'Gesichtsdrittel, Breite-Höhe-Verhältnis, Lidachse, Augenabstand, Kieferbreite, Nasen- und Mundproportionen und Symmetrie' : 'Profilwinkel, Kieferwinkel, Hals-Kinn-Winkel, Nasolabialwinkel und die E-Linie'}.</p></div>`;
  h += `<p class="note">Ehrlich: Messungen am Foto sind Schätzungen. Objektivverzerrung (Selfie aus Armlänge), Kopfneigung und Mimik verändern Werte um mehrere Prozent. Idealwerte stammen aus Studien und der Looksmaxxing-Community und sind Orientierung, kein Urteil. Knochenstruktur ist nur ein Teil – Haut, Haare, Körperfett und Ausdruck zählen genauso.</p>`;
  el.innerHTML = h;
  loadArt(el);
  drawPreview($('#scanCv'), ph);
}
function metricRow(k, x) {
  const M = AD.METRICS[k], [a, b] = idealOf(k), lo = a - 2.5 * M.tol, hi = b + 2.5 * M.tol, X = v => clamp((v - lo) / (hi - lo) * 100, 0, 100);
  const st = x.s >= 9.5 ? ['g', 'ideal'] : x.s >= 6 ? ['y', 'okay'] : ['bad', 'abweichend'];
  const extra = k === 'thirds' && x.extra ? ` <span class="xs mut">(${x.extra.map(v => fmt(v, 0) + ' %').join(' / ')})</span>` : k === 'tilt' && x.extra ? ` <span class="xs mut">(L ${fmt(x.extra[0], 1)}°, R ${fmt(x.extra[1], 1)}°)</span>` : '';
  return `<div class="mrow"><span><b style="font-weight:600">${esc(M.n)}</b>${extra}</span><span class="row" style="gap:6px"><span class="num" style="font-size:18px">${fmt(x.v, M.fmt)}${M.unit}</span><span class="chip ${st[0]}">${st[1]}</span></span>
    <span class="xs mut" style="grid-column:1/-1">${esc(M.d)} Ideal: ${fmt(a, M.fmt)}–${fmt(b, M.fmt)}${M.unit}</span>
    <span class="gauge"><span class="z" style="left:${X(a)}%;width:${X(b) - X(a)}%"></span><span class="m" style="left:${X(x.v)}%;background:${x.s >= 9.5 ? 'var(--grn)' : x.s >= 6 ? 'var(--yel)' : 'var(--bad)'}"></span></span></div>`;
}
async function drawPreview(cv, ph) {
  const u = await photoUrl(ph.id); if (!u || !cv.isConnected) return;
  const img = await loadImg(u).catch(() => null); if (!img || !cv.isConnected) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.parentElement.clientWidth, sc = W / ph.w;
  cv.width = Math.round(W * dpr); cv.height = Math.round(ph.h * sc * dpr); cv.style.height = Math.round(ph.h * sc) + 'px';
  const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, cv.width, cv.height);
  drawMarks(ctx, ph, S.marks[ph.id] || {}, sc * dpr, {lines: true, dpr, r: 3.5});
}
$('#v-scan').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.k) { scanKind = b.dataset.k; renderScan(); return; }
  if (b.dataset.add) return pickPhoto(b.dataset.add, id => { scanSel[b.dataset.add] = id; offerMarks(b.dataset.add); });
  if (b.id === 'scanEdit') { const id = $('#scanPh') ? $('#scanPh').value : (S.photos.filter(p => p.kind === scanKind).sort((x, y) => y.t - x.t)[0] || {}).id; if (id) openEditor(id); }
});
$('#v-scan').addEventListener('change', e => { if (e.target.id === 'scanPh') { scanSel[scanKind] = e.target.value; renderScan(); } });

/* ---------- Messpunkt-Editor ---------- */
function openEditor(photoId, opt = {}) {
  const ph = S.photos.find(p => p.id === photoId); if (!ph) return;
  const kind = ph.kind === 'side' ? 'side' : 'front', defs = kind === 'front' ? AD.FRONT_PTS : AD.SIDE_PTS;
  const pts = clone(S.marks[photoId] || opt.seed || {});
  const seeded = !S.marks[photoId] && !!opt.seed;
  let step = Math.max(0, defs.findIndex(d => !pts[d.k])); if (defs.every(d => pts[d.k])) step = 0;
  const ed = document.createElement('div'); ed.className = 'ed'; ed.setAttribute('role', 'dialog'); ed.setAttribute('aria-label', 'Messpunkte setzen');
  ed.innerHTML = `<div class="edtop"><button class="btn s" data-x="cancel">Abbrechen</button><div class="grow" style="text-align:center;font-weight:600" id="edCount"></div><button class="btn s p" data-x="save">Speichern</button></div>
    <div class="edstep"><div class="edsk" id="edSk"></div><div class="grow"><div style="font-weight:600" id="edName"></div><div class="xs mut" id="edHint"></div></div></div>
    <div class="edwrap" id="edWrap"><canvas id="edCv"></canvas><div class="loupe" id="edLp"><canvas width="240" height="240"></canvas></div></div>
    <div class="edbot"><button class="btn" data-x="prev">‹ Zurück</button><span class="grow xs mut" style="text-align:center">Tippen setzt den Punkt, Ziehen verschiebt ihn</span><button class="btn" data-x="next">Weiter ›</button></div>`;
  document.body.appendChild(ed); document.body.style.overflow = 'hidden';
  const cv = $('#edCv', ed), wrap = $('#edWrap', ed), lp = $('#edLp', ed), lcv = $('canvas', lp), ctx = cv.getContext('2d'), lctx = lcv.getContext('2d');
  let img = null, sc = 1, dpr = Math.min(2, window.devicePixelRatio || 1), drag = null, placed = false;
  const upd = () => {
    const d = defs[step];
    $('#edCount', ed).textContent = (step + 1) + ' / ' + defs.length + ' · ' + defs.filter(x => pts[x.k]).length + ' gesetzt';
    $('#edName', ed).textContent = d.n; $('#edHint', ed).textContent = d.h || '';
    $('#edSk', ed).innerHTML = schematic(kind, d.k);
    draw();
  };
  const layout = () => {
    if (!img) return;
    const W = wrap.clientWidth, H = wrap.clientHeight; sc = Math.min(W / ph.w, H / ph.h);
    cv.style.width = Math.round(ph.w * sc) + 'px'; cv.style.height = Math.round(ph.h * sc) + 'px';
    cv.width = Math.round(ph.w * sc * dpr); cv.height = Math.round(ph.h * sc * dpr); draw();
  };
  const draw = () => { if (!img) return; ctx.drawImage(img, 0, 0, cv.width, cv.height); drawMarks(ctx, ph, pts, sc * dpr, {active: defs[step].k, dpr, r: 5, lines: false}); };
  const pos = e => { const r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1), e.clientX - r.left, e.clientY - r.top]; };
  const loupe = (nx, ny, cx, cy) => {
    const Z = 3, S2 = 240, srcW = 120 / (Z * sc), sx = nx * ph.w, sy = ny * ph.h;
    lctx.fillStyle = '#000'; lctx.fillRect(0, 0, S2, S2);
    const k = img.naturalWidth / ph.w;
    lctx.drawImage(img, (sx - srcW / 2) * k, (sy - srcW / 2) * k, srcW * k, srcW * k, 0, 0, S2, S2);
    for (const key in pts) { const px = (pts[key][0] * ph.w - sx) / srcW * S2 + S2 / 2, py = (pts[key][1] * ph.h - sy) / srcW * S2 + S2 / 2; if (px > -10 && px < S2 + 10 && py > -10 && py < S2 + 10 && key !== drag) { lctx.beginPath(); lctx.arc(px, py, 6, 0, 7); lctx.fillStyle = 'rgba(255,255,255,.85)'; lctx.fill(); lctx.strokeStyle = '#b4263a'; lctx.lineWidth = 2; lctx.stroke(); } }
    lctx.strokeStyle = '#ffd666'; lctx.lineWidth = 2; lctx.beginPath(); lctx.moveTo(S2 / 2, S2 / 2 - 22); lctx.lineTo(S2 / 2, S2 / 2 + 22); lctx.moveTo(S2 / 2 - 22, S2 / 2); lctx.lineTo(S2 / 2 + 22, S2 / 2); lctx.stroke();
    const wr = wrap.getBoundingClientRect(), cr = cv.getBoundingClientRect(), ox = cr.left - wr.left + cx, oy = cr.top - wr.top + cy;
    let lx = ox - 60, ly = oy - 160; if (ly < 0) ly = oy + 40; lx = clamp(lx, 0, wr.width - 120);
    lp.style.left = lx + 'px'; lp.style.top = ly + 'px'; lp.style.display = 'block';
  };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); const [nx, ny, cx, cy] = pos(e), cur0 = defs[step].k;
    let best = null, bd = 20;
    for (const k in pts) { const d = Math.hypot(pts[k][0] * ph.w * sc - cx, pts[k][1] * ph.h * sc - cy); if (d < bd) { bd = d; best = k; } }
    if (!pts[cur0]) { drag = cur0; placed = true; pts[cur0] = [nx, ny]; }
    else if (best) { drag = best; placed = false; step = defs.findIndex(d => d.k === best); }
    else { drag = cur0; placed = false; pts[cur0] = [nx, ny]; }
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    upd(); loupe(pts[drag][0], pts[drag][1], cx, cy);
  });
  cv.addEventListener('pointermove', e => { if (!drag) return; e.preventDefault(); const [nx, ny, cx, cy] = pos(e); pts[drag] = [nx, ny]; draw(); loupe(nx, ny, cx, cy); });
  const end = () => {
    if (!drag) return; lp.style.display = 'none';
    if (placed) { const n = defs.findIndex((d, i) => i > step && !pts[d.k]); const n2 = n >= 0 ? n : defs.findIndex(d => !pts[d.k]); if (n2 >= 0) step = n2; }
    drag = null; placed = false; upd();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  const close = () => { window.removeEventListener('resize', layout); ed.remove(); document.body.style.overflow = ''; };
  ed.addEventListener('click', e => {
    const b = e.target.closest('button[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'prev') { step = (step - 1 + defs.length) % defs.length; upd(); }
    if (x === 'next') { step = (step + 1) % defs.length; upd(); }
    if (x === 'cancel') { close(); if (opt.onDone) opt.onDone(false); }
    if (x === 'save') {
      S.marks[photoId] = pts; save(); close(); scanKind = kind; scanSel[kind] = photoId;
      const done = defs.every(d => pts[d.k]);
      toast(done ? 'Messpunkte gespeichert – Kennzahlen berechnet' : 'Gespeichert. Es fehlen noch ' + defs.filter(d => !pts[d.k]).length + ' Punkte');
      if (opt.onDone) opt.onDone(true); else if (view !== 'scan') go('scan'); else renderScan();
    }
  });
  window.addEventListener('resize', layout);
  if (seeded) setTimeout(() => toast('Punkte vom letzten Check übernommen – zieh sie an die richtige Stelle'), 400);
  photoUrl(photoId).then(u => loadImg(u)).then(i => { img = i; layout(); upd(); }).catch(() => { toast('Foto konnte nicht geladen werden'); close(); });
  upd();
}

/* ---------- Verlauf ---------- */
let histKind = 'front', cmpA = null, cmpB = null;
function renderHist() {
  const el = $('#v-hist'), list = S.photos.filter(p => p.kind === histKind).sort((a, b) => b.t - a.t);
  const hs = [...S.hist].sort((a, b) => a.d < b.d ? -1 : 1);
  let h = `<div class="card"><h2>Bewertung im Verlauf</h2>${hs.length >= 2 ? '<div class="fig" id="hFig"></div><div class="legend"><span><i style="background:var(--red)"></i>Bewertung</span><span><i style="background:var(--yel)"></i>Potenzial</span></div>' : '<p class="sm mut">Sobald du an mindestens zwei Tagen bewertet hast, siehst du hier die Entwicklung.</p>'}</div>`;
  if (S.checks.length) h += `<div class="card"><div class="row"><h2 class="grow" style="margin:0">Checks</h2><button class="btn s p" id="hCheck">${S.draft ? 'Check fortsetzen' : 'Neuer Check'}</button></div>${S.checks.map((c, i) => { const p0 = S.checks[i - 1], d = p0 ? (c.score - p0.score) : null; return `<button class="lev" ${i ? `data-ck="${i}"` : 'disabled'}><span class="no">${i ? i : 'Α'}</span><span><b>${i ? 'Check ' + i : 'Ausgangspunkt'}</b> · ${fmtDL(c.t)}<br><span class="xs mut">Bewertung ${fmtF((c.score || 0) / 10)}${d !== null ? ` · <span class="${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}">${d >= 0 ? '+' : ''}${fmtF(d / 10)}</span>` : ''}</span></span><span class="mut">${i ? '›' : ''}</span></button>`; }).join('')}</div>`;
  h += `<div class="seg" id="hSeg" style="margin-bottom:12px"><button data-k="front" class="${histKind === 'front' ? 'on' : ''}">Front</button><button data-k="side" class="${histKind === 'side' ? 'on' : ''}">Profil</button></div>`;
  if (list.length >= 2) {
    if (!list.some(p => p.id === cmpA)) cmpA = list[list.length - 1].id;
    if (!list.some(p => p.id === cmpB)) cmpB = list[0].id;
    const opt = sel => list.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${fmtDL(p.t)}</option>`).join('');
    h += `<div class="card"><h2>Vorher – Nachher</h2><div class="grid2" style="margin-bottom:10px"><div><label class="l" for="cA">Vorher</label><select class="f" id="cA">${opt(cmpA)}</select></div><div><label class="l" for="cB">Nachher</label><select class="f" id="cB">${opt(cmpB)}</select></div></div>
      <div class="cmp" id="cmp"><img id="cmpA" alt="Vorher"><img id="cmpB" class="after" alt="Nachher"><span class="bar" id="cmpBar"></span><span class="tag" style="left:8px">Vorher</span><span class="tag" style="right:8px">Nachher</span></div>
      <p class="xs mut">Zum Vergleichen über das Bild wischen.</p></div>`;
  }
  h += `<div class="card"><div class="row"><h2 class="grow" style="margin:0">Fotos</h2><button class="btn s p" data-add="${histKind}">Foto hinzufügen</button></div>
    ${list.length ? `<div class="tl" style="margin-top:12px">${list.map(p => `<button data-ph="${esc(p.id)}"><img data-shot-img="${esc(p.id)}" alt="Foto vom ${fmtD(p.t)}" hidden><span>${fmtD(p.t)}</span></button>`).join('')}</div>` : '<div class="empty">Noch keine Fotos.</div>'}
    <p class="xs mut">Tipp: Jede Woche ein Foto unter gleichen Bedingungen. Veränderungen sieht man im Spiegel kaum, im Vergleich schon.</p></div>`;
  const logs = [...S.log].sort((a, b) => b.t - a.t).slice(0, 15);
  if (logs.length) h += `<div class="card"><h2>Letzte Tagebucheinträge</h2>${logs.map(x => `<button class="entry" data-area="${x.area}" style="width:100%;text-align:left"><div class="xs mut">${fmtDL(x.t)} · ${esc((AREA(x.area) || {}).n || '')}${x.v ? ' · Zustand ' + x.v + '/10' : ''}</div><div class="sm">${esc(x.text)}</div></button>`).join('')}</div>`;
  el.innerHTML = h;
  fillShots(el);
  if (hs.length >= 2) chart($('#hFig'), {label: 'Bewertung im Verlauf', series: [{pts: hs.map(x => [parseDay(x.d), x.p / 10]), c: 'var(--yel)', dash: '5 4', w: 2}, {pts: hs.map(x => [parseDay(x.d), x.s / 10]), c: 'var(--red)', dots: hs.length <= 30}], yFmt: v => fmt(v, 1)});
  if (list.length >= 2) setupCmp();
}
async function setupCmp() {
  const a = await photoUrl(cmpA), b = await photoUrl(cmpB); if (!$('#cmp')) return;
  $('#cmpA').src = a || ''; $('#cmpB').src = b || '';
  const box = $('#cmp'), set = x => { const r = box.getBoundingClientRect(), p = clamp((x - r.left) / r.width * 100, 0, 100); $('#cmpB').style.clipPath = `inset(0 0 0 ${p}%)`; $('#cmpBar').style.left = p + '%'; };
  let on = false;
  box.onpointerdown = e => { on = true; try { box.setPointerCapture(e.pointerId); } catch (er) {} set(e.clientX); };
  box.onpointermove = e => { if (on) set(e.clientX); };
  box.onpointerup = box.onpointercancel = () => { on = false; };
}
$('#v-hist').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.k) { histKind = b.dataset.k; renderHist(); return; }
  if (b.dataset.add) return pickPhoto(b.dataset.add);
  if (b.dataset.area) return openArea(b.dataset.area);
  if (b.dataset.ph) return photoSheet(b.dataset.ph);
  if (b.dataset.ck) return openCheckResult(+b.dataset.ck);
  if (b.id === 'hCheck') return startCheck();
});
$('#v-hist').addEventListener('change', e => { if (e.target.id === 'cA') { cmpA = e.target.value; setupCmp(); } if (e.target.id === 'cB') { cmpB = e.target.value; setupCmp(); } });
async function photoSheet(id) {
  const p = S.photos.find(x => x.id === id); if (!p) return;
  const u = await photoUrl(id);
  openSheet(`${sheetHead(fmtDL(p.t))}<img src="${esc(u || '')}" alt="Foto" style="width:100%;border-radius:12px;display:block">
    <label class="l" for="phN">Notiz</label><input class="f" id="phN" value="${esc(p.note || '')}" placeholder="z. B. Woche 4, 14 % Körperfett">
    <div class="grid2" style="margin-top:10px"><button class="btn" id="phMark">Messpunkte</button><button class="btn" id="phKind">Als ${p.kind === 'front' ? 'Profil' : 'Front'} markieren</button></div>
    <button class="btn d full" id="phDel" style="margin-top:10px">Foto löschen</button>`, sh => {
    $('#phN', sh).onchange = e => { p.note = e.target.value.trim(); save(); };
    $('#phMark', sh).onclick = () => { closeSheet(); openEditor(id); };
    $('#phKind', sh).onclick = () => { p.kind = p.kind === 'front' ? 'side' : 'front'; delete S.marks[id]; save(); closeSheet(); renderView(); toast('Zugeordnet. Messpunkte bitte neu setzen.'); };
    $('#phDel', sh).onclick = () => confirmSheet('Foto löschen?', 'Das Foto und seine Messpunkte werden von diesem Gerät gelöscht.', 'Löschen', async () => { await deletePhoto(id); renderView(); toast('Foto gelöscht'); });
  });
}

/* ---------- Einstellungen und Daten ---------- */
function setLogo() { if (!S.settings.logoV3) { S.settings.logo = 'diadumenos'; S.settings.logoV3 = true; saveLocal(); } if (!AD.LOGOS[S.settings.logo]) S.settings.logo = 'diadumenos'; $('#emb').innerHTML = AD.LOGOS[S.settings.logo].svg; $('#emb').classList.add('sq'); }
const SKINS = [
  {id: 'auto', n: 'Automatisch', d: 'Tagsüber Parischer Marmor, nachts Basalt & Bronze – folgt dem Handy', c: ['#f3efe6', '#8b5a26', '#15120f']},
  {id: 'parisch', n: 'Parischer Marmor', d: 'Weißer Marmor von der Insel Paros mit Bronze, wie im Museum', c: ['#f3efe6', '#8b5a26', '#2a4a94']},
  {id: 'nacht', n: 'Basalt & Bronze', d: 'Dunkel, wie ein Museumssaal nach Schließung', c: ['#15120f', '#d39b5b', '#93aae8']},
  {id: 'polychrom', n: 'Polychrom', d: 'Antike Statuen waren bemalt: Ägyptisch Blau, Zinnober und Ocker', c: ['#f3efe6', '#23418f', '#b33a24']}
];
function applySkin(id) {
  if (!SKINS.some(s0 => s0.id === id)) id = 'auto';
  try { localStorage.setItem('ad_skin', id); } catch (e) {}
  let k = id; if (k === 'auto') k = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'nacht' : 'parisch';
  document.documentElement.dataset.skin = k;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = k === 'nacht' ? '#15120f' : '#f3efe6';
}
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if ((S.settings.skin || 'auto') === 'auto') applySkin('auto'); }); } catch (e) {}
async function openSettings() {
  const cur0 = S.settings.skin || 'auto';
  let est = ''; try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); est = fmt((e.usage || 0) / 1048576, 1) + ' MB belegt'; } } catch (e) {}
  let persisted = false; try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch (e) {}
  openSheet(`${sheetHead('Einstellungen')}
    <h3 style="margin:4px 0 8px">Bewertung</h3>
    <div class="card"><label class="l" style="margin-top:0">Idealwerte für</label><div class="seg" id="sexSeg"><button data-sex="m" class="${S.settings.sex === 'm' ? 'on' : ''}">Männer</button><button data-sex="f" class="${S.settings.sex === 'f' ? 'on' : ''}">Frauen</button></div>
      <label class="row sm" style="margin-top:12px;gap:8px"><input type="checkbox" id="setSurg" ${S.settings.surgery ? 'checked' : ''} style="width:22px;height:22px">Ärztliche Eingriffe ins Potenzial einrechnen</label>
      <details style="margin-top:10px"><summary class="sm" style="cursor:pointer;font-weight:600">Wie wird bewertet?</summary><div class="sm mut">
      <p>Jeder Bereich bekommt von dir 1–10 Punkte und hat ein Gewicht (Haut 13 %, Haare 12 %, Kiefer 12 % …). Daraus entsteht die Gesamtbewertung 1–100 bzw. 1–10.</p>
      <p>Die Glockenkurve nimmt an, dass Attraktivität in der Bevölkerung normalverteilt ist: 5 = Durchschnitt, Standardabweichung 1,5 Punkte. 6,5 entspricht damit etwa Top 16 %, 8 etwa Top 2 %.</p>
      <p>Potenzial: Pro Bereich ist hinterlegt, wie viel sich ohne (oder mit) Eingriff realistisch ändern lässt. Je mehr Probleme du einordnest, desto mehr Luft nach oben; je höher du schon bist, desto weniger.</p>
      <p>Fremdbewertungen fließen mit bis zu 50 % ein (17 % pro Bewertung).</p></div></details></div>
    <h3 style="margin:14px 0 8px">Symbol</h3>
    <div class="logos">${Object.entries(AD.LOGOS).map(([k, L]) => `<button class="skin ${(S.settings.logo || 'diadumenos') === k ? 'on' : ''}" data-logo="${k}"><span class="lg">${L.svg}</span><span><b>${esc(L.n)}</b><br><span class="xs mut">${esc(L.d)}</span></span><span class="chip ${(S.settings.logo || 'diadumenos') === k ? 'g' : ''}">${(S.settings.logo || 'diadumenos') === k ? 'Aktiv' : 'Wählen'}</span></button>`).join('')}</div>
    <h3 style="margin:14px 0 8px">Design</h3>
    ${SKINS.map(s => `<button class="skin ${s.id === cur0 ? 'on' : ''}" data-skin="${s.id}"><span class="sw" aria-hidden="true">${s.c.map(c => `<i style="background:${c}"></i>`).join('')}</span><span><b>${esc(s.n)}</b><br><span class="xs mut">${esc(s.d)}</span></span><span class="chip ${s.id === cur0 ? 'g' : ''}">${s.id === cur0 ? 'Aktiv' : 'Wählen'}</span></button>`).join('')}
    <h3 style="margin:14px 0 8px">Verknüpfung</h3>
    <div class="card"><label class="l" for="herU" style="margin-top:0">Adresse von Herakles</label><input class="f" id="herU" value="${esc(S.settings.heraklesUrl || '../herakles/')}"><p class="xs mut">Für den Link nach dem Übernehmen von Übungen.</p></div>
    <h3 style="margin:14px 0 8px">Daten</h3>
    <div class="card"><p class="sm" style="margin-top:0">Alles bleibt auf diesem Handy: Werte im Browser-Speicher, Fotos in der lokalen Datenbank. Nichts wird hochgeladen. ${est ? '<br><span class="mut">' + est + (persisted ? ' · vor automatischem Löschen geschützt' : '') + '</span>' : ''}</p>
      <p class="xs mut">Auf dem iPhone: App über „Teilen → Zum Home-Bildschirm“ installieren, sonst kann Safari die Daten nach längerer Nichtnutzung löschen. Regelmäßig eine Sicherung machen.</p>
      <button class="btn b full" id="bkExp">Sicherung als Datei speichern (mit Fotos)</button>
      <button class="btn full" id="bkImp" style="margin-top:8px">Sicherung laden</button>
      <button class="btn d full" id="wipe" style="margin-top:8px">Alle Daten löschen</button></div>`, sh => {
    sh.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.sex) { S.settings.sex = b.dataset.sex; save(); openSettings(); renderView(); return; }
      if (b.dataset.logo) { S.settings.logo = b.dataset.logo; save(); setLogo(); openSettings(); toast('Symbol: ' + AD.LOGOS[b.dataset.logo].n); return; }
      if (b.dataset.skin) { applySkin(b.dataset.skin); S.settings.skin = b.dataset.skin; save(); openSettings(); renderView(); return; }
      if (b.id === 'bkExp') return exportBackup();
      if (b.id === 'bkImp') { $('#backupIn').click(); return; }
      if (b.id === 'wipe') return confirmSheet('Alle Daten löschen?', 'Bewertungen, Fotos, Tagebuch und Routine werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.', 'Endgültig löschen', async () => {
        for (const p of S.photos) await idb.del(p.id);
        S = blank(); saveLocal(); renderView(); toast('Alle Daten gelöscht');
      });
    };
    sh.onchange = e => {
      if (e.target.id === 'setSurg') { S.settings.surgery = e.target.checked; save(); renderView(); }
      if (e.target.id === 'herU') { S.settings.heraklesUrl = e.target.value.trim(); save(); }
    };
  });
}
$('#gear').onclick = openSettings;
async function exportBackup() {
  toast('Sicherung wird erstellt…');
  const photos = {};
  for (const p of S.photos) { const v = await idb.get(p.id) ?? mem[p.id]; if (v) photos[p.id] = v instanceof Blob ? await blobToDataUrl(v) : v; }
  const blob = new Blob([JSON.stringify({app: 'adonis', v: 1, at: Date.now(), state: S, photos})], {type: 'application/json'});
  const name = 'adonis-sicherung-' + dayStr() + '.json';
  try {
    const file = new File([blob], name, {type: 'application/json'});
    if (navigator.canShare && navigator.canShare({files: [file]}) && /iPhone|iPad|Android/i.test(navigator.userAgent)) { await navigator.share({files: [file], title: 'Adonis-Sicherung'}); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('Sicherung gespeichert');
}
$('#backupIn').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); } catch (er) { toast('Das ist keine gültige Sicherung'); return; }
  if (!d || d.app !== 'adonis' || !d.state) { toast('Das ist keine Adonis-Sicherung'); return; }
  confirmSheet('Sicherung laden?', 'Die Daten vom ' + fmtDL(d.at) + ' ersetzen alle aktuellen Daten auf diesem Gerät.', 'Laden', async () => {
    for (const p of S.photos) await idb.del(p.id);
    S = d.state; normalize();
    for (const id in (d.photos || {})) { try { await idb.put(id, await dataUrlToBlob(d.photos[id])); } catch (er) { mem[id] = d.photos[id]; } }
    for (const k in urlCache) delete urlCache[k];
    saveLocal(); applySkin(S.settings.skin); renderView(); toast('Sicherung geladen');
  });
});

/* ---------- Start ---------- */
const loc = loadLocal(); if (loc) S = Object.assign(blank(), loc); normalize();
applySkin(S.settings.skin || 'auto');
setLogo();
renderView();
window.addEventListener('pagehide', saveLocal);
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderView(); });
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
try { if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|anthropic/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
}
