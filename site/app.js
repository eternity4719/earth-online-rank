const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

let D;
const state = { selProv: null, selCountry: null, result: null };

// ---------- 格式 ----------
const trim0 = (s) => s.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
function fmtMoney(x) {
  const a = Math.abs(x);
  if (a >= 1e12) return `${trim0((x / 1e12).toFixed(2))} 万亿元`;
  if (a >= 1e8) return `${trim0((x / 1e8).toFixed(a >= 1e10 ? 0 : 1))} 亿元`;
  if (a >= 1e4) return `${trim0((x / 1e4).toFixed(1))} 万元`;
  return `${Math.round(x)} 元`;
}
function fmtPeople(n) {
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`;
  if (n >= 1e4) return `${Math.round(n / 1e4)} 万`;
  return `${Math.round(n)}`;
}
function fmtPct(p) {
  if (p >= 99.9) return p.toFixed(3);
  if (p >= 99) return p.toFixed(2);
  return p.toFixed(1);
}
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

function rank(kind, x, basis, prov) {
  const d = D.dist[kind];
  const world = pctBelow(d[`WO-${basis}`], x / D.dist.cnyPerUsd[basis]);
  const china = pctBelow(d.CN, x);
  const out = {
    world: { pct: world, n: (world / 100) * D.dist.adults.WO },
    china: { pct: china, n: (china / 100) * D.dist.adults.CN },
  };
  if (kind === 'income' && prov?.incomeRatio) {
    const p = pctBelow(d.CN, x / prov.incomeRatio);
    out.prov = { pct: p, n: (p / 100) * prov.adults };
  }
  return out;
}

// ---------- 颜色分档 ----------
const binOf = (v, cuts) => (v == null ? -1 : cuts.filter((c) => v >= c).length);
const fillOf = (b) => (b < 0 ? 'var(--nodata)' : `var(--seq-${b})`);
const inkOf = (b) => (b < 0 ? 'var(--text-2)' : b <= 2 ? 'var(--seq-ink-light)' : 'var(--seq-ink-dark)');
const PROV_CUTS = [30000, 40000, 50000, 60000, 75000];
const GNI_CUTS = [2500, 6000, 15000, 30000, 60000];

function legend(el, cuts, fmt, nodata) {
  const items = [];
  for (let b = 0; b <= cuts.length; b++) {
    const lo = b === 0 ? null : cuts[b - 1];
    const hi = b === cuts.length ? null : cuts[b];
    const label = lo == null ? `低于 ${fmt(hi)}` : hi == null ? `${fmt(lo)} 以上` : `${fmt(lo)}–${fmt(hi)}`;
    items.push(`<span><i style="background:${fillOf(b)}"></i>${label}</span>`);
  }
  items.push(`<span><i style="background:var(--nodata)"></i>${nodata}</span>`);
  el.innerHTML = items.join('');
}

// ---------- 表单 ----------
const provByCode = (c) => D.provinces.find((p) => p.code === c);

function readForm() {
  return {
    birth: $('#birth').value.trim(),
    sex: $('#sex').value,
    prov: $('#prov').value,
    income: $('#income').value,
    wealth: $('#wealth').value,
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
  $(`#${id}-parsed`).textContent = v == null ? '' : Number.isNaN(v) ? '没认出来，写数字就行，比如 12万 或 120000' : `= ${fmtMoney(v)}`;
}

function rowHtml(label, r, est) {
  const w = Math.max(0, Math.min(100, r.pct));
  return `<div class="row">
    <div class="row-head"><span>${label}${est ? '<span class="est">估算</span>' : ''}</span><b>${fmtPct(r.pct)}%</b></div>
    <div class="bar"><i style="width:${w}%"></i></div>
    <div class="row-foot">超过约 ${fmtPeople(r.n)}人，排在前 ${fmtPct(Math.max(0, 100 - r.pct))}%</div>
  </div>`;
}

