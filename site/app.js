const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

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

// ---------- 稀有度 ----------
const RARITY = ['普通', '精良', '稀有', '史诗', '传说'];
const rarityOf = (top) => (top <= 1 ? 4 : top <= 10 ? 3 : top <= 30 ? 2 : top <= 60 ? 1 : 0);
const rc = (r) => `var(--r${r})`;
const RC_HEX = ['#a3abbf', '#4ade80', '#4ca2ff', '#c084fc', '#ffb547'];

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

// ---------- 颜色分档（区服、世界服） ----------
const binOf = (v, cuts) => (v == null ? -1 : cuts.filter((c) => v >= c).length);
const fillOf = (b) => (b < 0 ? 'var(--nodata)' : `var(--s${b})`);
const inkOf = (b) => (b < 0 ? 'var(--mute)' : b >= 4 ? '#0b1026' : 'var(--ink)');
const PROV_CUTS = [30000, 40000, 50000, 60000, 75000];
const GNI_CUTS = [2500, 6000, 15000, 30000, 60000];

function legend(el, cuts, fmt, nodata, prefix = '') {
  const items = prefix ? [`<span>${prefix}</span>`] : [];
  for (let b = 0; b <= cuts.length; b++) {
    const lo = b === 0 ? null : cuts[b - 1];
    const hi = b === cuts.length ? null : cuts[b];
    const label = lo == null ? `低于 ${fmt(hi)}` : hi == null ? `${fmt(lo)} 以上` : `${fmt(lo)}–${fmt(hi)}`;
    items.push(`<span><i style="background:${fillOf(b)}"></i>${label}</span>`);
  }
  items.push(`<span><i style="background:var(--nodata);border:1px solid var(--line)"></i>${nodata}</span>`);
  el.innerHTML = items.join('');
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
  $(`#${id}-parsed`).textContent = v == null ? '' : Number.isNaN(v) ? '写数字就行，如 12万' : `= ${fmtMoney(v)}`;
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
  state.result = r;

  renderCard(r);
  renderBreakdown(r);
  $('#results').hidden = false;
  if (prov) selectProv(prov.code);
  markMine();
  if (state.selCountry) showCountry(state.selCountry);
  if (e) $('#results').scrollIntoView({ block: 'start' });
  countUp();
}

