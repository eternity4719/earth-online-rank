const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MONO = '"JetBrains Mono", Consolas, monospace';
const CN = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const CYAN = '#4fe3ff';
const AMBER = '#f0a63c';

let D;
const state = { result: null, selCountry: null };

// ---------- 格式 ----------
const trim0 = (s) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
function fmtMoney(x) {
  const a = Math.abs(x);
  if (a >= 1e12) return `${trim0((x / 1e12).toFixed(2))} 万亿元`;
  if (a >= 1e8) return `${trim0((x / 1e8).toFixed(a >= 1e10 ? 0 : 1))} 亿元`;
  if (a >= 1e4) return `${trim0((x / 1e4).toFixed(1))} 万元`;
  return `${Math.round(x)} 元`;
}
// 人数、名次：「2.45 亿」「6802 万」「3210」
function fmtCount(n) {
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`;
  if (n >= 1e6) return `${Math.round(n / 1e4)} 万`;
  if (n >= 1e4) return `${trim0((n / 1e4).toFixed(1))} 万`;
  return `${Math.round(n)}`;
}
const fmtPct = (p) => (p < 0.1 ? p.toFixed(3) : p < 1 ? p.toFixed(2) : p.toFixed(1));
// 带单位的倍数、年数：「341.7 万年」「12 倍」
function fmtTimes(x, unit) {
  if (x >= 1e8) return `${trim0((x / 1e8).toFixed(1))} 亿${unit}`;
  if (x >= 1e4) return `${trim0((x / 1e4).toFixed(1))} 万${unit}`;
  if (x >= 100) return `${Math.round(x)} ${unit}`;
  return `${trim0(x.toFixed(1))} ${unit}`;
}
const fmtLatLon = (lat, lon) => `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;

// 「12万」「1.5亿」「30000」「3k」都认
function parseMoney(s) {
  const t = String(s ?? '').trim().replace(/[,，\s元]/g, '');
  if (!t) return null;
  const m = /^(-?\d+(?:\.\d+)?)(万|w|亿|千|k)?$/i.exec(t);
  if (!m) return NaN;
  const mult = { '万': 1e4, w: 1e4, W: 1e4, '亿': 1e8, '千': 1e3, k: 1e3, K: 1e3 }[m[2]] ?? 1;
  return Number(m[1]) * mult;
}

// ---------- 分位 ----------
// th = [[p, v], ...]：v 是进入「前 (100-p)%」的最低值。返回比 x 低的人占百分之几。
// 最高一档以上按帕累托尾巴外推，斜率取最后两档。
function pctBelow(th, x) {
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
  const d = D.dist[kind];
  const out = {
    world: server(pctBelow(d[`WO-${basis}`], x / D.dist.cnyPerUsd[basis]), D.dist.adults.WO),
    china: server(pctBelow(d.CN, x), D.dist.adults.CN),
  };
  if (kind === 'income' && prov?.incomeRatio) out.prov = server(pctBelow(d.CN, x / prov.incomeRatio), prov.adults);
  return out;
}

// ---------- 稀有度和称号 ----------
const RARITY = ['普通', '精良', '稀有', '史诗', '传说'];
const RC_HEX = ['#8ea3ad', '#5ef0a0', '#4fe3ff', '#c58bff', '#f0a63c'];
const rarityOf = (top) => (top <= 1 ? 4 : top <= 10 ? 3 : top <= 30 ? 2 : top <= 60 ? 1 : 0);
const rc = (r) => `var(--r${r})`;

function titleOf(inc, wea, age) {
  const i = inc?.china.top ?? 100;
  const w = wea?.china.top ?? 100;
  if (w <= 1 && i <= 1) return '隐藏大佬';
  if (w <= 1) return '国服大户';
  if (i <= 1) return '顶级打金玩家';
  if (w <= 10 && i <= 10) return '精英玩家';
  if (i <= 10) return '打金能手';
  if (w <= 10) return '囤货达人';
  if (i <= 40 || w <= 40) return '中坚玩家';
  if (age != null && age < 26) return '新手村常驻';
  return '普通玩家';
}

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
function drawLock(ctx, cx, cy, R, lat0, lon0, t, now, scale) {
  const p = project(lat0, lon0, t.lat, t.lon);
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
  if (!t.label1) return;
  // 引线拉向空间大的一侧；手机上两边都窄，放不下就按比例缩小字号
  ctx.font = `700 ${11 * k}px ${MONO}`;
  const w1 = ctx.measureText(t.label1).width;
  ctx.font = `600 ${14 * k}px ${CN}`;
  const w2 = ctx.measureText(t.label2).width;
  const room = (d) => (d > 0 ? ctx.canvas.width - x : x) - 48 * k;
  // 优先朝球外侧拉；那一侧放不下才换到空间大的一侧
  const out = x > cx ? 1 : -1;
  const dir = room(out) >= Math.max(w1, w2) ? out : room(1) >= room(-1) ? 1 : -1;
  const ex = x + dir * 40 * k;
  const ey = y - 38 * k;
  const avail = room(dir);
  const fit = Math.min(1, avail / Math.max(w1, w2));
  ctx.beginPath(); ctx.moveTo(x + dir * g, y - g); ctx.lineTo(ex, ey); ctx.lineTo(ex + dir * Math.max(w1, w2) * fit, ey); ctx.stroke();
  ctx.textAlign = dir > 0 ? 'left' : 'right';
  ctx.font = `700 ${11 * k * fit}px ${MONO}`; ctx.fillStyle = AMBER;
  ctx.fillText(t.label1, ex, ey - 7 * k);
  ctx.font = `600 ${14 * k * fit}px ${CN}`; ctx.fillStyle = '#dcf7ff';
  ctx.fillText(t.label2, ex, ey + 18 * k);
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

function frame() {
  requestAnimationFrame(frame);
  // 用 performance.now() 而不是回调参数：动画起点也是它记的，两者在部分环境下不同步
  const now = performance.now();
  if (!G.visible || !GP) return;
  const cv = $('#globe');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = cv.clientWidth;
  if (cv.width !== Math.round(size * dpr)) { cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); }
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
  if (!REDUCED) G.ring += dt * 0.004;

  const ctx = cv.getContext('2d');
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
  new IntersectionObserver(([e]) => { G.visible = e.isIntersecting; }).observe(cv);
  cv.addEventListener('pointerdown', (e) => { G.drag = { x: e.clientX, y: e.clientY }; G.anim = null; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (!G.drag) return;
    const k = 180 / cv.clientWidth;
    G.lon0 -= (e.clientX - G.drag.x) * k;
    G.lat0 = Math.max(-70, Math.min(70, G.lat0 + (e.clientY - G.drag.y) * k));
    G.drag = { x: e.clientX, y: e.clientY };
  });
  const end = () => { G.drag = null; };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  requestAnimationFrame(frame);
}
function lockOn(lat, lon, label1, label2) {
  const dLon = ((lon - G.lon0 + 540) % 360) - 180;
  G.target = { lat, lon, label1, label2 };
  const toLat = Math.max(-50, Math.min(50, lat - 8));
  if (REDUCED) { G.lat0 = toLat; G.lon0 += dLon; } else G.anim = { t0: performance.now(), dur: 1800, lat: G.lat0, lon: G.lon0, toLat, dLon };
  const st = $('#globe-status');
  st.textContent = `TARGET LOCKED · ${fmtLatLon(lat, lon)}`;
  st.classList.add('locked');
}

// ---------- 表单 ----------
const provByCode = (c) => D.provinces.find((p) => p.code === c);
function readForm() {
  return {
    birth: $('#birth').value.trim(), sex: $('#sex').value, prov: $('#prov').value,
    income: $('#income').value, wealth: $('#wealth').value,
    basis: document.querySelector('input[name="basis"]:checked').value,
  };
}
function save(f) { try { localStorage.setItem('eo-form', JSON.stringify(f)); } catch (e) { /* 隐私模式 */ } }
function restore() {
  let f = null;
  try { f = JSON.parse(localStorage.getItem('eo-form') || 'null'); } catch (e) { return null; }
  if (!f) return null;
  $('#birth').value = f.birth ?? '';
  $('#sex').value = f.sex ?? 'male';
  $('#prov').value = f.prov ?? '';
  $('#income').value = f.income ?? '';
  $('#wealth').value = f.wealth ?? '';
  const r = document.querySelector(`input[name="basis"][value="${f.basis}"]`);
  if (r) r.checked = true;
  return f;
}
function showParsed(id) {
  const v = parseMoney($(`#${id}`).value);
  $(`#${id}-parsed`).textContent = v == null ? '' : Number.isNaN(v) ? '写数字，如 12万' : `= ${fmtMoney(v)}`;
}

function compute(e) {
  e?.preventDefault();
  const f = readForm();
  save(f);
  const year = D.life.year;
  const birth = Number(f.birth);
  const income = parseMoney(f.income);
  const wealth = parseMoney(f.wealth);
  const prov = provByCode(f.prov);
  const msg = $('#form-msg');
  const birthOk = f.birth !== '' && Number.isInteger(birth) && birth >= 1926 && birth <= year - 18;
  if (f.birth !== '' && !birthOk) { msg.textContent = `入服年份要在 1926 到 ${year - 18} 之间，这里只和成年人比。`; return; }
  if (Number.isNaN(income) || Number.isNaN(wealth)) { msg.textContent = '收入或净资产没认出来，写数字就行，如 12万。'; return; }
  if (!birthOk && income == null && wealth == null) { msg.textContent = '至少填一项再查询。'; return; }
  msg.textContent = '';

  const r = { f, prov, income, wealth, birth: birthOk ? birth : null, age: birthOk ? year - birth : null };
  if (income != null) r.inc = rank('income', income, f.basis, prov);
  if (wealth != null) r.wea = rank('wealth', wealth, f.basis, prov);
  if (birthOk) {
    const k = f.sex;
    r.life = {
      cn: D.life.surv[`CHN.${k}`][birth], wo: D.life.surv[`WORLD.${k}`][birth],
      exCn: D.life.ex[`CHN.${k}`][Math.min(r.age, 100)], exWo: D.life.ex[`WORLD.${k}`][Math.min(r.age, 100)],
    };
  }
  r.title = titleOf(r.inc, r.wea, r.age);
  r.lock = lockTarget(r);
  state.result = r;

  renderCard(r);
  renderBreakdown(r);
  $('#results').hidden = false;
  lockOn(r.lock.lat, r.lock.lon, r.lock.label1, r.lock.label2);
  if (prov) selectProv(prov.code);
  markMine();
  updateWorldYou();
  if (state.selCountry) showCountry(state.selCountry);
  countUp();
}
// 锁定点：填了省份就锁省会，没填锁全国中心
function lockTarget(r) {
  const best = r.inc ?? r.wea;
  const line = best ? `${r.inc ? '收入' : '资产'} 国服 TOP ${fmtPct(best.china.top)}%` : `${r.title}`;
  if (r.prov) return { lat: r.prov.lat, lon: r.prov.lon, label1: `PLAYER LOCKED · ${r.prov.short}区`, label2: line };
  return { lat: 34.5, lon: 108.9, label1: 'PLAYER LOCKED · 国服', label2: line };
}

// ---------- 玩家档案卡 ----------
function statLines(r) {
  const out = [];
  const provName = r.prov?.short;
  const sub = (x) => [`国服第 ${fmtCount(x.china.rank)}名`, `全服 TOP ${fmtPct(x.world.top)}%`, x.prov ? `${provName}区 TOP ${fmtPct(x.prov.top)}%` : null].filter(Boolean);
  if (r.inc) {
    const rr = rarityOf(r.inc.china.top);
    out.push({ label: '收入 · 国服', r: rr, tag: RARITY[rr], big: r.inc.china.top, fmt: 'top', sub: sub(r.inc) });
  }
  if (r.wea) {
    const rr = rarityOf(r.wea.china.top);
    out.push({ label: '净资产 · 国服', r: rr, tag: RARITY[rr], big: r.wea.china.top, fmt: 'top', sub: sub(r.wea) });
  }
  if (r.life) {
    out.push({
      label: '生存 · 同年入服的玩家', r: 1, tag: '在线', big: r.life.cn * 100, fmt: 'pct', unit: '仍在线',
      sub: [`剩余游戏时长约 ${r.life.exCn} 年`, `全服同期 ${fmtPct(r.life.wo * 100)}% 在线`],
    });
  }
  return out;
}
const bigText = (fmt, v) => (fmt === 'top' ? `TOP ${fmtPct(v)}%` : `${fmtPct(v)}%`);
function chaseLine(r) {
  const topC = D.rich.china[0];
  const topW = D.rich.world[0];
  if (r.income > 0) return { text: `追上国服首富${topC.name}，不吃不喝要`, hl: fmtTimes(topC.wealth / r.income, '年') };
  if (r.wealth > 0) return { text: `全服首富${topW.name}的身家是你的`, hl: fmtTimes(topW.wealth / r.wealth, '倍') };
  return null;
}
function metaLine(r) {
  return [r.age != null ? `LV.${r.age}` : null, `区服 ${r.prov ? r.prov.short : '未填'}`, r.birth ? `${r.birth} 年入服` : null].filter(Boolean);
}
function renderCard(r) {
  const meta = metaLine(r).map((m) => `<span>${m.replace(/^LV\.(\d+)/, 'LV.<b>$1</b>')}</span>`).join('');
  const stats = statLines(r).map((s) => `<div class="st" style="--rc:${rc(s.r)}">
      <div class="st-head"><span>${s.label}</span><span class="tag">${s.tag}</span></div>
      <div class="st-main"><span class="big" data-to="${s.big}" data-fmt="${s.fmt}">${bigText(s.fmt, s.big)}</span>${s.unit ? `<span class="unit">${s.unit}</span>` : ''}</div>
      <div class="st-sub">${s.sub.join(' ｜ ')}</div>
    </div>`).join('');
  const chase = chaseLine(r);
  $('#pcard').innerHTML = `
    <div class="pc-top"><span>EARTH ONLINE // PLAYER DOSSIER</span><b>S2026</b></div>
    <div class="pc-title">${r.title}</div>
    <div class="pc-meta">${meta}<span>${fmtLatLon(r.lock.lat, r.lock.lon)}</span></div>
    <div class="pc-stats">${stats}</div>
    ${chase ? `<div class="pc-foot">${esc(chase.text)} <b>${chase.hl}</b></div>` : ''}
    <div class="pc-brand"><span>地球Online全服排名</span><span>DATA: WID · UN · NBS · HURUN</span></div>`;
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
function lvRow(label, s, est) {
  const rr = rarityOf(s.top);
  return `<div class="lv" style="--rc:${rc(rr)}">
    <span>${label}${est ? '<span class="est">估算</span>' : ''}</span>
    <div class="meter"><i style="width:${Math.max(1, Math.min(100, s.pct))}%"></i></div>
    <span class="rk" style="color:${rc(rr)}">TOP ${fmtPct(s.top)}%</span>
    <span class="note">第 ${fmtCount(s.rank)}名 · 超过约 ${fmtCount(s.beat)}人</span>
  </div>`;
}
function renderBreakdown(r) {
  const parts = [];
  const provName = r.prov?.short;
  if (r.inc) {
    parts.push(`<section class="bk hud"><h3>收入排名 <small>税后年收入 ${fmtMoney(r.income)}</small></h3>
      ${lvRow('全服', r.inc.world)}${lvRow('国服', r.inc.china)}${r.inc.prov ? lvRow(`${provName}区`, r.inc.prov, true) : ''}
      ${r.prov ? '' : '<p>选了区服（省份）才有本省排名。</p>'}</section>`);
  }
  if (r.wea) {
    parts.push(`<section class="bk hud"><h3>净资产排名 <small>净资产 ${fmtMoney(r.wealth)}</small></h3>
      ${lvRow('全服', r.wea.world)}${lvRow('国服', r.wea.china)}
      <p>区服：没有分省的财富分布数据，暂不排名。</p></section>`);
  }
  if (r.life) {
    const sexName = { male: '男性', female: '女性', both: '人' }[r.f.sex];
    const row = (label, s) => `<div class="lv" style="--rc:var(--r1)"><span>${label}</span>
      <div class="meter"><i style="width:${s * 100}%"></i></div><span class="rk" style="color:var(--r1)">${fmtPct(s * 100)}%</span>
      <span class="note">同批玩家已有 ${fmtPct(100 - s * 100)}% 下线</span></div>`;
    parts.push(`<section class="bk hud"><h3>同年入服的玩家 <small>${r.birth} 年出生的${sexName}</small></h3>
      ${row('国服', r.life.cn)}${row('全服', r.life.wo)}
      <p>按 ${D.life.year} 年的死亡水平，${r.age} 岁的中国${sexName}平均还能活 ${r.life.exCn} 年，全世界是 ${r.life.exWo} 年。${r.birth < 1950 ? '1950 年以前没有逐年生命表，那几年按 1950 年算，比例会偏高。' : ''}</p></section>`);
  }
  $('#breakdown').innerHTML = parts.join('');
}

// ---------- 保存成图片 ----------
function wrapText(ctx, text, maxW) {
  const lines = [];
  let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch;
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
async function drawCard(r) {
  const W = 1080;
  const H = 1440;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  try { await Promise.all([document.fonts.load('800 90px Oxanium'), document.fonts.load(`700 24px ${MONO}`)]); } catch (e) { /* 用后备字体 */ }

  ctx.fillStyle = '#02060a'; ctx.fillRect(0, 0, W, H);
  // 地球压在右下，转到玩家所在的位置
  const gx = W * 0.74;
  const gy = H * 0.9;
  const GR = 560;
  const lat0 = Math.max(-50, Math.min(50, r.lock.lat - 8));
  drawSphere(ctx, gx, gy, GR, lat0, r.lock.lon, 5);
  // 分享图上只画准星，不画标签，免得和左边的字叠在一起
  drawLock(ctx, gx, gy, GR, lat0, r.lock.lon, { lat: r.lock.lat, lon: r.lock.lon }, 0, 2.2);
  // 左侧压一层渐暗，保证字看得清
  const veil = ctx.createLinearGradient(0, 0, W, 0);
  veil.addColorStop(0, 'rgba(2,6,10,.92)'); veil.addColorStop(0.62, 'rgba(2,6,10,.55)'); veil.addColorStop(1, 'rgba(2,6,10,0)');
  ctx.fillStyle = veil; ctx.fillRect(0, 0, W, H);
  // 扫描线
  ctx.fillStyle = 'rgba(255,255,255,.025)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  corners(ctx, 36, 36, W - 72, H - 72, 44, CYAN);

  const X = 84;
  ctx.font = `700 24px ${MONO}`; ctx.fillStyle = CYAN;
  ctx.fillText('EARTH ONLINE // PLAYER DOSSIER', X, 120);
  ctx.textAlign = 'right'; ctx.fillStyle = AMBER;
  ctx.fillText('S2026', W - X, 120);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#dcf7ff'; ctx.font = `800 100px ${CN}`;
  ctx.fillText(r.title, X, 250);
  ctx.fillStyle = '#7fa3b0'; ctx.font = `500 28px ${MONO}`;
  ctx.fillText([...metaLine(r), fmtLatLon(r.lock.lat, r.lock.lon)].join('   '), X, 312);

  let y = 370;
  const stats = statLines(r);
  const boxW = 790;
  const boxH = 210;
  for (const s of stats) {
    const col = RC_HEX[s.r];
    ctx.fillStyle = 'rgba(2,10,16,.78)'; ctx.fillRect(X, y, boxW, boxH);
    ctx.strokeStyle = 'rgba(79,227,255,.18)'; ctx.lineWidth = 2; ctx.strokeRect(X, y, boxW, boxH);
    ctx.fillStyle = col; ctx.fillRect(X, y, 5, boxH);
    ctx.fillStyle = '#7fa3b0'; ctx.font = `500 28px ${CN}`;
    ctx.fillText(s.label, X + 34, y + 52);
    ctx.font = `700 24px ${CN}`;
    const tw = ctx.measureText(s.tag).width + 26;
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(X + boxW - 30 - tw, y + 24, tw, 40);
    ctx.fillStyle = col; ctx.fillText(s.tag, X + boxW - 30 - tw + 13, y + 53);
    ctx.shadowColor = col; ctx.shadowBlur = 24;
    ctx.font = '800 88px Oxanium, sans-serif';
    const bt = bigText(s.fmt, s.big);
    ctx.fillText(bt, X + 34, y + 146);
    ctx.shadowBlur = 0;
    if (s.unit) {
      const bw = ctx.measureText(bt).width;
      ctx.fillStyle = '#dcf7ff'; ctx.font = `500 30px ${CN}`;
      ctx.fillText(s.unit, X + 34 + bw + 16, y + 144);
    }
    ctx.fillStyle = '#7fa3b0'; ctx.font = `500 24px ${CN}`;
    ctx.fillText(s.sub.join('  ｜  '), X + 34, y + boxH - 24);
    y += boxH + 22;
  }

  const chase = chaseLine(r);
  if (chase) {
    ctx.font = `500 30px ${CN}`; ctx.fillStyle = '#7fa3b0';
    const lines = wrapText(ctx, chase.text, boxW);
    lines.forEach((ln, i) => ctx.fillText(ln, X, y + 36 + i * 46));
    let lx = X + ctx.measureText(lines[lines.length - 1]).width + 14;
    let ly = y + 36 + (lines.length - 1) * 46;
    ctx.fillStyle = AMBER; ctx.font = '800 40px Oxanium, sans-serif';
    if (lx + ctx.measureText(chase.hl).width > X + boxW) { lx = X; ly += 50; }
    ctx.fillText(chase.hl, lx, ly);
  }

  ctx.fillStyle = '#dcf7ff'; ctx.font = `700 30px ${CN}`;
  ctx.fillText('地球Online全服排名', X, H - 92);
  ctx.fillStyle = '#4d6b76'; ctx.font = `500 20px ${MONO}`;
  ctx.fillText('DATA: WID · UN WPP · NBS · HURUN', X, H - 58);
  return c;
}
async function saveImage() {
  if (!state.result) return;
  const c = await drawCard(state.result);
  const url = c.toDataURL('image/png');
  // 微信等内置浏览器不支持下载，弹出图片让人长按保存
  if (/MicroMessenger|QQ\/|Weibo|Mobile/i.test(navigator.userAgent)) { showImage(url); return; }
  const a = document.createElement('a');
  a.href = url; a.download = '地球Online玩家档案.png';
  a.click();
}
function showImage(url) {
  let m = $('#img-modal');
  if (!m) {
    m = document.createElement('div');
    m.id = 'img-modal';
    m.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(2,6,10,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px';
    m.addEventListener('click', () => m.remove());
    document.body.append(m);
  }
  m.innerHTML = `<img src="${url}" alt="玩家档案卡" style="max-width:min(420px,100%);max-height:78vh;border:1px solid rgba(79,227,255,.3)"><p style="color:#7fa3b0;margin:0">长按图片保存，点空白处关闭</p>`;
}

// ---------- 富豪榜 ----------
function wealthShort(x) {
  if (x >= 1e12) return `${trim0((x / 1e12).toFixed(2))}<small>万亿</small>`;
  return `${Math.round(x / 1e8)}<small>亿</small>`;
}
const richLi = (r, i) => `<li><span class="no">${String(i + 1).padStart(2, '0')}</span><span class="who"><b>${esc(r.name)}</b><small>${esc(r.company ?? '')}</small></span><span class="w">${wealthShort(r.wealth)}</span></li>`;
function renderRich() {
  $('#rich-world').innerHTML = D.rich.world.map(richLi).join('');
  $('#rich-china').innerHTML = D.rich.china.map(richLi).join('');
  $('#rich-sub').innerHTML = '胡润 2026 年榜单，财富按人民币计。国服只算住在大陆的人，所以第一名和胡润百富榜原榜不一样。';
}
function renderProvRich(p) {
  $('#rich-prov-title').innerHTML = `<span>REGION</span>区服 · 住在${esc(p.short)}的前 5`;
  $('#rich-prov').innerHTML = p.richest.length ? p.richest.map(richLi).join('') : '<li><span class="no">--</span><span class="who"><b>没有人上榜</b><small>胡润 2026 年榜单里没有住在这里的人</small></span></li>';
}

// ---------- 区服方块 ----------
function renderChina() {
  const el = $('#china-tiles');
  el.innerHTML = D.provinces.map((p) => {
    const b = binOf(p.incomeMean, PROV_CUTS);
    const v = p.incomeMean ? `${trim0((p.incomeMean / 1e4).toFixed(1))}万` : '—';
    return `<button type="button" class="tile" data-code="${p.code}" style="grid-column:${p.col + 1};grid-row:${p.row + 1};background:${fillOf(b)};color:${inkOf(b)}" aria-label="${esc(p.name)}">${esc(p.short)}<small>${v}</small></button>`;
  }).join('');
  el.addEventListener('click', (e) => {
    const t = e.target.closest('.tile');
    if (t) selectProv(t.dataset.code);
  });
  legend($('#china-legend'), PROV_CUTS, (v) => `${v / 1e4}万`, '无可比数据', '人均可支配收入（元）');
}
function markMine() {
  const code = $('#prov').value;
  document.querySelectorAll('.tile').forEach((t) => t.classList.toggle('mine', t.dataset.code === code));
}
function selectProv(code) {
  const p = provByCode(code);
  if (!p) return;
  document.querySelectorAll('.tile').forEach((t) => t.classList.toggle('sel', t.dataset.code === code));
  renderProvRich(p);
  const rows = [];
  if (p.incomeMean) rows.push(['人均可支配收入', `${p.incomeMean} 元（2025 年，全国的 ${p.incomeRatio.toFixed(2)} 倍）`]);
  if (p.pop) rows.push(['常住人口', `${fmtCount(p.pop)}（2025 年末）`]);
  if (p.lifeExp2020) rows.push(['出生时预期寿命', `${p.lifeExp2020} 岁（2020 年）`]);
  const top = p.richest[0];
  rows.push(['区服首富', top ? `${esc(top.name)}，${fmtMoney(top.wealth)}${p.richest.length > 1 ? `（上榜前 5 见富豪榜）` : ''}` : '没有人上胡润榜']);
  let extra = '';
  const res = state.result;
  if (res?.income != null && p.incomeRatio) {
    const s = server(pctBelow(D.dist.income.CN, res.income / p.incomeRatio), p.adults);
    extra = `<p>如果你在这个区，收入排 <b>TOP ${fmtPct(s.top)}%</b>，约第 ${fmtCount(s.rank)}名<span class="est">估算</span></p>`;
  }
  const setBtn = p.incomeMean && $('#prov').value !== code ? '<p><button type="button" class="link" id="set-prov">设为我的区服</button></p>' : '';
  $('#china-detail').innerHTML = `<p class="hud-title mono"><span>${p.code}</span>${fmtLatLon(p.lat, p.lon)}</p><h3>${esc(p.name)}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}${setBtn}`;
  $('#set-prov')?.addEventListener('click', () => {
    $('#prov').value = code;
    if (state.result) compute(); else { save(readForm()); markMine(); selectProv(code); }
  });
}

// ---------- 世界服：收入分布带 ----------
// 横轴是人均国民收入的对数，每个国家一个点，撞在一起的上下错开
const SW = { w: 1000, h: 252, x0: 40, x1: 975, lo: 700, hi: 160000, cy: 112, r: 6, gap: 12.6, axisY: 214 };
const swX = (v) => SW.x0 + ((Math.log(Math.min(SW.hi, Math.max(SW.lo, v))) - Math.log(SW.lo)) / (Math.log(SW.hi) - Math.log(SW.lo))) * (SW.x1 - SW.x0);
const LABELED = new Set(['CHN', 'USA', 'IND', 'JPN', 'NGA', 'DEU', 'BRA']);
function renderWorld() {
  const cs = D.countries.filter((c) => c.gni).sort((a, b) => a.gni - b.gni);
  const placed = [];
  for (const c of cs) {
    const x = swX(c.gni);
    for (let k = 0; k < 40; k++) {
      const step = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
      const y = SW.cy + step * SW.gap;
      if (placed.every((p) => Math.hypot(p.x - x, p.y - y) >= SW.gap)) { placed.push({ x, y, c }); break; }
    }
  }
  const ticks = [1000, 2000, 5000, 10000, 20000, 50000, 100000];
  const tickLabel = (v) => (v >= 1e4 ? `${v / 1e4}万` : `${v / 1e3}千`);
  const t = (v) => (Math.log(v) - Math.log(SW.lo)) / (Math.log(SW.hi) - Math.log(SW.lo));
  const svg = $('#world-svg');
  svg.setAttribute('viewBox', `0 0 ${SW.w} ${SW.h}`);
  svg.innerHTML = `
    <g class="axis">
      <line x1="${SW.x0}" x2="${SW.x1}" y1="${SW.axisY}" y2="${SW.axisY}"/>
      ${ticks.map((v) => `<line class="grid" x1="${swX(v)}" x2="${swX(v)}" y1="14" y2="${SW.axisY}"/><text x="${swX(v)}" y="${SW.axisY + 18}">${tickLabel(v)}</text>`).join('')}
      <text class="cap" x="${SW.x0}" y="${SW.axisY + 34}">← 更穷</text>
      <text class="cap end" x="${SW.x1}" y="${SW.axisY + 34}">更富 →　人均国民收入（国际元，按购买力平价）</text>
    </g>
    <g class="dots">${placed.map(({ x, y, c }) => `<circle tabindex="0" data-iso="${c.iso3}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${SW.r}"
      class="${c.iso3 === 'CHN' ? 'cn' : ''}" style="fill-opacity:${(0.3 + 0.7 * t(c.gni)).toFixed(2)}"><title>${esc(c.name)}：${Math.round(c.gni)} 国际元</title></circle>`).join('')}</g>
    <g class="labels">${placed.filter((p) => LABELED.has(p.c.iso3)).map(({ x, y, c }) => {
      const up = y <= SW.cy;
      return `<text class="${c.iso3 === 'CHN' ? 'cn' : ''}" x="${x.toFixed(1)}" y="${(up ? y - 11 : y + 20).toFixed(1)}">${esc(c.name.replace(/共和国|联邦$/g, ''))}</text>`;
    }).join('')}</g>
    <g id="you-mark"></g>`;
  const pick = (e) => {
    const r = e.target.closest('circle');
    if (r) showCountry(r.dataset.iso);
  };
  svg.addEventListener('click', pick);
  svg.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
  const sel = $('#country-pick');
  sel.innerHTML = `<option value="">— 选择 —</option>${[...D.countries].sort((a, b) => a.name.localeCompare(b.name, 'zh')).map((c) => `<option value="${c.iso3}">${esc(c.name)}</option>`).join('')}`;
  sel.addEventListener('change', () => sel.value && showCountry(sel.value));
  updateWorldYou();
}
// 你的到手收入折成国际元，在分布带上画一条竖线
function updateWorldYou() {
  const g = $('#you-mark');
  const inc = state.result?.income;
  const withData = D.countries.filter((c) => c.gni);
  if (!(inc > 0)) {
    g.innerHTML = '';
    $('#world-verdict').innerHTML = '查询排名之后，这里会标出你的收入落在哪儿。';
    return;
  }
  const usd = inc / D.dist.cnyPerUsd.PPP;
  const x = swX(usd);
  const below = withData.filter((c) => c.gni < usd).length;
  const anchor = x > SW.w * 0.8 ? 'end' : 'start';
  const tx = anchor === 'end' ? x - 8 : x + 8;
  g.innerHTML = `<line class="you" x1="${x}" x2="${x}" y1="10" y2="${SW.axisY}"/>
    <text class="you" x="${tx}" y="22" text-anchor="${anchor}">你 · ${Math.round(usd)} 国际元</text>`;
  $('#world-verdict').innerHTML = `你的到手收入按购买力平价约 <b>${Math.round(usd)}</b> 国际元，高于 <b>${below}</b> 个国家和地区的人均国民收入（共 ${withData.length} 个）。<span>人均国民收入是一国总收入除以全部人口，含孩子和老人，和个人到手收入不是一回事，只能粗看。</span>`;
}
function showCountry(iso) {
  const c = D.countries.find((x) => x.iso3 === iso);
  if (!c) return;
  state.selCountry = iso;
  $('#country-pick').value = iso;
  document.querySelectorAll('#world-svg circle').forEach((r) => r.classList.toggle('sel', r.dataset.iso === iso));
  const rows = [['所属地区', esc(D.regionNames[c.region] ?? '')]];
  rows.push(['人均国民收入', c.gni ? `${Math.round(c.gni)} 国际元（${c.gniYear} 年，按购买力平价）` : '没有数据']);
  if (c.pop) rows.push(['人口', fmtCount(c.pop)]);
  let extra = '';
  const inc = state.result?.income;
  if (inc > 0 && c.gni) {
    const usd = inc / D.dist.cnyPerUsd.PPP;
    extra = `<p>按购买力平价折算，你的税后收入约 ${Math.round(usd)} 国际元，是这里人均国民收入的 <b>${fmtTimes(usd / c.gni, '倍')}</b>。人均国民收入是全国总收入除以全部人口（含孩子），只能粗看。</p>`;
  }
  $('#world-detail').innerHTML = `<p class="hud-title mono"><span>${c.iso3}</span>${fmtLatLon(c.lat, c.lon)}</p><h3>${esc(c.name)}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}`;
}

// ---------- 遥测和时钟 ----------
function startTelemetry() {
  const p0 = D.population.worldMid2026;
  const perMs = (D.population.worldMid2027 - p0) / (365.25 * 864e5);
  const t0 = Date.UTC(2026, 6, 1);
  $('#growth').textContent = `+${(perMs * 1000).toFixed(1)} 人/秒`;
  $('#adults-wo').textContent = fmtCount(D.dist.adults.WO);
  $('#adults-cn').textContent = fmtCount(D.dist.adults.CN);
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => {
    $('#online').textContent = Math.round(p0 + (Date.now() - t0) * perMs).toLocaleString('en-US');
    const d = new Date();
    const tz = -d.getTimezoneOffset() / 60;
    $('#clock').textContent = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} UTC${tz >= 0 ? '+' : ''}${tz}`;
  };
  tick();
  setInterval(tick, 1000);
}

// ---------- 启动 ----------
async function init() {
  const [data, globe] = await Promise.all([fetch('data.json').then((r) => r.json()), fetch('globe.json').then((r) => r.json())]);
  D = data;
  loadGlobe(globe);
  $('#prov').insertAdjacentHTML('beforeend', D.provinces.filter((p) => p.incomeMean)
    .map((p) => `<option value="${p.code}">${esc(p.short)}</option>`).join(''));
  $('#birth').max = String(D.life.year - 18);
  startTelemetry();
  setupGlobe();
  renderRich();
  renderChina();
  renderWorld();
  for (const id of ['income', 'wealth']) $(`#${id}`).addEventListener('input', () => showParsed(id));
  // 提交后先让人看到地球转过去锁定，档案在下面，靠表单下的链接过去
  $('#form').addEventListener('submit', (e) => {
    compute(e);
    if (!state.result) return;
    $('#to-results').hidden = false;
    const g = $('.globe-wrap').getBoundingClientRect();
    if (g.top < 0 || g.bottom > innerHeight) $('.globe-wrap').scrollIntoView({ block: 'center' });
  });
  $('#prov').addEventListener('change', markMine);
  $('#save-img').addEventListener('click', saveImage);
  const f = restore();
  showParsed('income');
  showParsed('wealth');
  selectProv((provByCode(f?.prov) ?? provByCode('440000')).code);
  markMine();
  if (f && (f.birth || f.income || f.wealth)) compute();
  window.__ready = true;
}
init();