function compute(e) {
  e?.preventDefault();
  const f = readForm();
  save(f);
  const birth = Number(f.birth);
  const income = parseMoney(f.income);
  const wealth = parseMoney(f.wealth);
  const prov = provByCode(f.prov);
  const msg = $('#form-msg');
  const year = D.life.year;
  const birthOk = f.birth !== '' && Number.isInteger(birth) && birth >= 1926 && birth <= year - 18;
  if (f.birth !== '' && !birthOk) { msg.textContent = `出生年份要在 1926 到 ${year - 18} 之间（只比成年人）。`; return; }
  if (Number.isNaN(income) || Number.isNaN(wealth)) { msg.textContent = '收入或净资产没认出来，写数字就行，比如 12万。'; return; }
  if (!birthOk && income == null && wealth == null) { msg.textContent = '至少填一项。'; return; }
  msg.textContent = '';

  const res = { f, prov, income, wealth, birth: birthOk ? birth : null };
  state.result = res;
  const provName = prov ? prov.short : null;

  // 收入
  const ri = $('#r-income');
  if (income != null) {
    const r = rank('income', income, f.basis, prov);
    res.incomeRank = r;
    ri.innerHTML = `<h3>收入 <small>税后，成年人</small></h3>
      ${rowHtml('全世界', r.world)}${rowHtml('全国', r.china)}
      ${r.prov ? rowHtml(provName, r.prov, true) : '<p>选了常住省份才有本省排名。</p>'}`;
  } else ri.innerHTML = '<h3>收入</h3><p>没填税后年收入。</p>';

  // 财富
  const rw = $('#r-wealth');
  if (wealth != null) {
    const r = rank('wealth', wealth, f.basis, prov);
    res.wealthRank = r;
    rw.innerHTML = `<h3>净资产 <small>成年人</small></h3>
      ${rowHtml('全世界', r.world)}${rowHtml('全国', r.china)}
      <p>本省：没有分省的财富分布数据，暂不排。</p>`;
  } else rw.innerHTML = '<h3>净资产</h3><p>没填净资产。</p>';

  // 存活
  const rl = $('#r-life');
  if (birthOk) {
    const age = year - birth;
    const sexName = { male: '男性', female: '女性', both: '人' }[f.sex];
    const sc = D.life.surv[`CHN.${f.sex}`][birth];
    const sw = D.life.surv[`WORLD.${f.sex}`][birth];
    const ec = D.life.ex[`CHN.${f.sex}`][Math.min(age, 100)];
    const ew = D.life.ex[`WORLD.${f.sex}`][Math.min(age, 100)];
    const bar = (label, s) => `<div class="row">
      <div class="row-head"><span>${label}</span><b>${fmtPct(s * 100)}%</b></div>
      <div class="bar"><i style="width:${s * 100}%"></i></div>
      <div class="row-foot">同批玩家已有 ${fmtPct(100 - s * 100)}% 下线</div></div>`;
    rl.innerHTML = `<h3>还在线 <small>${birth} 年出生的${sexName}</small></h3>
      ${bar('全国', sc)}${bar('全世界', sw)}
      <p class="big">按 ${year} 年的死亡水平，${age} 岁的中国${sexName}平均还能活 ${ec} 年，全世界是 ${ew} 年。</p>
      ${birth < 1950 ? '<p>1950 年以前没有逐年生命表，那几年按 1950 年的死亡率算，存活比例会偏高。</p>' : ''}`;
  } else rl.innerHTML = '<h3>还在线</h3><p>没填出生年份。</p>';

  // 和首富比
  const fun = [];
  const topW = D.rich.world[0];
  const topC = D.rich.china[0];
  if (income > 0) fun.push(`按现在的税后收入不吃不喝，要攒 ${fmtTimes(topC.wealth / income, '年')}才追得上全国首富${esc(topC.name)}（${fmtMoney(topC.wealth)}）。`);
  if (wealth > 0) fun.push(`世界首富${esc(topW.name)}的身家是你的 ${fmtTimes(topW.wealth / wealth, '倍')}。`);
  if (wealth != null && wealth <= 0) fun.push('净资产是零或负数的话，在全世界的财富榜上其实并不孤单，见上面的排名。');
  $('#r-fun').textContent = fun.join('');

  $('#results').hidden = false;
  if (prov) selectProv(prov.code);
  markMine();
  if (state.selCountry) showCountry(state.selCountry);
  if (e) $('#results').scrollIntoView({ block: 'start' });
}

// ---------- 首富 ----------
const richLi = (r) => `<li>${esc(r.name)} <span class="w">${fmtMoney(r.wealth)}</span> <span class="c">${esc(r.company ?? '')}</span></li>`;
function renderRich() {
  $('#rich-world').innerHTML = D.rich.world.map(richLi).join('');
  $('#rich-china').innerHTML = D.rich.china.map(richLi).join('');
  $('#rich-sub').innerHTML = `都按<a href="https://www.hurun.net/" target="_blank" rel="noopener">胡润</a> 2026 年的榜单，财富按人民币计。全国榜只算居住在大陆的人，所以和胡润百富榜原榜的第一名不一样，口径见页底。`;
}
function renderProvRich(p) {
  $('#rich-prov-title').textContent = `${p.short}首富`;
  $('#rich-prov').innerHTML = p.richest.length ? p.richest.map(richLi).join('') : '<li>这个地区没有人上胡润 2026 年的榜。</li>';
}

