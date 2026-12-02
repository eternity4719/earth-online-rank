import { t, getLang, setLang, applyStatic, RARITY, TITLES } from './i18n.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MONO = '"JetBrains Mono", Consolas, monospace';
const CN = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Segoe UI", sans-serif';
const CYAN = '#4fe3ff';
const AMBER = '#f0a63c';

let D;          // 全世界、中国各省、国家列表
let C;          // 当前所选国家的数据（c/<ISO3>.json）
const cache = new Map();
const state = { result: null, selCountry: null, selProv: null };
const en = () => getLang() === 'en';

// ---------- 格式 ----------
const trim0 = (s) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
function zhNum(x) {
  const a = Math.abs(x);
  if (a >= 1e12) return `${trim0((x / 1e12).toFixed(2))} 万亿`;
  if (a >= 1e8) return `${trim0((x / 1e8).toFixed(a >= 1e10 ? 0 : 1))} 亿`;
  if (a >= 1e4) return `${trim0((x / 1e4).toFixed(1))} 万`;
  return `${Math.round(x)}`;
}
function enNum(x) {
  const a = Math.abs(x);
  if (a >= 1e12) return `${trim0((x / 1e12).toFixed(2))}T`;
  if (a >= 1e9) return `${trim0((x / 1e9).toFixed(2))}B`;
  if (a >= 1e6) return `${trim0((x / 1e6).toFixed(a >= 1e8 ? 0 : 1))}M`;
  if (a >= 1e4) return `${Math.round(x / 1e3)}K`;
  return Math.round(x).toLocaleString('en-US');
}
function fmtMoney(x, cur = C?.cur ?? 'CNY') {
  if (en()) return `${enNum(x)} ${cur}`;
  const n = zhNum(x);
  return cur === 'CNY' ? `${n}${/\d$/.test(n) ? ' ' : ''}元` : `${n} ${cur}`;
}
// 人数、名次：「2.45 亿」「245M」
function fmtCount(n) {
  if (en()) return enNum(n);
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`;
  if (n >= 1e6) return `${Math.round(n / 1e4)} 万`;
  if (n >= 1e4) return `${trim0((n / 1e4).toFixed(1))} 万`;
  return `${Math.round(n)}`;
}
const fmtPct = (p) => (p < 0.001 ? '<0.001' : p < 0.1 ? p.toFixed(3) : p < 1 ? p.toFixed(2) : p.toFixed(1));
// 整数：英文带千分位，中文不带
const fmtInt = (x) => (en() ? Math.round(x).toLocaleString('en-US') : String(Math.round(x)));
// 年数、倍数：「341.7 万年」「3.4M years」「12 倍」「12×」
function fmtTimes(x, kind) {
  if (en()) return kind === 'year' ? `${enNum(x)} years` : `${enNum(x)}×`;
  const unit = kind === 'year' ? '年' : '倍';
  if (x >= 1e8) return `${trim0((x / 1e8).toFixed(1))} 亿${unit}`;
  if (x >= 1e4) return `${trim0((x / 1e4).toFixed(1))} 万${unit}`;
  if (x >= 100) return `${Math.round(x)} ${unit}`;
  return `${trim0(x.toFixed(1))} ${unit}`;
}
const fmtLatLon = (lat, lon) => `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
// 富豪身家：中文按人民币，英文按美元
function richWealth(r) {
  if (en()) return `$${trim0((r.usd / 1e9).toFixed(r.usd >= 1e11 ? 0 : 1))}<small>B</small>`;
  return r.cny >= 1e12 ? `${trim0((r.cny / 1e12).toFixed(2))}<small>万亿</small>` : `${Math.round(r.cny / 1e8)}<small>亿</small>`;
}
const richMoney = (r) => (en() ? `$${trim0((r.usd / 1e9).toFixed(1))}B` : fmtMoney(r.cny, 'CNY'));
const nameOf = (x) => (en() ? x.en : x.zh);
const coOf = (r) => (en() ? r.coEn : r.coZh);

// 「12万」「1.5亿」「60k」「1.2m」「30,000」「１２万」「€1,5k」都认；超过一千万亿的当输错
const MONEY_MAX = 1e15;
function parseMoney(s) {
  // NFKC 把全角数字和全角逗号、负号变成半角
  let v = String(s ?? '').normalize('NFKC').trim().replace(/[\s元$¥€£₹₩]/g, '').replace(/[−–—]/g, '-');
  if (!v) return null;
  // 逗号：符合千分位格式的当千分位，否则当小数点（德语、法语键盘的小数点是逗号）
  v = /^-?\d{1,3}(,\d{3})+(\.\d+)?\D*$/.test(v) ? v.replace(/,/g, '') : v.replace(',', '.');
  const m = /^(-?\d+(?:\.\d+)?)(万|w|亿|千|k|m|b)?$/i.exec(v);
  if (!m) return NaN;
  const mult = { '万': 1e4, w: 1e4, '亿': 1e8, '千': 1e3, k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? '').toLowerCase()] ?? 1;
  const x = Number(m[1]) * mult;
  return Math.abs(x) > MONEY_MAX ? NaN : x;
}

// ---------- 分位 ----------
// th = [[p, v], ...]：v 是进入「前 (100-p)%」的最低值。返回比 x 低的人占百分之几。
// 最高一档以上按帕累托尾巴外推，斜率取最后两档。
function pctBelow(th, x) {
  // 好几档门槛相同（比如收入为 0 的人占 0% 到 4%），正好落在这个值上的算并列，取并列区间的中间
  const tied = th.filter(([, v]) => v === x);
  if (tied.length > 1) return (tied[0][0] + tied[tied.length - 1][0]) / 2;
  if (x <= th[0][1]) return 0;
  for (let i = 0; i < th.length - 1; i++) {
    const [p0, v0] = th[i];
    const [p1, v1] = th[i + 1];
    if (x <= v1) return v1 === v0 ? p0 : p0 + ((p1 - p0) * (x - v0)) / (v1 - v0);
  }
  const [pa, va] = th[th.length - 2];
  const [pb, vb] = th[th.length - 1];
  const alpha = Math.log((100 - pa) / (100 - pb)) / Math.log(vb / va);
  return 100 - (100 - pb) * Math.pow(vb / x, alpha);
}
// 每一服：top = 排在前百分之几，rank = 第几名，beat = 超过多少人
function server(pct, pop) {
  const top = Math.max(0, 100 - pct);
  return { pct, top, rank: Math.max(1, Math.round((top / 100) * pop)), beat: (pct / 100) * pop };
}
function rank(kind, x, basis, prov) {
  const usd = x / (basis === 'PPP' ? C.ppp : C.mer);
  const wth = D.world[kind === 'income' ? 'pretax' : 'wealth'][basis];
  const nth = kind === 'income' ? C.pretax : C.wealth;
  const out = { world: server(pctBelow(wth, usd), D.world.adults) };
  if (nth) out.nat = server(pctBelow(nth, x), C.adults);
  if (kind === 'income' && prov?.incomeRatio) out.prov = server(pctBelow(C.pretax, x / prov.incomeRatio), prov.adults);
  return out;
}

// ---------- 稀有度和称号 ----------
const RC_HEX = ['#8ea3ad', '#5ef0a0', '#4fe3ff', '#c58bff', '#f0a63c'];
const rarityOf = (top) => (top <= 1 ? 4 : top <= 10 ? 3 : top <= 30 ? 2 : top <= 60 ? 1 : 0);
const rarityName = (r) => RARITY[getLang()][r];
const rc = (r) => `var(--r${r})`;
function titleKey(inc, wea, age) {
  const i = inc?.nat?.top ?? 100;
  const w = wea?.nat?.top ?? 100;
  if (w <= 1 && i <= 1) return 'boss';
  if (w <= 1) return 'whale';
  if (i <= 1) return 'farmer';
  if (w <= 10 && i <= 10) return 'elite';
  if (i <= 10) return 'grinder';
  if (w <= 10) return 'hoarder';
  if (i <= 40 || w <= 40) return 'core';
  if (age != null && age < 26) return 'newbie';
  return 'casual';
}
const titleText = (k) => TITLES[k][en() ? 1 : 0];

// ---------- 方块色阶 ----------
const binOf = (v, cuts) => (v == null ? -1 : cuts.filter((c) => v >= c).length);
const fillOf = (b) => (b < 0 ? 'var(--nodata)' : `var(--s${b})`);
const inkOf = (b) => (b < 0 ? 'var(--dim)' : b >= 4 ? '#02060a' : 'var(--ink)');
const PROV_CUTS = [30000, 40000, 50000, 60000, 75000];
function legend(el, cuts, fmt, nodata, prefix) {
  const items = [`<span>${prefix}</span>`];
  for (let b = 0; b <= cuts.length; b++) {
    const lo = b === 0 ? null : cuts[b - 1];
    const hi = b === cuts.length ? null : cuts[b];
    const label = lo == null ? `&lt;${fmt(hi)}` : hi == null ? `≥${fmt(lo)}` : `${fmt(lo)}–${fmt(hi)}`;
    items.push(`<span><i style="background:${fillOf(b)}"></i>${label}</span>`);
  }
  items.push(`<span><i style="background:var(--nodata)"></i>${nodata}</span>`);
  el.innerHTML = items.join('');
}

// ---------- 点阵地球 ----------
const DEG = Math.PI / 180;
let GP = null; // 陆地光点：sin(纬度)、cos(纬度)、经度弧度
const G = { lat0: 18, lon0: 95, anim: null, drag: null, target: null, blips: [], lastBlip: 0, visible: true, last: 0, ring: 0 };