// ---------- 玩家档案卡 ----------
function statLines(r) {
  const out = [];
  const provName = r.prov?.short;
  const sub = (x) => [`国服第 ${fmtCount(x.china.rank)}名`, `全服 TOP ${fmtPct(x.world.top)}%`, x.prov ? `${provName}区 TOP ${fmtPct(x.prov.top)}%` : null].filter(Boolean);
  if (r.inc) {
    const rr = rarityOf(r.inc.china.top);
    out.push({ label: '收入 · 国服', r: rr, tag: RARITY[rr], big: r.inc.china.top, bigFmt: (v) => `TOP ${fmtPct(v)}%`, sub: sub(r.inc) });
  }
  if (r.wea) {
    const rr = rarityOf(r.wea.china.top);
    out.push({ label: '净资产 · 国服', r: rr, tag: RARITY[rr], big: r.wea.china.top, bigFmt: (v) => `TOP ${fmtPct(v)}%`, sub: sub(r.wea) });
  }
  if (r.life) {
    out.push({
      label: '生存 · 同年入服的玩家', r: 1, tag: '在线', big: r.life.cn * 100, bigFmt: (v) => `${fmtPct(v)}%`, unit: '仍在线',
      sub: [`剩余游戏时长约 ${r.life.exCn} 年`, `全服同期 ${fmtPct(r.life.wo * 100)}% 在线`],
    });
  }
  return out;
}
function chaseLine(r) {
  const topC = D.rich.china[0];
  const topW = D.rich.world[0];
  if (r.income > 0) return { text: `追上国服首富${topC.name}，不吃不喝要`, hl: fmtTimes(topC.wealth / r.income, '年') };
  if (r.wealth > 0) return { text: `全服首富${topW.name}的身家是你的`, hl: fmtTimes(topW.wealth / r.wealth, '倍') };
  return null;
}
function renderCard(r) {
  const meta = [];
  if (r.age != null) meta.push(`<span>Lv.<b class="num">${r.age}</b></span>`);
  meta.push(`<span>区服 ${r.prov ? esc(r.prov.short) : '未填'}</span>`);
  if (r.birth) meta.push(`<span>${r.birth} 年入服</span>`);
  const stats = statLines(r).map((s) => `<div class="st" style="--rc:${rc(s.r)}">
      <div class="st-head"><span>${s.label}</span><span class="tag">${s.tag}</span></div>
      <div class="st-main"><span class="big" data-to="${s.big}" data-fmt="${s.unit ? 'pct' : 'top'}">${s.bigFmt(s.big)}</span>${s.unit ? `<span class="unit">${s.unit}</span>` : ''}</div>
      <div class="st-sub">${s.sub.join(' ｜ ')}</div>
    </div>`).join('');
  const chase = chaseLine(r);
  $('#pcard').innerHTML = `
    <div class="pc-top"><span>地球ONLINE · 玩家档案</span><b>2026 赛季</b></div>
    <div class="pc-title">${r.title}</div>
    <div class="pc-meta">${meta.join('')}</div>
    <div class="pc-stats">${stats}</div>
    ${chase ? `<div class="pc-foot">${esc(chase.text)} <b>${chase.hl}</b></div>` : ''}
    <div class="pc-brand"><span>地球Online全服排名</span><span>数据：WID · 联合国 · 统计局 · 胡润</span></div>`;
}
function countUp() {
  if (REDUCED) return;
  const els = [...document.querySelectorAll('#pcard .big[data-to]')];
  const t0 = performance.now();
  let done = false;
  // 后台标签页会暂停逐帧动画，到点直接写最终值，免得数字停在半路
  setTimeout(() => step(), 800);
  const step = () => {
    if (done) return;
    const k = Math.min(1, (performance.now() - t0) / 700);
    if (k === 1) done = true;
    const e = 1 - Math.pow(1 - k, 3);
    for (const el of els) {
      const to = Number(el.dataset.to);
      // 「TOP x%」从 100% 往下数到 x，在线比例从 0 往上数
      const v = el.dataset.fmt === 'top' ? 100 - (100 - to) * e : to * e;
      el.textContent = el.dataset.fmt === 'top' ? `TOP ${fmtPct(v)}%` : `${fmtPct(v)}%`;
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
    <span class="note">第 ${fmtCount(s.rank)}名，超过约 ${fmtCount(s.beat)}人</span>
  </div>`;
}
function renderBreakdown(r) {
  const parts = [];
  const provName = r.prov?.short;
  if (r.inc) {
    parts.push(`<section class="bk"><h3>收入排名 <small>税后年收入 ${fmtMoney(r.income)}</small></h3>
      ${lvRow('全服', r.inc.world)}${lvRow('国服', r.inc.china)}${r.inc.prov ? lvRow(`${provName}区`, r.inc.prov, true) : ''}
      ${r.prov ? '' : '<p>选了区服（省份）才有本省排名。</p>'}</section>`);
  }
  if (r.wea) {
    parts.push(`<section class="bk"><h3>净资产排名 <small>净资产 ${fmtMoney(r.wealth)}</small></h3>
      ${lvRow('全服', r.wea.world)}${lvRow('国服', r.wea.china)}
      <p>区服：没有分省的财富分布数据，暂不排名。</p></section>`);
  }
  if (r.life) {
    const sexName = { male: '男性', female: '女性', both: '人' }[r.f.sex];
    const row = (label, s) => `<div class="lv" style="--rc:var(--r1)"><span>${label}</span>
      <div class="meter"><i style="width:${s * 100}%"></i></div><span class="rk" style="color:var(--r1)">${fmtPct(s * 100)}%</span>
      <span class="note">同批玩家已有 ${fmtPct(100 - s * 100)}% 下线</span></div>`;
    parts.push(`<section class="bk"><h3>同年入服的玩家 <small>${r.birth} 年出生的${sexName}</small></h3>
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
async function drawCard(r) {
  const W = 1080;
  const H = 1440;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const CN = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  try { await document.fonts.load('800 90px Oxanium'); } catch (e) { /* 用后备字体 */ }

  const bg = ctx.createLinearGradient(0, 0, W * 0.6, H);
  bg.addColorStop(0, '#1a2557'); bg.addColorStop(0.55, '#121a3b'); bg.addColorStop(1, '#0b1026');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // 地平线
  // 地球弧线压在右下角，顶点在 y≈1220，不碰上面的文字
  const PX = W * 0.9;
  const PY = H + 760;
  const PR = 980;
  ctx.save();
  ctx.beginPath(); ctx.arc(PX, PY, PR, 0, Math.PI * 2);
  ctx.shadowColor = 'rgba(76,125,255,.55)'; ctx.shadowBlur = 80;
  const pg = ctx.createRadialGradient(PX, PY - PR, 0, PX, PY - PR, 700);
  pg.addColorStop(0, '#2a4fb5'); pg.addColorStop(0.4, '#142a6a'); pg.addColorStop(1, '#0b1026');
  ctx.fillStyle = pg; ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,170,255,.65)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(PX, PY, PR, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();

  const X = 72;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#9aa3d0'; ctx.font = `600 30px ${CN}`;
  ctx.fillText('地球ONLINE · 玩家档案', X, 112);
  ctx.textAlign = 'right'; ctx.fillStyle = '#4c7dff'; ctx.font = '700 30px Oxanium, sans-serif';
  ctx.fillText('2026 赛季', W - X, 112);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#e9ecff'; ctx.font = `800 96px ${CN}`;
  ctx.fillText(r.title, X, 238);
  const meta = [r.age != null ? `Lv.${r.age}` : null, `区服 ${r.prov ? r.prov.short : '未填'}`, r.birth ? `${r.birth} 年入服` : null].filter(Boolean).join('    ');
  ctx.fillStyle = '#9aa3d0'; ctx.font = `500 34px ${CN}`;
  ctx.fillText(meta, X, 304);

  let y = 360;
  const stats = statLines(r);
  const boxH = stats.length === 3 ? 236 : 270;
  for (const s of stats) {
    const col = RC_HEX[s.r];
    ctx.fillStyle = 'rgba(9,13,32,.6)';
    ctx.beginPath(); ctx.roundRect(X, y, W - 2 * X, boxH, 24); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(X, y, 8, boxH, [24, 0, 0, 24]); ctx.fill();
    ctx.fillStyle = '#9aa3d0'; ctx.font = `500 30px ${CN}`;
    ctx.fillText(s.label, X + 40, y + 62);
    // 稀有度标签
    ctx.font = `700 28px ${CN}`;
    const tw = ctx.measureText(s.tag).width + 32;
    ctx.fillStyle = col + '30'; ctx.strokeStyle = col + '90'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(W - X - 36 - tw, y + 28, tw, 46, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col; ctx.fillText(s.tag, W - X - 36 - tw + 16, y + 62);
    ctx.font = '800 96px Oxanium, sans-serif';
    const bigText = s.bigFmt(s.big);
    ctx.fillText(bigText, X + 40, y + 162);
    if (s.unit) {
      const bw = ctx.measureText(bigText).width;
      ctx.fillStyle = '#e9ecff'; ctx.font = `500 34px ${CN}`;
      ctx.fillText(s.unit, X + 40 + bw + 18, y + 160);
    }
    ctx.fillStyle = '#9aa3d0'; ctx.font = `500 28px ${CN}`;
    ctx.fillText(s.sub.join('  ｜  '), X + 40, y + boxH - 34);
    y += boxH + 26;
  }

  const chase = chaseLine(r);
  if (chase) {
    ctx.font = `500 32px ${CN}`; ctx.fillStyle = '#9aa3d0';
    const lines = wrapText(ctx, chase.text, W - 2 * X);
    lines.forEach((ln, i) => ctx.fillText(ln, X, y + 40 + i * 50));
    let lx = X + ctx.measureText(lines[lines.length - 1]).width + 14;
    let ly = y + 40 + (lines.length - 1) * 50;
    ctx.fillStyle = '#ffc857'; ctx.font = `800 40px ${CN}`;
    if (lx + ctx.measureText(chase.hl).width > W - X) { lx = X; ly += 52; }
    ctx.fillText(chase.hl, lx, ly);
  }

  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.setLineDash([10, 10]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(X, H - 120); ctx.lineTo(W - X, H - 120); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#e9ecff'; ctx.font = `700 32px ${CN}`;
  ctx.fillText('地球Online全服排名', X, H - 64);
  ctx.textAlign = 'right'; ctx.fillStyle = '#6b74a3'; ctx.font = `500 24px ${CN}`;
  ctx.fillText('数据：WID · 联合国 · 国家统计局 · 胡润', W - X, H - 64);
  return c;
}
async function saveImage() {
  if (!state.result) return;
  const c = await drawCard(state.result);
  const url = c.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url; a.download = '地球Online玩家档案.png';
  // 微信等内置浏览器不支持下载，同时弹出图片让人长按保存
  const ua = navigator.userAgent;
  if (/MicroMessenger|QQ\/|Weibo|Mobile/i.test(ua)) showImage(url); else a.click();
}
function showImage(url) {
  let m = $('#img-modal');
  if (!m) {
    m = document.createElement('div');
    m.id = 'img-modal';
    m.style.cssText = 'position:fixed;inset:0;z-index:50;background:rgba(5,8,20,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px';
    m.addEventListener('click', () => m.remove());
    document.body.append(m);
  }
  m.innerHTML = `<img src="${url}" alt="玩家档案卡" style="max-width:min(420px,100%);max-height:78vh;border-radius:14px"><p style="color:#9aa3d0;margin:0">长按图片保存，点空白处关闭</p>`;
}

// ---------- 富豪榜 ----------
function wealthShort(x) {
  if (x >= 1e12) return `${trim0((x / 1e12).toFixed(2))}<small>万亿</small>`;
  return `${Math.round(x / 1e8)}<small>亿</small>`;
}
const richLi = (r, i) => `<li><span class="no">${i + 1}</span><span class="who"><b>${esc(r.name)}</b><small>${esc(r.company ?? '')}</small></span><span class="w">${wealthShort(r.wealth)}</span></li>`;
function renderRich() {
  $('#rich-world').innerHTML = D.rich.world.map(richLi).join('');
  $('#rich-china').innerHTML = D.rich.china.map(richLi).join('');
  $('#rich-sub').innerHTML = '胡润 2026 年榜单，财富按人民币计。国服只算住在大陆的人，所以第一名和胡润百富榜原榜不一样。';
}
function renderProvRich(p) {
  $('#rich-prov-title').innerHTML = `区服 <small>${esc(p.short)}榜首</small>`;
  $('#rich-prov').innerHTML = p.richest.length ? p.richest.map(richLi).join('') : '<li><span class="no">-</span><span class="who"><b>没有人上榜</b><small>胡润 2026 年榜单里没有住在这里的人</small></span></li>';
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
  legend($('#china-legend'), PROV_CUTS, (v) => `${v / 1e4}万`, '没有可比数据', '人均可支配收入（元）');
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
  rows.push(['区服榜首', p.richest.length ? p.richest.map((r) => `${esc(r.name)}，${fmtMoney(r.wealth)}`).join('；') : '没有人上胡润榜']);
  let extra = '';
  const res = state.result;
  if (res?.income != null && p.incomeRatio) {
    const s = server(pctBelow(D.dist.income.CN, res.income / p.incomeRatio), p.adults);
    extra = `<p>如果你在这个区，收入排 <b>TOP ${fmtPct(s.top)}%</b>，约第 ${fmtCount(s.rank)}名<span class="est">估算</span></p>`;
  }
  const setBtn = p.incomeMean && $('#prov').value !== code ? '<p><button type="button" class="link" id="set-prov">设为我的区服</button></p>' : '';
  $('#china-detail').innerHTML = `<h3>${esc(p.name)}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}${setBtn}`;
  $('#set-prov')?.addEventListener('click', () => {
    $('#prov').value = code;
    if (state.result) compute(); else { save(readForm()); markMine(); selectProv(code); }
  });
}

// ---------- 世界服 ----------
const CELL = 12;
const GAP = 1.5;
function renderWorld() {
  const cs = D.countries;
  const W = Math.max(...cs.map((c) => c.col)) + 1;
  const H = Math.max(...cs.map((c) => c.row)) + 1;
  const svg = $('#world-svg');
  svg.setAttribute('viewBox', `0 0 ${W * CELL} ${H * CELL}`);
  svg.innerHTML = cs.map((c) => {
    const b = binOf(c.gni, GNI_CUTS);
    const tip = `${c.name}${c.gni ? `：人均国民收入 ${Math.round(c.gni)} 国际元` : '：没有数据'}`;
    return `<rect tabindex="0" data-iso="${c.iso3}" x="${c.col * CELL}" y="${c.row * CELL}" width="${CELL - GAP}" height="${CELL - GAP}" rx="2.5" fill="${fillOf(b)}"><title>${esc(tip)}</title></rect>`;
  }).join('');
  const pick = (e) => {
    const r = e.target.closest('rect');
    if (r) showCountry(r.dataset.iso);
  };
  svg.addEventListener('click', pick);
  svg.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
  legend($('#world-legend'), GNI_CUTS, (v) => (v >= 1e4 ? `${v / 1e4}万` : `${v}`), '没有数据', '人均国民收入（国际元）');
}
function showCountry(iso) {
  const c = D.countries.find((x) => x.iso3 === iso);
  if (!c) return;
  state.selCountry = iso;
  document.querySelectorAll('#world-svg rect').forEach((r) => r.classList.toggle('sel', r.dataset.iso === iso));
  const rows = [['所属地区', esc(D.regionNames[c.region] ?? '')]];
  rows.push(['人均国民收入', c.gni ? `${Math.round(c.gni)} 国际元（${c.gniYear} 年，按购买力平价）` : '没有数据']);
  if (c.pop) rows.push(['人口', fmtCount(c.pop)]);
  let extra = '';
  const inc = state.result?.income;
  if (inc > 0 && c.gni) {
    const usd = inc / D.dist.cnyPerUsd.PPP;
    extra = `<p>按购买力平价折算，你的税后收入约 ${Math.round(usd)} 国际元，是这里人均国民收入的 <b>${fmtTimes(usd / c.gni, '倍')}</b>。人均国民收入是全国总收入除以全部人口（含孩子），只能粗看。</p>`;
  }
  $('#world-detail').innerHTML = `<h3>${esc(c.name)}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}`;
}

// ---------- 全服在线 ----------
function startOnline() {
  const p0 = D.population.worldMid2026;
  const perMs = (D.population.worldMid2027 - p0) / (365.25 * 864e5);
  const t0 = Date.UTC(2026, 6, 1);
  const tick = () => { $('#online').textContent = Math.round(p0 + (Date.now() - t0) * perMs).toLocaleString('en-US'); };
  tick();
  setInterval(tick, 1000);
}

// ---------- 启动 ----------
async function init() {
  D = await (await fetch('data.json')).json();
  $('#prov').insertAdjacentHTML('beforeend', D.provinces.filter((p) => p.incomeMean)
    .map((p) => `<option value="${p.code}">${esc(p.short)}</option>`).join(''));
  $('#birth').max = String(D.life.year - 18);
  startOnline();
  renderRich();
  renderChina();
  renderWorld();
  for (const id of ['income', 'wealth']) $(`#${id}`).addEventListener('input', () => showParsed(id));
  $('#form').addEventListener('submit', compute);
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