// ---------- 分省方块 ----------
function renderChina() {
  const el = $('#china-tiles');
  el.innerHTML = D.provinces.map((p) => {
    const b = binOf(p.incomeMean, PROV_CUTS);
    const v = p.incomeMean ? `${trim0((p.incomeMean / 1e4).toFixed(1))}万` : '无数据';
    return `<button type="button" class="tile" data-code="${p.code}" style="grid-column:${p.col + 1};grid-row:${p.row + 1};background:${fillOf(b)};color:${inkOf(b)}" aria-label="${esc(p.name)}">${esc(p.short)}<small>${v}</small></button>`;
  }).join('');
  el.addEventListener('click', (e) => {
    const t = e.target.closest('.tile');
    if (t) selectProv(t.dataset.code);
  });
  legend($('#china-legend'), PROV_CUTS, (v) => `${v / 1e4}万`, '没有统计局分省数据');
}
function markMine() {
  const code = $('#prov').value;
  document.querySelectorAll('.tile').forEach((t) => t.classList.toggle('mine', t.dataset.code === code));
}
function selectProv(code) {
  const p = provByCode(code);
  if (!p) return;
  state.selProv = code;
  document.querySelectorAll('.tile').forEach((t) => t.classList.toggle('sel', t.dataset.code === code));
  renderProvRich(p);
  const rows = [];
  if (p.incomeMean) rows.push(['人均可支配收入', `${p.incomeMean} 元（2025 年，全国的 ${p.incomeRatio.toFixed(2)} 倍）`]);
  if (p.pop) rows.push(['常住人口', `${fmtPeople(p.pop)}（2025 年末）`]);
  if (p.lifeExp2020) rows.push(['出生时预期寿命', `${p.lifeExp2020} 岁（2020 年）`]);
  rows.push(['首富', p.richest.length ? p.richest.map((r) => `${esc(r.name)}，${fmtMoney(r.wealth)}`).join('；') : '没有人上榜']);
  let extra = '';
  const res = state.result;
  if (res?.income != null && p.incomeRatio) {
    const pct = pctBelow(D.dist.income.CN, res.income / p.incomeRatio);
    extra = `<p>如果你住在这里，收入约超过本省 ${fmtPct(pct)}% 的成年人<span class="est">估算</span>。</p>`;
  }
  const setBtn = p.incomeMean && $('#prov').value !== code ? `<p><a href="#" id="set-prov">设为我的常住省份</a></p>` : '';
  $('#china-detail').innerHTML = `<h3>${esc(p.name)}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}${setBtn}`;
  $('#set-prov')?.addEventListener('click', (e) => {
    e.preventDefault();
    $('#prov').value = code;
    if (state.result) compute(); else { save(readForm()); markMine(); selectProv(code); }
  });
}

// ---------- 世界方块 ----------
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
    return `<rect tabindex="0" data-iso="${c.iso3}" x="${c.col * CELL}" y="${c.row * CELL}" width="${CELL - GAP}" height="${CELL - GAP}" rx="2" fill="${fillOf(b)}"><title>${esc(tip)}</title></rect>`;
  }).join('');
  const pick = (e) => {
    const r = e.target.closest('rect');
    if (r) showCountry(r.dataset.iso);
  };
  svg.addEventListener('click', pick);
  svg.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
  legend($('#world-legend'), GNI_CUTS, (v) => (v >= 1e4 ? `${v / 1e4}万` : `${v}`), '没有数据');
  $('#world-legend').insertAdjacentHTML('afterbegin', '<span>单位：国际元（按购买力平价）</span>');
}
function showCountry(iso) {
  const c = D.countries.find((x) => x.iso3 === iso);
  if (!c) return;
  state.selCountry = iso;
  document.querySelectorAll('#world-svg rect').forEach((r) => r.classList.toggle('sel', r.dataset.iso === iso));
  const rows = [['所属地区', esc(D.regionNames[c.region] ?? '')]];
  rows.push(['人均国民收入', c.gni ? `${Math.round(c.gni)} 国际元（${c.gniYear} 年，按购买力平价）` : '没有数据']);
  if (c.pop) rows.push(['人口', fmtPeople(c.pop)]);
  let extra = '';
  const inc = state.result?.income;
  if (inc > 0 && c.gni) {
    const usd = inc / D.dist.cnyPerUsd.PPP;
    const ratio = usd / c.gni;
    extra = `<p>按购买力平价折算，你的税后收入约 ${Math.round(usd)} 国际元，是这里人均国民收入的 ${fmtTimes(ratio, '倍')}。人均国民收入是全国总收入除以全部人口（含孩子），只能粗看。</p>`;
  }
  $('#world-detail').innerHTML = `<h3>${esc(c.name)}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${extra}`;
}

// ---------- 主题 ----------
function setupTheme() {
  $('#theme').addEventListener('click', () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* 隐私模式 */ }
  });
}

// ---------- 启动 ----------
async function init() {
  setupTheme();
  D = await (await fetch('data.json')).json();
  $('#prov').insertAdjacentHTML('beforeend', D.provinces.filter((p) => p.incomeMean)
    .map((p) => `<option value="${p.code}">${esc(p.name)}</option>`).join(''));
  $('#birth').max = String(D.life.year - 18);
  renderRich();
  renderChina();
  renderWorld();
  for (const id of ['income', 'wealth']) $(`#${id}`).addEventListener('input', () => showParsed(id));
  $('#form').addEventListener('submit', compute);
  $('#prov').addEventListener('change', markMine);
  const f = restore();
  showParsed('income');
  showParsed('wealth');
  const first = provByCode(f?.prov) ?? provByCode('440000');
  selectProv(first.code);
  markMine();
  if (f && (f.birth || f.income || f.wealth)) compute();
  window.__ready = true;
}
init();