function loadGlobe(flat) {
  const n = flat.length / 2;
  GP = { n, sl: new Float32Array(n), cl: new Float32Array(n), lo: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const la = (flat[2 * i] / 10) * DEG;
    GP.sl[i] = Math.sin(la); GP.cl[i] = Math.cos(la); GP.lo[i] = (flat[2 * i + 1] / 10) * DEG;
  }
}
// 正射投影，返回屏幕坐标和朝向（z>0 在正面）
function project(lat0, lon0, lat, lon) {
  const s0 = Math.sin(lat0 * DEG);
  const c0 = Math.cos(lat0 * DEG);
  const sl = Math.sin(lat * DEG);
  const cl = Math.cos(lat * DEG);
  const d = (lon - lon0) * DEG;
  return { x: cl * Math.sin(d), y: c0 * sl - s0 * cl * Math.cos(d), z: s0 * sl + c0 * cl * Math.cos(d) };
}
// 画球体和陆地光点，主页和分享图共用
function drawSphere(ctx, cx, cy, R, lat0, lon0, dot) {
  const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.35);
  glow.addColorStop(0, 'rgba(79,227,255,.16)'); glow.addColorStop(1, 'rgba(79,227,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.35, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
  body.addColorStop(0, '#0b2a36'); body.addColorStop(1, '#03101a');
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  // 经纬网，很淡
  ctx.strokeStyle = 'rgba(79,227,255,.07)'; ctx.lineWidth = 1;
  for (let la = -60; la <= 60; la += 30) {
    ctx.beginPath();
    let pen = false;
    for (let lo = -180; lo <= 180; lo += 4) {
      const p = project(lat0, lon0, la, lo);
      if (p.z <= 0) { pen = false; continue; }
      const X = cx + p.x * R; const Y = cy - p.y * R;
      if (pen) ctx.lineTo(X, Y); else { ctx.moveTo(X, Y); pen = true; }
    }
    ctx.stroke();
  }
  const s0 = Math.sin(lat0 * DEG);
  const c0 = Math.cos(lat0 * DEG);
  const L = lon0 * DEG;
  const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  const h = dot / 2;
  for (let i = 0; i < GP.n; i++) {
    const d = GP.lo[i] - L;
    const cd = Math.cos(d);
    const z = s0 * GP.sl[i] + c0 * GP.cl[i] * cd;
    if (z <= 0.02) continue;
    const x = GP.cl[i] * Math.sin(d);
    const y = c0 * GP.sl[i] - s0 * GP.cl[i] * cd;
    paths[z > 0.75 ? 3 : z > 0.5 ? 2 : z > 0.25 ? 1 : 0].rect(cx + x * R - h, cy - y * R - h, dot, dot);
  }
  [0.22, 0.42, 0.68, 0.95].forEach((a, i) => { ctx.fillStyle = `rgba(79,227,255,${a})`; ctx.fill(paths[i]); });
  ctx.strokeStyle = 'rgba(79,227,255,.45)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
}
// 锁定标记：十字准星 + 引线 + 两行字
function drawLock(ctx, cx, cy, R, lat0, lon0, tg, now, scale) {
  const p = project(lat0, lon0, tg.lat, tg.lon);
  if (p.z <= 0) return;
  const x = cx + p.x * R;
  const y = cy - p.y * R;
  const k = scale;
  const pulse = REDUCED ? 0 : (now / 1400) % 1;
  ctx.strokeStyle = AMBER; ctx.fillStyle = AMBER; ctx.lineWidth = 1.5 * k;
  ctx.beginPath(); ctx.arc(x, y, 3 * k, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1 - pulse;
  ctx.beginPath(); ctx.arc(x, y, (6 + pulse * 22) * k, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;
  const g = 14 * k;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * g, y + dy * (g - 6 * k)); ctx.lineTo(x + dx * g, y + dy * g); ctx.lineTo(x + dx * (g - 6 * k), y + dy * g);
    ctx.stroke();
  }
  if (!tg.label1) return;
  ctx.font = `700 ${11 * k}px ${MONO}`;
  const w1 = ctx.measureText(tg.label1).width;
  ctx.font = `600 ${14 * k}px ${CN}`;
  const w2 = ctx.measureText(tg.label2).width;
  const room = (d) => (d > 0 ? ctx.canvas.width - x : x) - 48 * k;
  // 优先朝球外侧拉；那一侧放不下才换到空间大的一侧，还放不下就按比例缩小字号
  const out = x > cx ? 1 : -1;
  const dir = room(out) >= Math.max(w1, w2) ? out : room(1) >= room(-1) ? 1 : -1;
  const ex = x + dir * 40 * k;
  const ey = y - 38 * k;
  const fit = Math.min(1, room(dir) / Math.max(w1, w2));
  ctx.beginPath(); ctx.moveTo(x + dir * g, y - g); ctx.lineTo(ex, ey); ctx.lineTo(ex + dir * Math.max(w1, w2) * fit, ey); ctx.stroke();
  ctx.textAlign = dir > 0 ? 'left' : 'right';
  ctx.font = `700 ${11 * k * fit}px ${MONO}`; ctx.fillStyle = AMBER;
  ctx.fillText(tg.label1, ex, ey - 7 * k);
  ctx.font = `600 ${14 * k * fit}px ${CN}`; ctx.fillStyle = '#dcf7ff';
  ctx.fillText(tg.label2, ex, ey + 18 * k);
  ctx.textAlign = 'left';
}
function drawRing(ctx, cx, cy, R, dpr, rot) {
  const r1 = R * 1.1;
  ctx.strokeStyle = 'rgba(79,227,255,.28)'; ctx.lineWidth = dpr;
  ctx.beginPath(); ctx.arc(cx, cy, r1, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  for (let k = 0; k < 180; k++) {
    const a = (k * 2 + rot) * DEG;
    const len = (k % 15 === 0 ? 10 : 4) * dpr;
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * (r1 + len), cy + Math.sin(a) * (r1 + len));
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(79,227,255,.75)'; ctx.lineWidth = 2 * dpr;
  const r2 = R * 1.2;
  for (const base of [-rot * 1.6, -rot * 1.6 + 180]) {
    ctx.beginPath(); ctx.arc(cx, cy, r2, base * DEG, (base + 38) * DEG); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(127,163,176,.9)'; ctx.font = `${10 * dpr}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const r3 = R * 1.29;
  [['000', -90], ['090', 0], ['180', 90], ['270', 180]].forEach(([s, a]) => ctx.fillText(s, cx + Math.cos(a * DEG) * r3, cy + Math.sin(a * DEG) * r3));
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
let popCum = null;
function randomCapital() {
  if (!popCum) {
    let s = 0;
    popCum = D.countries.filter((c) => c.pop).map((c) => { s += c.pop; return { s, c }; });
  }
  const r = Math.random() * popCum[popCum.length - 1].s;
  const hit = popCum.find((e) => e.s >= r).c;
  return { lat: hit.lat + (Math.random() - 0.5) * 6, lon: hit.lon + (Math.random() - 0.5) * 6 };
}
// 动画循环只在地球看得见时跑；系统要求减少动态效果时，只在拖动、锁定、尺寸变化后重画
function requestDraw() {
  G.dirty = true;
  if (!G.running && G.visible && GP) { G.running = true; G.last = 0; requestAnimationFrame(frame); }
}
function frame() {
  // 用 performance.now() 而不是回调参数：动画起点也是它记的，两者在部分环境下不同步
  const now = performance.now();
  const { cv, ctx } = G;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = Math.round(cv.clientWidth * dpr);
  if (cv.width !== size) { cv.width = size; cv.height = size; }
  const dt = G.last ? Math.min(64, now - G.last) : 16;
  G.last = now;
  if (G.anim) {
    const k = Math.min(1, (now - G.anim.t0) / G.anim.dur);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    G.lat0 = G.anim.lat + (G.anim.toLat - G.anim.lat) * e;
    G.lon0 = G.anim.lon + G.anim.dLon * e;
    if (k === 1) G.anim = null;
  } else if (!G.drag && !G.target && !REDUCED) {
    G.lon0 += dt * 0.006;
  }
  // 经度一直累加会越来越大，收回 -180..180
  if (!G.anim) G.lon0 = ((((G.lon0 + 180) % 360) + 360) % 360) - 180;
  if (!REDUCED) G.ring += dt * 0.004;
  G.dirty = false;
  G.running = G.visible && (!REDUCED || Boolean(G.anim || G.drag) || G.dirty);
  if (G.running) requestAnimationFrame(frame);
  const W = cv.width;
  const cx = W / 2;
  const cy = W / 2;
  const R = W * 0.355;
  ctx.clearRect(0, 0, W, W);
  drawRing(ctx, cx, cy, R, dpr, G.ring);
  drawSphere(ctx, cx, cy, R, G.lat0, G.lon0, Math.max(1.6, R / 150));
  // 装饰用的「新玩家上线」光点，按各国人口随机出现
  if (!REDUCED && now - G.lastBlip > 260) { G.blips.push({ ...randomCapital(), t: now }); G.lastBlip = now; }
  G.blips = G.blips.filter((b) => now - b.t < 1600);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.2 * dpr;
  for (const b of G.blips) {
    const p = project(G.lat0, G.lon0, b.lat, b.lon);
    if (p.z <= 0.05) continue;
    const k = (now - b.t) / 1600;
    ctx.globalAlpha = (1 - k) * 0.9;
    ctx.beginPath(); ctx.arc(cx + p.x * R, cy - p.y * R, (1.5 + k * 9) * dpr, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (G.target && !G.anim) drawLock(ctx, cx, cy, R, G.lat0, G.lon0, G.target, now, dpr);
}
function setupGlobe() {
  const cv = $('#globe');
  G.cv = cv;
  G.ctx = cv.getContext('2d');
  new IntersectionObserver(([e]) => { G.visible = e.isIntersecting; if (G.visible) requestDraw(); }).observe(cv);
  window.addEventListener('resize', requestDraw);
  cv.addEventListener('pointerdown', (e) => { G.drag = { x: e.clientX, y: e.clientY }; G.anim = null; cv.setPointerCapture(e.pointerId); requestDraw(); });
  cv.addEventListener('pointermove', (e) => {
    if (!G.drag) return;
    const k = 180 / cv.clientWidth;
    G.lon0 -= (e.clientX - G.drag.x) * k;
    G.lat0 = Math.max(-70, Math.min(70, G.lat0 + (e.clientY - G.drag.y) * k));
    G.drag = { x: e.clientX, y: e.clientY };
    requestDraw();
  });
  const end = () => { G.drag = null; requestDraw(); };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  requestDraw();
}
function lockOn(tg, animate) {
  // 取最短的转法：差值收进 -180..180
  const dLon = ((((tg.lon - G.lon0) % 360) + 540) % 360) - 180;
  const same = G.target && G.target.lat === tg.lat && G.target.lon === tg.lon;
  G.target = tg;
  const toLat = Math.max(-50, Math.min(50, tg.lat - 8));
  if (!same) {
    if (REDUCED || !animate) { G.lat0 = toLat; G.lon0 += dLon; } else G.anim = { t0: performance.now(), dur: 1800, lat: G.lat0, lon: G.lon0, toLat, dLon };
  }
  const st = $('#globe-status');
  st.textContent = t('lock.status', { ll: fmtLatLon(tg.lat, tg.lon) });
  st.classList.add('locked');
  requestDraw();
}

// ---------- 国家 ----------
const countryByIso = (iso) => D.countries.find((c) => c.iso3 === iso);
const provByCode = (c) => D.provinces.find((p) => p.code === c);
async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}
// 缓存里存 Promise：同一个国家只请求一次；连着换国家时以最后选的为准，先发出、后回来的旧请求不会把它盖掉
let wantIso = null;
async function loadCountry(iso) {
  wantIso = iso;
  if (!cache.has(iso)) cache.set(iso, fetchJson(`c/${iso}.json`).catch((e) => { cache.delete(iso); throw e; }));
  const data = await cache.get(iso);
  if (wantIso !== iso) return false;
  C = data;
  document.querySelectorAll('[data-cur]').forEach((el) => { el.textContent = C.cur; });
  $('#prov-field').hidden = iso !== 'CHN';
  renderTelemetry();
  renderCountryRich();
  return true;
}
// 换国家：加载数据、刷新跟国家有关的显示；已经查过排名的，按新国家重算
async function switchCountry(iso) {
  $('#country').value = iso;
  try {
    if (!(await loadCountry(iso))) return;
  } catch (e) {
    $('#form-msg').textContent = t('err.load');
    return;
  }
  $('#form-msg').textContent = '';
  showParsed('income'); showParsed('wealth');
  renderWorld();
  if (state.result) await compute(); else markMine();
}
function guessCountry() {
  if (!en()) return 'CHN';
  const region = (navigator.language.split('-')[1] ?? '').toUpperCase();
  const hit = D.countries.find((c) => c.sel && c.iso2 === region);
  return hit?.iso3 ?? 'USA';
}
function fillCountrySelect(el, onlySel, withNone) {
  const list = D.countries.filter((c) => !onlySel || c.sel).sort((a, b) => nameOf(a).localeCompare(nameOf(b), en() ? 'en' : 'zh'));
  const keep = el.value;
  el.innerHTML = (withNone ? `<option value="">${t('world.pickNone')}</option>` : '')
    + list.map((c) => `<option value="${c.iso3}">${esc(nameOf(c))}</option>`).join('');
  if (keep) el.value = keep;
}

// ---------- 表单 ----------
function readForm() {
  return {
    country: $('#country').value, birth: $('#birth').value.trim(), sex: $('#sex').value, prov: $('#prov').value,
    income: $('#income').value, wealth: $('#wealth').value,
    basis: document.querySelector('input[name="basis"]:checked')?.value ?? 'PPP',
  };
}
function save(f) { try { localStorage.setItem('eo-form', JSON.stringify(f)); } catch (e) { /* 隐私模式 */ } }
function restore() {
  let f = null;
  try { f = JSON.parse(localStorage.getItem('eo-form') || 'null'); } catch (e) { return null; }
  if (!f) return null;
  // 存档是从本地读回来的，值不合法的（比如手改过）退回默认值，免得后面拿它当下标
  if (f.country && countryByIso(f.country)?.sel) $('#country').value = f.country;
  $('#birth').value = f.birth ?? '';
  $('#sex').value = ['male', 'female', 'both'].includes(f.sex) ? f.sex : 'male';
  $('#prov').value = provByCode(f.prov)?.incomeMean ? f.prov : '';
  $('#income').value = f.income ?? '';
  $('#wealth').value = f.wealth ?? '';
  state.basis = f.basis === 'MER' ? 'MER' : 'PPP';
  return f;
}
function renderBasis() {
  const b = state.basis ?? 'PPP';
  const radio = (v, key) => `<label><input type="radio" name="basis" value="${v}" ${b === v ? 'checked' : ''}>${t(key)}</label>`;
  $('#basis').innerHTML = t('form.basis', { a: radio('PPP', 'form.ppp'), b: radio('MER', 'form.mer') });
  $('#basis').querySelectorAll('input').forEach((i) => i.addEventListener('change', () => { state.basis = i.value; recompute(); }));
}
function showParsed(id) {
  const v = parseMoney($(`#${id}`).value);
  $(`#${id}-parsed`).textContent = v == null ? '' : Number.isNaN(v) ? t('parse.bad', { ex: t('form.incomePh').replace(/^\D+/, '') }) : `= ${fmtMoney(v)}`;
}
// 入服年份不对时返回提示，对的返回空串。年份输入框不设 max：设了的话按上箭头到 2008 就停住，什么提示都没有
function birthError(v) {
  const b = Number(v);
  const max = D.lifeYear - 18;
  if (Number.isInteger(b) && b >= D.birth0 && b <= max) return '';
  return t(b > max ? 'err.young' : 'err.birth', { min: D.birth0, max });
}
// 已经查过排名的，改了表单就跟着重算（不放动画、不滚动）
function recompute() {
  if (state.result) compute();
}

// 返回 true 表示算出了结果
async function compute(e) {
  e?.preventDefault();
  const f = readForm();
  save(f);
  const msg = $('#form-msg');
  try {
    if ((!C || C.iso3 !== f.country) && !(await loadCountry(f.country))) return false;
  } catch (err) {
    msg.textContent = t('err.load');
    return false;
  }
  const year = D.lifeYear;
  const birth = Number(f.birth);
  const income = parseMoney(f.income);
  const wealth = parseMoney(f.wealth);
  const prov = C.iso3 === 'CHN' ? provByCode(f.prov) : null;
  const birthOk = f.birth !== '' && !birthError(f.birth);
  const ex = t('form.incomePh').replace(/^\D+/, '');
  if (f.birth !== '' && !birthOk) { msg.textContent = birthError(f.birth); return false; }
  if (Number.isNaN(income) || Number.isNaN(wealth)) { msg.textContent = t('err.parse', { ex }); return false; }
  if (!birthOk && income == null && wealth == null) { msg.textContent = t('err.empty'); return false; }
  msg.textContent = '';

  const country = countryByIso(C.iso3);
  const r = { f, prov, country, income, wealth, birth: birthOk ? birth : null, age: birthOk ? year - birth : null };
  if (income != null) r.inc = rank('income', income, f.basis, prov);
  if (wealth != null) r.wea = rank('wealth', wealth, f.basis, prov);
  if (birthOk) {
    const i = birth - D.birth0;
    const a = r.age - D.age0;
    r.life = { nat: C.surv[f.sex][i], wo: D.world.surv[f.sex][i], exNat: C.ex[f.sex][a], exWo: D.world.ex[f.sex][a] };
  }
  r.titleKey = titleKey(r.inc, r.wea, r.age);
  // 只有新查询、或者换了省份时，才把区服地图切到用户的省；切语言、改别的不动他自己点开的省
  const provChanged = state.result?.prov?.code !== prov?.code;
  state.result = r;
  renderResult(Boolean(e));
  if (prov && (e || provChanged)) selectProv(prov.code);
  return true;
}
function renderResult(animate) {
  const r = state.result;
  if (!r) return;
  r.lock = lockTarget(r);
  renderCard(r);
  renderBreakdown(r);
  $('#results').hidden = false;
  lockOn(r.lock, animate);
  markMine();
  updateWorldYou();
  renderLedger();
  if (state.selCountry) showCountry(state.selCountry);
  if (animate) countUp();
}
const placeName = (r) => (r.prov ? nameOf(r.prov) : nameOf(r.country));
// 锁定点：中国填了省份就锁省会，其余锁首都
function lockTarget(r) {
  const best = r.inc?.nat ? r.inc : r.wea;
  const line = best?.nat ? t('lock.line', { k: t(best === r.inc ? 'k.income' : 'k.wealth'), p: fmtPct(best.nat.top) }) : titleText(r.titleKey);
  const at = r.prov ?? r.country;
  return { lat: at.lat, lon: at.lon, label1: t('lock.player', { c: placeName(r) }), label2: line };
}

// ---------- 玩家档案卡 ----------
// 档案卡（网页上那张和存下来的图）每栏下面的排名明细，和右侧明细共用同一套行
function statLines(r) {
  const out = [];
  for (const [k, x] of [['card.income', r.inc], ['card.wealth', r.wea]]) {
    if (!x) continue;
    const main = x.nat ?? x.world;
    const rr = rarityOf(main.top);
    out.push({ label: t(k), r: rr, tag: rarityName(rr), big: main.top, fmt: 'top', rows: scopeRows(r, x).map(rankRow) });
  }
  if (r.life) {
    out.push({
      label: t('card.life'), r: 1, tag: t('card.online'), big: r.life.nat * 100, fmt: 'pct', unit: t('card.stillOnline'),
      rows: lifeRows(r),
      foot: t('card.timeLeft', { n: r.life.exNat }),
    });
  }
  return out;
}
// 一行排名明细：名字、进度条（0~1）、右边的数、下面一行小字
const rankRow = (w) => ({
  label: w.label, est: w.est, frac: w.s.pct / 100, col: RC_HEX[rarityOf(w.s.top)],
  val: `TOP ${fmtPct(w.s.top)}%`, note: t('bk.note', { r: fmtCount(w.s.rank), b: fmtCount(w.s.beat) }),
});
const lifeRows = (r) => [[natLabelOf(r), r.life.nat], [t('sv.global'), r.life.wo]].map(([label, v]) => (
  { label, frac: v, col: RC_HEX[1], val: `${fmtPct(v * 100)}%`, note: t('bk.offline', { p: fmtPct(100 - v * 100) }) }));
const lvRow = (row) => `<div class="lv" style="--rc:${row.col}">
    <span>${esc(row.label)}${row.est ? `<span class="est">${t('est')}</span>` : ''}</span>
    <div class="meter"><i style="width:${(Math.max(0.01, Math.min(1, row.frac)) * 100).toFixed(1)}%"></i></div>
    <span class="rk">${row.val}</span>
    <span class="note">${row.note}</span>
  </div>`;
// 收入、资产各有哪几档排名：全服、国服，中国填了省份再加区服（估算）
function scopeRows(r, x) {
  return [
    { label: t('sv.global'), s: x.world },
    x.nat && { label: natLabelOf(r), s: x.nat },
    x.prov && { label: nameOf(r.prov), s: x.prov, est: true },
  ].filter(Boolean);
}
const natLabelOf = (r) => (en() ? nameOf(r.country) : `${t('sv.national')} · ${nameOf(r.country)}`);
const bigText = (fmt, v) => (fmt === 'top' ? `TOP ${fmtPct(v)}%` : `${fmtPct(v)}%`);
// 拿来比的首富：本国有富豪榜就用本国首富，没有就用全世界首富；身家按市场汇率折成本币
function topRich() {
  const nat = C.rich[0];
  return {
    top: nat ?? D.rich.world[0],
    where: nat ? nameOf(countryByIso(C.iso3)) : (en() ? 'the world' : '全服'),
    local: (nat ?? D.rich.world[0]).usd * C.mer,
  };
}
function chaseLine(r) {
  const { top, where, local } = topRich();
  if (r.income > 0) return { text: t('card.chase', { c: where, n: nameOf(top) }), hl: fmtTimes(local / r.income, 'year') };
  if (r.wealth > 0) return { text: t('card.chaseW', { c: where, n: nameOf(top) }), hl: `${fmtTimes(local / r.wealth, 'times')} ${t('card.chaseWTail')}`.trim() };
  return null;
}
function metaLine(r) {
  // 中国填了省份写「区服 四川」，其余写「国服 美国」
  const place = r.prov ? t('card.region', { c: nameOf(r.prov) }) : t('card.server', { c: nameOf(r.country) });
  return [r.age != null ? `LV.${r.age}` : null, place, r.birth ? t('card.spawn', { y: r.birth }) : null].filter(Boolean);
}
function renderCard(r) {
  const meta = metaLine(r).map((m) => `<span>${esc(m).replace(/^LV\.(\d+)/, 'LV.<b>$1</b>')}</span>`).join('');
  const stats = statLines(r).map((s) => `<div class="st" style="--rc:${rc(s.r)}">
      <div class="st-head"><span>${s.label}</span><span class="tag">${s.tag}</span></div>
      <div class="st-main"><span class="big" data-to="${s.big}" data-fmt="${s.fmt}">${bigText(s.fmt, s.big)}</span>${s.unit ? `<span class="unit">${s.unit}</span>` : ''}</div>
      <div class="st-rows">${s.rows.map(lvRow).join('')}</div>
      ${s.foot ? `<div class="st-sub">${s.foot}</div>` : ''}
    </div>`).join('');
  const chase = chaseLine(r);
  $('#pcard').innerHTML = `
    <div class="pc-top"><span>EARTH ONLINE // PLAYER DOSSIER</span><b>S2026</b></div>
    <div class="pc-title">${titleText(r.titleKey)}</div>
    <div class="pc-meta">${meta}<span>${fmtLatLon(r.lock.lat, r.lock.lon)}</span></div>
    <div class="pc-stats">${stats}</div>
    <div class="pc-ledger" id="pc-ledger" hidden></div>
    ${chase ? `<div class="pc-foot">${esc(chase.text)} <b>${chase.hl}</b></div>` : ''}
    <div class="pc-brand"><span>${t('card.brand')}</span><span>DATA: WID · UN · WB · HURUN</span></div>`;
  updateCardLedger();
}
function countUp() {
  if (REDUCED) return;
  const els = [...document.querySelectorAll('#pcard .big[data-to]')];
  const t0 = performance.now();
  let done = false;
  // 后台标签页会暂停逐帧动画，到点直接写最终值，免得数字停在半路
  setTimeout(() => step(), 1000);
  const step = () => {
    if (done) return;
    const k = Math.min(1, (performance.now() - t0) / 900);
    if (k === 1) done = true;
    const e = 1 - Math.pow(1 - k, 3);
    for (const el of els) {
      const to = Number(el.dataset.to);
      // 「TOP x%」从 100% 往下数到 x，在线比例从 0 往上数
      el.textContent = bigText(el.dataset.fmt, el.dataset.fmt === 'top' ? 100 - (100 - to) * e : to * e);
    }
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- 右侧明细 ----------
function renderBreakdown(r) {
  const parts = [];
  const natName = nameOf(r.country);
  const rows = (x) => scopeRows(r, x).map((w) => lvRow(rankRow(w))).join('');
  if (r.inc) {
    parts.push(`<section class="bk hud"><h3>${t('bk.income')} <small>${t('bk.incomeSub', { v: fmtMoney(r.income) })}</small></h3>
      ${rows(r.inc)}
      ${C.iso3 === 'CHN' && !r.prov ? `<p>${t('bk.noProv')}</p>` : ''}</section>`);
  }
  if (r.wea) {
    parts.push(`<section class="bk hud"><h3>${t('bk.wealth')} <small>${t('bk.wealthSub', { v: fmtMoney(r.wealth) })}</small></h3>
      ${rows(r.wea)}
      ${C.iso3 === 'CHN' ? `<p>${t('bk.noProvWealth')}</p>` : ''}</section>`);
  }
  if (r.life) {
    parts.push(`<section class="bk hud"><h3>${t('bk.life')} <small>${t('bk.lifeSub', { y: r.birth, s: t(`sexNamePl.${r.f.sex}`) })}</small></h3>
      ${lifeRows(r).map(lvRow).join('')}
      <p>${t('bk.lifeP', { y: D.lifeYear, a: r.age, c: natName, s: t(`sexName.${r.f.sex}`), e: r.life.exNat, w: r.life.exWo })}${r.birth < 1950 ? ` ${t('bk.pre1950')}` : ''}</p></section>`);
  }
  $('#breakdown').innerHTML = parts.join('');
}

// ---------- 人生账本 ----------
// 一律按今天的钱算：不算涨薪、通胀、投资收益。剩余寿命用所选国家、这个年龄、这个性别的平均值。
const WORK_START = 22;
const HOURS_PER_MONTH = 21.75 * 8;
function defaultRetire(sex) {
  if (C?.iso3 !== 'CHN') return 65;
  // 中国 2025 年起渐进延迟退休，目标是男 63、女职工 55 或 58，这里取 58
  return sex === 'female' ? 58 : sex === 'male' ? 63 : 60;
}
function saveLedger() {
  const v = Object.fromEntries(['mi', 'me', 'retire', 'pension'].map((id) => [id, $(`#${id}`).value]));
  try { localStorage.setItem('eo-ledger', JSON.stringify(v)); } catch (e) { /* 隐私模式 */ }
}
function restoreLedger() {
  try {
    const v = JSON.parse(localStorage.getItem('eo-ledger') || 'null');
    if (v) for (const id of ['mi', 'me', 'retire', 'pension']) $(`#${id}`).value = v[id] ?? '';
  } catch (e) { /* 隐私模式 */ }
}
// 算账本；缺出生年份或收支没填好时返回 { missing: 提示的 key }
function ledgerCalc(r) {
  if (!r?.life) return { missing: 'led.needBirth' };
  const mi = parseMoney($('#mi').value);
  const me = parseMoney($('#me').value);
  const pen = parseMoney($('#pension').value) ?? 0;
  // 收入和开销都得填（parseMoney 对空串返回 null，而 null >= 0 是 true，所以要单独判）
  if (mi == null || me == null || !(mi >= 0) || !(me >= 0) || Number.isNaN(pen)) return { missing: 'led.needMi' };
  const age = r.age;
  const die = age + r.life.exNat;
  const R = Number($('#retire').value) || defaultRetire(r.f.sex);
  const workYears = Math.max(0, R - age);
  const penYears = Math.max(0, die - Math.max(age, R));
  const lifetime = mi * 12 * Math.max(0, R - WORK_START);
  const earnLeft = mi * 12 * workYears + pen * 12 * penYears;
  const spendLeft = me * 12 * (die - age);
  const net = earnLeft - spendLeft;
  // 逐年滚存款，看哪一岁花完：要一直负到最后才算花完，中间转负又攒回来的不算
  const w0 = r.wealth ?? 0;
  let w = w0;
  let runsOut = w0 < 0 ? age : null;
  for (let y = age; y < die; y++) {
    const frac = Math.min(1, die - y);
    w += ((y < R ? mi : pen) - me) * 12 * frac;
    if (w >= 0) runsOut = null;
    else if (runsOut == null) runsOut = y + 1;
  }
  return { mi, me, pen, age, die, R, lifetime, earnLeft, spendLeft, net, w0, w, runsOut };
}
// 档案卡上的「这辈子总共赚」，账本改了要跟着变
function updateCardLedger() {
  const el = $('#pc-ledger');
  if (!el) return;
  const L = ledgerCalc(state.result);
  el.hidden = Boolean(L.missing);
  if (L.missing) return;
  el.innerHTML = `<span>${t('led.lifetime')}</span><b>${fmtMoney(L.lifetime)}</b><small>${t('led.lifetimeSub', { s: WORK_START, r: L.R })}</small>`;
}
function renderLedger() {
  const out = $('#ledger-out');
  const r = state.result;
  for (const [id, pid] of [['mi', 'mi-parsed'], ['me', 'me-parsed'], ['pension', 'pen-parsed']]) {
    const v = parseMoney($(`#${id}`).value);
    $(`#${pid}`).textContent = v == null || Number.isNaN(v) ? '' : `= ${fmtMoney(v)}`;
  }
  $('#retire').placeholder = String(defaultRetire(r?.f.sex ?? $('#sex').value));
  updateCardLedger();
  const L = ledgerCalc(r);
  if (L.missing) { out.innerHTML = `<p class="tip">${t(L.missing)}</p>`; return; }
  const { mi, age, die, R, lifetime, earnLeft, spendLeft, net, w0, w, runsOut } = L;
  const dieR = Math.round(die);
  const { top, where, local } = topRich();
  const lives = lifetime > 0 ? local / lifetime : null;
  const progress = Math.min(1, age / die);
  // 存款结论分四种：一直没花完 / 某岁花完 / 花完正好赶上预期寿命 / 从现在起就是负的、到老也没还上
  const verdict = runsOut == null ? t('led.lastsAll', { d: dieR, v: fmtMoney(w) })
    : runsOut <= age ? t('led.neverPositive', { d: dieR, v: fmtMoney(-w) })
      : dieR - runsOut <= 0 ? t('led.lastsEdge', { a: runsOut })
        : t('led.lastsTo', { a: runsOut, y: dieR - runsOut });

  const tile = (label, value, sub, cls = '') => `<div class="lt ${cls}"><span class="lt-l">${label}</span><b class="lt-v">${value}</b>${sub ? `<span class="lt-s">${sub}</span>` : ''}</div>`;
  const wealthNote = r.wealth != null ? t('led.wealthNote', { v: fmtMoney(w0) }) : '';
  out.innerHTML = `
    <p class="hud-title mono"><span>OUTPUT</span><em>${t('led.h2')}</em></p>
    ${age >= R ? `<p class="tip">${t('led.retired')}</p>` : ''}
    <div class="lt-hero">${tile(t('led.lifetime'), fmtMoney(lifetime), t('led.lifetimeSub', { s: WORK_START, r: R }), 'big')}</div>
    <div class="lt-row">
      ${tile(t('led.earnLeft'), fmtMoney(earnLeft), '')}
      ${tile(t('led.spendLeft'), fmtMoney(spendLeft), t('led.spendSub', { d: dieR }))}
      ${tile(t(net >= 0 ? 'led.netPlus' : 'led.netMinus'), fmtMoney(Math.abs(net)), t('led.netSub'), net >= 0 ? 'good' : 'bad')}
    </div>
    <p class="lt-verdict ${runsOut == null ? 'good' : 'bad'}">${verdict} <span>${wealthNote}</span></p>
    <div class="lt-row two">
      ${tile(t('led.hour'), fmtMoney(mi / HOURS_PER_MONTH), t('led.hourSub'))}
      <div class="lt"><span class="lt-l">${t('led.progress')}</span>
        <div class="lt-bar"><i style="width:${(progress * 100).toFixed(1)}%"></i></div>
        <span class="lt-s">${t('led.progressSub', { a: age, d: dieR, n: fmtInt(r.life.exNat * 365) })}</span></div>
    </div>
    ${lives ? `<p class="lt-rich">${t('led.rich', { c: where, n: esc(nameOf(top)), x: en() ? fmtTimes(lives, 'times') : fmtTimes(lives, 'times').replace(/倍$/, '辈子') })}</p>` : ''}`;
}

// ---------- 保存成图片 ----------
function wrapText(ctx, text, maxW) {
  const lines = [];
  let line = '';
  // 英文按词断行，中文按字
  const tokens = en() ? text.split(/(\s+)/) : [...text];
  for (const tk of tokens) {
    if (ctx.measureText(line + tk).width > maxW && line.trim()) { lines.push(line.trimEnd()); line = tk.trimStart(); } else line += tk;
  }
  if (line) lines.push(line);
  return lines;
}
function corners(ctx, x, y, w, h, len, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  for (const [px, py, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(px + dx * len, py); ctx.lineTo(px, py); ctx.lineTo(px, py + dy * len); ctx.stroke();
  }
}
// 网址的二维码：纠错 M 级、33×33 格，每行一个十六进制数，最高位是最左边一格。
// 用 qrcode@1.5.4 的 QR.create(QR_URL, { errorCorrectionLevel: 'M' }) 生成，网址不变就不用重出
const QR_URL = 'https://eternity4719.github.io/earth-online-rank/';
const QR_ROWS = ['1fc517a7f', '104334141', '175463a5d', '17520665d', '1755f125d', '105eca841', '1fd55557f', '001f53c00', '17c18a77c',
  '03049ee6f', '154fe99d6', '133c9cf5e', '176d535b8', '009facb47', '12c735cd2', '0796e08dc', '1a79a94b9', '17130266d', '0467254f6',
  '032f0083e', '02ce245ba', '1b873124d', '16c302986', '15b8d7e9e', '15414b3f0', '001f1e515', '1fc7b9356', '105ffff1f', '1754301fb',
  '1759ac993', '1754b5fe4', '104ee7854', '1fdebb3a2'];
// 浅底深格（深底浅格很多扫码器认不出），四周留 3 格白边；返回边长
function drawQR(ctx, x, y, m) {
  const n = QR_ROWS.length;
  const side = (n + 6) * m;
  ctx.fillStyle = '#e9fbff'; ctx.fillRect(x, y, side, side);
  ctx.fillStyle = '#02060a';
  QR_ROWS.forEach((hex, row) => {
    const bits = parseInt(hex, 16).toString(2).padStart(n, '0');
    for (let col = 0; col < n; col++) if (bits[col] === '1') ctx.fillRect(x + (col + 3) * m, y + (row + 3) * m, m, m);
  });
  return side;
}
const CARD_ROW_H = 64;
// 一栏排名的高度：标题、大数字，加上每档排名一行明细
const cardBoxH = (s) => 162 + s.rows.length * CARD_ROW_H + (s.foot ? 40 : 0) + 8;
async function drawCard(r) {
  const W = 1080;
  const X = 84;
  const boxW = 790;
  const QR_M = 4;
  const qrSide = (QR_ROWS.length + 6) * QR_M;
  const c = document.createElement('canvas');
  c.width = W;
  let ctx = c.getContext('2d');
  try { await Promise.all([document.fonts.load('800 90px Oxanium'), document.fonts.load(`700 24px ${MONO}`)]); } catch (e) { /* 用后备字体 */ }
  const stats = statLines(r);
  const L = ledgerCalc(r);
  const chase = chaseLine(r);
  // 先排版算总高度：栏数、明细行数、追首富那句折几行都会变
  ctx.font = `500 30px ${CN}`;
  const chaseLines = chase ? wrapText(ctx, chase.text, boxW) : [];
  let hlX = X;
  let hlWrap = false;
  if (chase) {
    hlX = X + ctx.measureText(chaseLines[chaseLines.length - 1]).width + 14;
    ctx.font = `800 40px Oxanium, ${CN}`;
    hlWrap = hlX + ctx.measureText(chase.hl).width > X + boxW;
    if (hlWrap) hlX = X;
  }
  let contentEnd = 370 + stats.reduce((sum, s) => sum + cardBoxH(s) + 22, 0) + (L.missing ? 0 : 136 + 22);
  if (chase) contentEnd += 36 + (chaseLines.length - 1) * 46 + (hlWrap ? 50 : 0) + 20;
  const H = Math.max(1440, Math.ceil(contentEnd + 56 + qrSide + 80));
  c.height = H;
  ctx = c.getContext('2d');
  ctx.fillStyle = '#02060a'; ctx.fillRect(0, 0, W, H);
  // 地球压在右下，转到玩家所在的位置；分享图上只画准星，不画标签
  const gx = W * 0.74;
  const gy = H - 144;
  const GR = 560;
  const lat0 = Math.max(-50, Math.min(50, r.lock.lat - 8));
  drawSphere(ctx, gx, gy, GR, lat0, r.lock.lon, 5);
  drawLock(ctx, gx, gy, GR, lat0, r.lock.lon, { lat: r.lock.lat, lon: r.lock.lon }, 0, 2.2);
  // 左侧压一层渐暗，保证字看得清
  const veil = ctx.createLinearGradient(0, 0, W, 0);
  veil.addColorStop(0, 'rgba(2,6,10,.92)'); veil.addColorStop(0.62, 'rgba(2,6,10,.55)'); veil.addColorStop(1, 'rgba(2,6,10,0)');
  ctx.fillStyle = veil; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.025)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  corners(ctx, 36, 36, W - 72, H - 72, 44, CYAN);

  ctx.font = `700 24px ${MONO}`; ctx.fillStyle = CYAN;
  ctx.fillText('EARTH ONLINE // PLAYER DOSSIER', X, 120);
  ctx.textAlign = 'right'; ctx.fillStyle = AMBER;
  ctx.fillText('S2026', W - X, 120);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#dcf7ff'; ctx.font = `800 ${en() ? 84 : 100}px ${CN}`;
  ctx.fillText(titleText(r.titleKey), X, 250);
  // 国名长的（United States 之类）一行放不下，就缩小字号
  const metaText = [...metaLine(r), fmtLatLon(r.lock.lat, r.lock.lon)].join('   ');
  let mf = 28;
  ctx.font = `500 ${mf}px ${MONO}`;
  while (ctx.measureText(metaText).width > W - 2 * X && mf > 16) ctx.font = `500 ${--mf}px ${MONO}`;
  ctx.fillStyle = '#7fa3b0';
  ctx.fillText(metaText, X, 312);

  let y = 370;
  const cols = cardRowCols(ctx, stats.flatMap((s) => s.rows));
  for (const s of stats) {
    const col = RC_HEX[s.r];
    const boxH = cardBoxH(s);
    ctx.fillStyle = 'rgba(2,10,16,.78)'; ctx.fillRect(X, y, boxW, boxH);
    ctx.strokeStyle = 'rgba(79,227,255,.18)'; ctx.lineWidth = 2; ctx.strokeRect(X, y, boxW, boxH);
    ctx.fillStyle = col; ctx.fillRect(X, y, 5, boxH);
    ctx.fillStyle = '#7fa3b0'; ctx.font = `500 28px ${CN}`;
    ctx.fillText(s.label, X + 34, y + 52);
    ctx.font = `700 24px ${CN}`;
    const tw = ctx.measureText(s.tag).width + 26;
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(X + boxW - 30 - tw, y + 24, tw, 40);
    ctx.fillStyle = col; ctx.fillText(s.tag, X + boxW - 30 - tw + 13, y + 24 + 29);
    ctx.shadowColor = col; ctx.shadowBlur = 24;
    ctx.font = `800 88px Oxanium, sans-serif`;
    const bt = bigText(s.fmt, s.big);
    ctx.fillText(bt, X + 34, y + 140);
    ctx.shadowBlur = 0;
    if (s.unit) {
      const bw = ctx.measureText(bt).width;
      ctx.fillStyle = '#dcf7ff'; ctx.font = `500 30px ${CN}`;
      ctx.fillText(s.unit, X + 34 + bw + 16, y + 138);
    }
    drawCardRows(ctx, s.rows, X + 34, y + 162, boxW - 64, cols);
    if (s.foot) {
      ctx.fillStyle = '#7fa3b0'; ctx.font = `500 24px ${CN}`;
      ctx.fillText(s.foot, X + 34, y + boxH - 22);
    }
    y += boxH + 22;
  }
  if (!L.missing) {
    const lh = 136;
    ctx.fillStyle = 'rgba(240,166,60,.08)'; ctx.fillRect(X, y, boxW, lh);
    ctx.strokeStyle = 'rgba(240,166,60,.35)'; ctx.lineWidth = 2; ctx.strokeRect(X, y, boxW, lh);
    ctx.fillStyle = AMBER; ctx.fillRect(X, y, 5, lh);
    ctx.fillStyle = '#7fa3b0'; ctx.font = `500 28px ${CN}`;
    ctx.fillText(t('led.lifetime'), X + 34, y + 44);
    ctx.shadowColor = AMBER; ctx.shadowBlur = 24; ctx.fillStyle = AMBER;
    ctx.font = `800 64px Oxanium, ${CN}`;
    ctx.fillText(fmtMoney(L.lifetime), X + 34, y + 110);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#7fa3b0'; ctx.font = `500 20px ${CN}`;
    ctx.textAlign = 'right';
    ctx.fillText(t('led.lifetimeSub', { s: WORK_START, r: L.R }), X + boxW - 24, y + 44);
    ctx.textAlign = 'left';
    y += lh + 22;
  }
  if (chase) {
    ctx.font = `500 30px ${CN}`; ctx.fillStyle = '#7fa3b0';
    chaseLines.forEach((ln, i) => ctx.fillText(ln, X, y + 36 + i * 46));
    ctx.fillStyle = AMBER; ctx.font = `800 40px Oxanium, ${CN}`;
    ctx.fillText(chase.hl, hlX, y + 36 + (chaseLines.length - 1) * 46 + (hlWrap ? 50 : 0));
  }
  // 页脚：左边二维码，右边站名、网址和数据来源
  const qy = H - 80 - qrSide;
  drawQR(ctx, X, qy, QR_M);
  const tx = X + qrSide + 28;
  const site = QR_URL.replace(/^https:\/\/|\/$/g, '');
  // 字底下垫一块暗底，免得地球的光点穿过网址
  ctx.font = `500 20px ${MONO}`;
  ctx.fillStyle = 'rgba(2,6,10,.72)'; ctx.fillRect(tx - 14, qy, ctx.measureText(site).width + 28, qrSide);
  ctx.fillStyle = '#dcf7ff'; ctx.font = `700 34px ${CN}`;
  ctx.fillText(t('card.brand'), tx, qy + 42);
  ctx.fillStyle = CYAN; ctx.font = `500 24px ${CN}`;
  ctx.fillText(t('card.scan'), tx, qy + 84);
  ctx.fillStyle = '#7fa3b0'; ctx.font = `500 20px ${MONO}`;
  ctx.fillText(site, tx, qy + 118);
  ctx.fillStyle = '#4d6b76'; ctx.font = `500 18px ${MONO}`;
  ctx.fillText('DATA: WID · UN WPP · WORLD BANK · HURUN', tx, qy + 148);
  return c;
}
// 每栏下面的排名明细：名字、进度条、TOP 几，下一行小字写第几名、超过多少人
// 名字和数字的列宽按整张图所有明细行算，几栏的进度条才能上下对齐
// 名字列最宽 250（Saint Vincent and the Grenadines 这种长国名压窄了写，不然所有进度条都被挤短）
const CARD_LABEL_MAX = 250;
const CARD_EST_W = 64;
function cardRowCols(ctx, rows) {
  ctx.font = `500 24px ${CN}`;
  const labelW = Math.min(CARD_LABEL_MAX, Math.max(110, ...rows.map((row) => ctx.measureText(row.label).width + (row.est ? CARD_EST_W : 0))));
  ctx.font = `700 26px ${MONO}`;
  return { labelW, valW: Math.max(...rows.map((row) => ctx.measureText(row.val).width)) };
}
function drawCardRows(ctx, rows, x, y, w, { labelW, valW }) {
  const bx = x + labelW + 22;
  const bw = w - labelW - 22 - valW - 22;
  rows.forEach((row, i) => {
    const ry = y + i * CARD_ROW_H;
    ctx.fillStyle = '#9fc3cf'; ctx.font = `500 24px ${CN}`;
    const maxLw = labelW - (row.est ? CARD_EST_W : 0);
    ctx.fillText(row.label, x, ry + 28, maxLw);
    if (row.est) {
      const lw = Math.min(maxLw, ctx.measureText(row.label).width);
      ctx.font = `700 18px ${CN}`;
      const ew = ctx.measureText(t('est')).width + 12;
      ctx.strokeStyle = AMBER; ctx.lineWidth = 1.5; ctx.strokeRect(x + lw + 10, ry + 8, ew, 26);
      ctx.fillStyle = AMBER; ctx.fillText(t('est'), x + lw + 16, ry + 28);
    }
    ctx.fillStyle = 'rgba(79,227,255,.12)'; ctx.fillRect(bx, ry + 16, bw, 8);
    ctx.fillStyle = row.col; ctx.shadowColor = row.col; ctx.shadowBlur = 10;
    ctx.fillRect(bx, ry + 16, bw * Math.max(0.01, Math.min(1, row.frac)), 8);
    ctx.shadowBlur = 0;
    ctx.font = `700 26px ${MONO}`; ctx.textAlign = 'right';
    ctx.fillText(row.val, x + w, ry + 28);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7fa3b0'; ctx.font = `500 20px ${CN}`;
    ctx.fillText(row.note, bx, ry + 54);
  });
}
async function saveImage() {
  if (!state.result) return;
  const c = await drawCard(state.result);
  // 微信等内置浏览器不支持下载，弹出图片让人长按保存；长按保存只认 data: 地址，这里只能用 toDataURL
  if (/MicroMessenger|QQ\/|Weibo|Mobile/i.test(navigator.userAgent)) { showImage(c.toDataURL('image/png')); return; }
  c.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = en() ? 'earth-online-dossier.png' : '地球Online玩家档案.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }, 'image/png');
}
function showImage(url) {
  const back = document.activeElement;
  const m = document.createElement('div');
  m.id = 'img-modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.tabIndex = -1;
  m.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(2,6,10,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px';
  m.innerHTML = `<img src="${url}" alt="${esc(t('res.save'))}" style="max-width:min(420px,100%);max-height:78vh;border:1px solid rgba(79,227,255,.3)"><p style="color:#7fa3b0;margin:0">${t('img.hint')}</p>`;
  const close = () => { m.remove(); document.removeEventListener('keydown', onKey); back?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  m.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  $('#img-modal')?.remove();
  document.body.append(m);
  m.focus();
}

// ---------- 富豪榜 ----------
const richLi = (r, i) => `<li><span class="no">${String(i + 1).padStart(2, '0')}</span><span class="who"><b>${esc(nameOf(r))}</b><small>${esc(coOf(r))}</small></span><span class="w">${richWealth(r)}</span></li>`;
const noneLi = () => `<li><span class="no">--</span><span class="who"><b>${t('rich.none')}</b><small>${t('rich.noneSub')}</small></span></li>`;
function renderWorldRich() {
  $('#rich-world').innerHTML = D.rich.world.map(richLi).join('');
}
function renderCountryRich() {
  const c = countryByIso(C.iso3);
  // 人数按实际列出的写：第 5 名并列的会多列几个，不满 5 个的有几个写几个
  $('#rich-country-title').textContent = t('rich.country', { c: nameOf(c), n: Math.max(1, C.rich.length) });
  $('#rich-country').innerHTML = C.rich.length ? C.rich.map(richLi).join('') : noneLi();
}
function renderProvRich(p) {
  $('#rich-prov-title').textContent = t('rich.prov', { c: nameOf(p), n: Math.max(1, p.richest.length) });
  $('#rich-prov').innerHTML = p.richest.length ? p.richest.map(richLi).join('') : noneLi();
}

// ---------- 区服方块 ----------
const PROV_ABBR = {
  110000: 'BJ', 120000: 'TJ', 130000: 'HE', 140000: 'SX', 150000: 'NM', 210000: 'LN', 220000: 'JL', 230000: 'HL',
  310000: 'SH', 320000: 'JS', 330000: 'ZJ', 340000: 'AH', 350000: 'FJ', 360000: 'JX', 370000: 'SD', 410000: 'HA',
  420000: 'HB', 430000: 'HN', 440000: 'GD', 450000: 'GX', 460000: 'HI', 500000: 'CQ', 510000: 'SC', 520000: 'GZ',
  530000: 'YN', 540000: 'XZ', 610000: 'SN', 620000: 'GS', 630000: 'QH', 640000: 'NX', 650000: 'XJ', 710000: 'TW',
  810000: 'HK', 820000: 'MO',
};
function renderChina() {
  const el = $('#china-tiles');
  el.classList.toggle('en', en());
  el.innerHTML = D.provinces.map((p) => {
    const b = binOf(p.incomeMean, PROV_CUTS);
    const v = p.incomeMean ? (en() ? `${Math.round(p.incomeMean / 1e3)}K` : `${trim0((p.incomeMean / 1e4).toFixed(1))}万`) : '—';
    // 英文名在窄屏方块里放不下，小屏改显示两字母缩写（GB/T 2260 的省级字母代码）
    const name = en() ? `<span class="full">${esc(p.en)}</span><span class="abbr">${PROV_ABBR[p.code]}</span>` : esc(p.zh);
    return `<button type="button" class="tile" data-code="${p.code}" style="grid-column:${p.col + 1};grid-row:${p.row + 1};background:${fillOf(b)};color:${inkOf(b)}" aria-label="${esc(nameOf(p))} ${v}">${name}<small>${v}</small></button>`;
  }).join('');
  legend($('#china-legend'), PROV_CUTS, (v) => (en() ? `${v / 1e3}K` : `${v / 1e4}万`), t('china.nodata'), t('china.legend'));
  if (state.selProv) selectProv(state.selProv);
  markMine();
}
function markMine() {
  const code = C?.iso3 === 'CHN' ? $('#prov').value : '';
  document.querySelectorAll('.tile').forEach((tl) => tl.classList.toggle('mine', tl.dataset.code === code));
}
function selectProv(code) {
  const p = provByCode(code);
  if (!p) return;
  state.selProv = code;
  document.querySelectorAll('.tile').forEach((tl) => tl.classList.toggle('sel', tl.dataset.code === code));
  renderProvRich(p);
  const rows = [];
  if (p.incomeMean) rows.push([t('prov.income'), t('prov.incomeV', { v: fmtInt(p.incomeMean), r: p.incomeRatio.toFixed(2) })]);
  if (p.pop) rows.push([t('prov.pop'), t('prov.popV', { v: fmtCount(p.pop) })]);
  if (p.lifeExp2020) rows.push([t('prov.life'), t('prov.lifeV', { v: p.lifeExp2020 })]);
  const top = p.richest[0];
  rows.push([t('prov.top'), top ? `${esc(nameOf(top))}, ${richMoney(top)}` : t('prov.noRich')]);
  let extra = '';
  const res = state.result;
  if (res?.income != null && C.iso3 === 'CHN' && p.incomeRatio) {
    const s = server(pctBelow(C.pretax, res.income / p.incomeRatio), p.adults);
    extra = `<p>${t('prov.ifHere', { p: fmtPct(s.top), r: fmtCount(s.rank) })}<span class="est">${t('est')}</span></p>`;
  }
  const setBtn = p.incomeMean && !($('#country').value === 'CHN' && $('#prov').value === code) ? `<p><button type="button" class="link" id="set-prov">${t('prov.set')}</button></p>` : '';
  $('#china-detail').innerHTML = `<p class="hud-title mono"><span>${p.code}</span>${fmtLatLon(p.lat, p.lon)}</p><h3>${esc(nameOf(p))}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}${setBtn}`;
  $('#set-prov')?.addEventListener('click', async () => {
    $('#prov').value = code;
    // 走和下拉框换国家同一条路，世界服、金额换算、排名都会跟着更新
    if (C?.iso3 !== 'CHN') await switchCountry('CHN');
    else if (state.result) await compute();
    if (!state.result) { save(readForm()); markMine(); selectProv(code); }
  });
}

// ---------- 世界服：收入分布带 ----------
// 横轴是人均国民收入的对数，每个国家一个点，撞在一起的上下错开
const SW = { w: 1000, h: 252, x0: 40, x1: 975, lo: 700, hi: 160000, cy: 112, r: 6, gap: 12.6, axisY: 214 };
const swX = (v) => SW.x0 + ((Math.log(Math.min(SW.hi, Math.max(SW.lo, v))) - Math.log(SW.lo)) / (Math.log(SW.hi) - Math.log(SW.lo))) * (SW.x1 - SW.x0);
const LABELED = ['CHN', 'USA', 'IND', 'JPN', 'NGA', 'DEU', 'BRA'];
let swarmPlaced = null;
function renderWorld() {
  if (!swarmPlaced) {
    swarmPlaced = [];
    for (const c of D.countries.filter((x) => x.gni).sort((a, b) => a.gni - b.gni)) {
      const x = swX(c.gni);
      for (let k = 0; k < 40; k++) {
        const step = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
        const y = SW.cy + step * SW.gap;
        if (swarmPlaced.every((p) => Math.hypot(p.x - x, p.y - y) >= SW.gap)) { swarmPlaced.push({ x, y, c }); break; }
      }
    }
  }
  const mine = C?.iso3;
  const ticks = [1000, 2000, 5000, 10000, 20000, 50000, 100000];
  const tickLabel = (v) => (en() ? `${v / 1e3}K` : v >= 1e4 ? `${v / 1e4}万` : `${v / 1e3}千`);
  const tt = (v) => (Math.log(v) - Math.log(SW.lo)) / (Math.log(SW.hi) - Math.log(SW.lo));
  const labeled = new Set([...LABELED, mine]);
  const svg = $('#world-svg');
  svg.setAttribute('viewBox', `0 0 ${SW.w} ${SW.h}`);
  svg.innerHTML = `
    <g class="axis">
      <line x1="${SW.x0}" x2="${SW.x1}" y1="${SW.axisY}" y2="${SW.axisY}"/>
      ${ticks.map((v) => `<line class="grid" x1="${swX(v)}" x2="${swX(v)}" y1="14" y2="${SW.axisY}"/><text x="${swX(v)}" y="${SW.axisY + 18}">${tickLabel(v)}</text>`).join('')}
      <text class="cap" x="${SW.x0}" y="${SW.axisY + 34}">${t('world.poorer')}</text>
      <text class="cap end" x="${SW.x1}" y="${SW.axisY + 34}">${t('world.richer')}</text>
    </g>
    <g class="dots">${swarmPlaced.map(({ x, y, c }) => `<circle data-iso="${c.iso3}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${SW.r}"
      class="${c.iso3 === mine ? 'me' : ''}" style="fill-opacity:${(0.3 + 0.7 * tt(c.gni)).toFixed(2)}"><title>${esc(nameOf(c))}: ${Math.round(c.gni)}</title></circle>`).join('')}</g>
    <g class="labels">${swarmPlaced.filter((p) => labeled.has(p.c.iso3)).map(({ x, y, c }) => {
      const up = y <= SW.cy;
      const name = en() ? c.en : c.zh.replace(/共和国|联邦$/g, '');
      return `<text class="${c.iso3 === mine ? 'me' : ''}" x="${x.toFixed(1)}" y="${(up ? y - 11 : y + 20).toFixed(1)}">${esc(name)}</text>`;
    }).join('')}</g>
    <g id="you-mark"></g>`;
  fillCountrySelect($('#country-pick'), false, true);
  if (state.selCountry) $('#country-pick').value = state.selCountry;
  updateWorldYou();
}
// 你的收入折成国际元，在分布带上画一条竖线
function updateWorldYou() {
  const g = $('#you-mark');
  if (!g) return;
  const inc = state.result?.income;
  const withData = D.countries.filter((c) => c.gni);
  if (!(inc > 0)) {
    g.innerHTML = '';
    $('#world-verdict').innerHTML = t('world.empty');
    return;
  }
  const usd = inc / C.ppp;
  const x = swX(usd);
  const below = withData.filter((c) => c.gni < usd).length;
  const anchor = x > SW.w * 0.8 ? 'end' : 'start';
  const tx = anchor === 'end' ? x - 8 : x + 8;
  const u = fmtInt(usd);
  g.innerHTML = `<line class="you" x1="${x}" x2="${x}" y1="10" y2="${SW.axisY}"/>
    <text class="you" x="${tx}" y="22" text-anchor="${anchor}">${t('world.you', { u })}</text>`;
  $('#world-verdict').innerHTML = t('world.verdict', { u, n: below, t: withData.length });
}
function showCountry(iso) {
  const c = countryByIso(iso);
  if (!c) return;
  state.selCountry = iso;
  $('#country-pick').value = iso;
  document.querySelectorAll('#world-svg circle').forEach((r) => r.classList.toggle('sel', r.dataset.iso === iso));
  const reg = D.regions[c.region];
  const rows = [[t('c.region'), esc(reg ? nameOf(reg) : '')]];
  const gv = c.gni ? fmtInt(c.gni) : null;
  rows.push([t('c.gni'), gv ? t('c.gniV', { v: gv, y: c.gniYear }) : t('c.nodata')]);
  if (c.pop) rows.push([t('c.pop'), fmtCount(c.pop)]);
  let extra = '';
  const inc = state.result?.income;
  if (inc > 0 && c.gni) {
    const usd = inc / C.ppp;
    extra = `<p>${t('c.vs', { u: fmtInt(usd), x: fmtTimes(usd / c.gni, 'times') })}</p>`;
  }
  $('#world-detail').innerHTML = `<p class="hud-title mono"><span>${c.iso3}</span>${fmtLatLon(c.lat, c.lon)}</p><h3>${esc(nameOf(c))}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}`;
}

// ---------- 遥测和时钟 ----------
function startTelemetry() {
  const p0 = D.population.worldMid2026;
  const perMs = (D.population.worldMid2027 - p0) / (365.25 * 864e5);
  const t0 = Date.UTC(2026, 6, 1);
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => {
    $('#online').textContent = Math.round(p0 + (Date.now() - t0) * perMs).toLocaleString('en-US');
    const d = new Date();
    const tz = -d.getTimezoneOffset() / 60;
    $('#clock').textContent = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} UTC${tz >= 0 ? '+' : ''}${tz}`;
  };
  state.perSec = (perMs * 1000).toFixed(1);
  tick();
  setInterval(tick, 1000);
}
function renderTelemetry() {
  if (state.perSec) $('#growth').textContent = t('tel.perSec', { n: state.perSec });
  $('#adults-wo').textContent = fmtCount(D.world.adults);
  if (C) {
    $('#adults-c-label').textContent = t('tel.adultsCn', { c: nameOf(countryByIso(C.iso3)) });
    $('#adults-c').textContent = fmtCount(C.adults);
  }
}

// ---------- 语言 ----------
// 切语言时把所有动态内容按新语言重画一遍
function fillProvSelect() {
  const keep = $('#prov').value;
  $('#prov').innerHTML = `<option value="">${t('form.provNone')}</option>${D.provinces.filter((p) => p.incomeMean).map((p) => `<option value="${p.code}">${esc(nameOf(p))}</option>`).join('')}`;
  $('#prov').value = keep;
}
function renderAll() {
  applyStatic();
  document.title = en() ? 'Earth Online Leaderboard' : '地球Online全服排名';
  $('#globe').setAttribute('aria-label', t('globe.aria'));
  renderBasis();
  fillCountrySelect($('#country'), true, false);
  fillProvSelect();
  renderTelemetry();
  renderWorldRich();
  if (C) renderCountryRich();
  renderChina();
  renderWorld();
  showParsed('income');
  showParsed('wealth');
  if (!state.result) { $('#globe-status').textContent = t('globe.scan'); }
  renderResult(false);
}

// ---------- 启动 ----------
async function init() {
  // 语言：链接里的 ?lang=en|zh 优先，其次是上次手动切换的，最后看浏览器语言
  let l = new URLSearchParams(location.search).get('lang');
  if (!l) try { l = localStorage.getItem('eo-lang'); } catch (e) { /* 隐私模式 */ }
  setLang(l || (/^zh/i.test(navigator.language) ? 'zh' : 'en'));
  try {
    const [data, globe] = await Promise.all([fetchJson('data.json'), fetchJson('globe.json')]);
    D = data;
    loadGlobe(globe);
  } catch (e) {
    applyStatic();
    $('#form-msg').textContent = t('err.load');
    return;
  }
  // 下拉框先填好，存档才能恢复到上面
  fillCountrySelect($('#country'), true, false);
  $('#country').value = guessCountry();
  fillProvSelect();
  const f = restore();
  restoreLedger();
  try {
    await loadCountry($('#country').value);
  } catch (e) {
    $('#form-msg').textContent = t('err.load');
  }
  startTelemetry();
  setupGlobe();
  renderAll();
  selectProv((provByCode(f?.prov) ?? provByCode('440000')).code);

  // 查过排名之后，打字停下 0.4 秒就重算，不用等离开输入框（不少人改完数字直接往下看，看到的是旧结果）。
  // 输到一半的（「2.」「19」）先不算，免得错误提示一闪一闪
  let typing;
  const typedOk = (id) => {
    const v = $(`#${id}`).value.trim();
    return id === 'birth' ? v === '' || /^\d{4}$/.test(v) : !Number.isNaN(parseMoney(v));
  };
  // 年份一输满 4 位（或用上下箭头调到）就检查，不对当场提示，不用等点按钮。
  // 改对了把年份提示收掉：不管它是这里出的还是点查询时出的，别的提示（金额没认出来之类）不动
  const checkBirth = () => {
    const v = $('#birth').value.trim();
    const err = /^\d{4}$/.test(v) ? birthError(v) : '';
    const msg = $('#form-msg');
    if (err) msg.textContent = err;
    else if ([birthError('1'), birthError('9999')].includes(msg.textContent)) msg.textContent = '';
  };
  for (const id of ['income', 'wealth', 'birth']) {
    $(`#${id}`).addEventListener('input', () => {
      if (id === 'birth') checkBirth(); else showParsed(id);
      clearTimeout(typing);
      typing = setTimeout(() => typedOk(id) && recompute(), 400);
    });
  }
  for (const id of ['mi', 'me', 'retire', 'pension']) $(`#${id}`).addEventListener('input', () => { saveLedger(); renderLedger(); });
  $('#ledger-form').addEventListener('submit', (e) => e.preventDefault());
  $('#country').addEventListener('change', () => switchCountry($('#country').value));
  $('#prov').addEventListener('change', () => { markMine(); recompute(); });
  // 性别下拉框、粘贴后直接离开输入框这类，靠 change 事件重算
  for (const id of ['sex', 'birth', 'income', 'wealth']) $(`#${id}`).addEventListener('change', recompute);
  $('#save-img').addEventListener('click', saveImage);
  $('#country-pick').addEventListener('change', (e) => e.target.value && showCountry(e.target.value));
  // 分布带上的点只给鼠标点；键盘用户用下面的下拉框，免得要按 200 次 Tab 才能走过去
  $('#world-svg').addEventListener('click', (e) => { const r = e.target.closest('circle'); if (r) showCountry(r.dataset.iso); });
  $('#china-tiles').addEventListener('click', (e) => { const tl = e.target.closest('.tile'); if (tl) selectProv(tl.dataset.code); });
  $('#lang').addEventListener('click', () => {
    setLang(en() ? 'zh' : 'en');
    try { localStorage.setItem('eo-lang', getLang()); } catch (e) { /* 隐私模式 */ }
    // 链接里的 ?lang= 优先级最高，不去掉的话刷新又会变回去
    const u = new URL(location.href);
    if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); history.replaceState(null, '', u); }
    renderAll();
  });
  // 提交后先让人看到地球转过去锁定，档案在下面，靠表单下的链接过去；没算出结果就别滚
  $('#form').addEventListener('submit', async (e) => {
    // 打完字马上回车的，别让 0.4 秒后的自动重算再把刚出的结果重画一遍（会打断数字滚动）
    clearTimeout(typing);
    if (!(await compute(e))) return;
    $('#to-results').hidden = false;
    const gw = $('.globe-wrap').getBoundingClientRect();
    if (gw.top < 0 || gw.bottom > innerHeight) $('.globe-wrap').scrollIntoView({ block: 'center' });
  });
  if (f && (f.birth || f.income || f.wealth)) await compute();
  window.__ready = true;
}
init();
