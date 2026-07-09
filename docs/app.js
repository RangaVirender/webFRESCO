/* FRESCO-in-the-browser frontend: controls -> namelist -> worker -> parse fort.16 -> SVG log chart */
'use strict';

// ---------- state labels & palette ----------
const STATE_LABELS = [
  'Elastic  3⁺ g.s.',
  '1⁺ 0.718 MeV',
  '1⁺ 2.154 MeV',
  '2⁺ 3.587 MeV',
  '3⁺ 4.774 MeV',
  '2⁺ 5.164 MeV',
];
const SERIES_VARS = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'];
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------- input generation ----------
function buildInput(p) {
  return `B10+p WASM
NAMELIST
&FRESCO
hcm=${p.hcm} rmatch=${p.rmatch}.0
jtmin=0.0 jtmax=${p.jtmax} absend=-1
thmin=${p.thmin} thmax=-180.00
iter=0 iblock=${p.iblock} nnu=24
smats=0 kqmax=1
xstabl=1 elab=${p.elab} /
&PARTITION namep='p'      massp=1.0   zp=1
           namet='B10'    masst=10.0  zt=5 nex=6 /
&STATES jp=0.5  ptyp=+1 ep=0.000 cpot=1 et=0.0   jt=3.0 ptyt=+1 /
&STATES                          cpot=1 et=0.718 jt=1.0 ptyt=+1 /
&STATES                          cpot=1 et=2.154 jt=1.0 ptyt=+1 /
&STATES                          cpot=1 et=3.587 jt=2.0 ptyt=+1 /
&STATES                          cpot=1 et=4.774 jt=3.0 ptyt=+1 /
&STATES                          cpot=1 et=5.164 jt=2.0 ptyt=+1 /
&partition /
 &pot  kp=1 type=0   p(1:3)= 1.0000  10.0000 1.628 /
 &pot  kp=1 type=13 shape=10 p(1:3)= 0.0000  1.0000   0.0 /
 &step str= 3.53 ib=2 ia=1 k=2 /
 &step str= 3.53 ib=1 ia=2 k=2 /
 &step str= 9.13 ib=3 ia=1 k=2 /
 &step str= 9.13 ib=1 ia=3 k=2 /
 &step str= 2.84 ib=4 ia=1 k=2 /
 &step str= 2.84 ib=1 ia=4 k=2 /
 &step str= 0.615 ib=5 ia=1 k=2 /
 &step str= 0.615 ib=1 ia=5 k=2 /
 &step str= 2.504 ib=6 ia=1 k=2 /
 &step str= 2.504 ib=1 ia=6 k=2 /
 &step /
 &pot  kp=1 type=1            p(1:6)= 35.9336 0.973854 0.590485 0.416829 0.973854 0.590485 /
 &pot  kp=1 type=13  shape=10 p(1:3)= 0.0000  1.0000   0.0 /
 &step str= 1.28721 ib=2 ia=1 k=2 /
 &step str= 1.28721 ib=1 ia=2 k=2 /
 &step str= 1.32437 ib=3 ia=1 k=2 /
 &step str= 1.32437 ib=1 ia=3 k=2 /
 &step str= 1.44002 ib=4 ia=1 k=2 /
 &step str= 1.44002 ib=1 ia=4 k=2 /
 &step str= 1.57095 ib=5 ia=1 k=2 /
 &step str= 1.57095 ib=1 ia=5 k=2 /
 &step str= 0.83025 ib=6 ia=1 k=2 /
 &step str= 0.83025 ib=1 ia=6 k=2 /
 &step /
 &pot  kp=1 type=2            p(1:6)= 0 0.902111 0.414181 1.53951 0.902111 0.414181 /
 &pot  kp=1 type=3            p(1:3)= 5.38377 1.0513 0.58796 /
 &pot  /
&overlap /
&coupling /
`;
}

// ---------- fort.16 parser ----------
// Blocks begin with:  @legend string N "Partition= P Excit= E near/far= 1"
// followed by numeric "theta sigma" rows.
function parseFort16(text) {
  const series = [];
  let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const leg = line.match(/^@legend string\s+\d+\s+"Partition=\s*(\d+)\s+Excit=\s*(\d+)/);
    if (leg) {
      cur = { excit: +leg[2], points: [] };
      series.push(cur);
      continue;
    }
    if (!cur || !line || line.startsWith('@') || line.startsWith('#') || line.startsWith('&')) continue;
    const m = line.split(/\s+/).map(Number);
    if (m.length >= 2 && isFinite(m[0]) && isFinite(m[1]) && m[1] > 0) {
      cur.points.push([m[0], m[1]]);
    }
  }
  return series.filter((s) => s.points.length > 1);
}

// ---------- SVG log-scale line chart ----------
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
};
const W = 860, H = 460, ML = 64, MR = 130, MT = 16, MB = 44;

let chartState = null; // { series, x(), y(), thetas }

function drawChart(series) {
  const svg = document.getElementById('chart');
  svg.innerHTML = '';
  if (!series.length) return;

  let ymin = Infinity, ymax = -Infinity, xmin = Infinity, xmax = -Infinity;
  for (const s of series) for (const [t, v] of s.points) {
    if (v < ymin) ymin = v; if (v > ymax) ymax = v;
    if (t < xmin) xmin = t; if (t > xmax) xmax = t;
  }
  const e0 = Math.floor(Math.log10(ymin)), e1 = Math.ceil(Math.log10(ymax));
  const x = (t) => ML + ((t - xmin) / (xmax - xmin)) * (W - ML - MR);
  const y = (v) => MT + (1 - (Math.log10(v) - e0) / (e1 - e0)) * (H - MT - MB);

  // gridlines & y ticks (decades)
  for (let e = e0; e <= e1; e++) {
    const yy = y(Math.pow(10, e));
    svg.appendChild(el('line', { x1: ML, x2: W - MR, y1: yy, y2: yy, stroke: css('--grid'), 'stroke-width': 1 }));
    const t = el('text', { x: ML - 8, y: yy + 4, 'text-anchor': 'end' });
    t.innerHTML = `10<tspan dy="-5" font-size="9">${e}</tspan>`;
    svg.appendChild(t);
  }
  // x ticks every 30 deg
  for (let d = Math.ceil(xmin / 30) * 30; d <= xmax; d += 30) {
    const xx = x(d);
    svg.appendChild(el('line', { x1: xx, x2: xx, y1: H - MB, y2: H - MB + 5, stroke: css('--axis'), 'stroke-width': 1 }));
    const t = el('text', { x: xx, y: H - MB + 20, 'text-anchor': 'middle' });
    t.textContent = d;
    svg.appendChild(t);
  }
  // axes
  svg.appendChild(el('line', { x1: ML, x2: W - MR, y1: H - MB, y2: H - MB, stroke: css('--axis'), 'stroke-width': 1 }));
  svg.appendChild(el('line', { x1: ML, x2: ML, y1: MT, y2: H - MB, stroke: css('--axis'), 'stroke-width': 1 }));
  const xl = el('text', { x: (ML + W - MR) / 2, y: H - 8, 'text-anchor': 'middle' });
  xl.textContent = 'Scattering angle θ (deg, c.m.)';
  svg.appendChild(xl);
  const yl = el('text', { x: 14, y: (MT + H - MB) / 2, 'text-anchor': 'middle', transform: `rotate(-90 14 ${(MT + H - MB) / 2})` });
  yl.textContent = 'dσ/dΩ (mb/sr)';
  svg.appendChild(yl);

  // series lines + direct labels (right end)
  const labelYs = [];
  series.forEach((s, i) => {
    const color = css(SERIES_VARS[(s.excit - 1) % 6]);
    const d = s.points.map(([t, v], j) => `${j ? 'L' : 'M'}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join('');
    svg.appendChild(el('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const last = s.points[s.points.length - 1];
    let ly = y(last[1]);
    while (labelYs.some((v) => Math.abs(v - ly) < 14)) ly += 14; // avoid collisions
    labelYs.push(ly);
    const t = el('text', { x: W - MR + 8, y: ly + 4, class: 'dlabel' });
    t.textContent = STATE_LABELS[s.excit - 1] || `Excit ${s.excit}`;
    svg.appendChild(t);
    svg.appendChild(el('line', { x1: W - MR + 2, x2: W - MR + 6, y1: ly, y2: ly, stroke: color, 'stroke-width': 3 }));
  });

  // hover layer
  const cross = el('line', { y1: MT, y2: H - MB, stroke: css('--ink-muted'), 'stroke-width': 1, 'stroke-dasharray': '3,3', visibility: 'hidden' });
  svg.appendChild(cross);
  chartState = { series, x, y, xmin, xmax, cross };

  // legend chips
  const legend = document.getElementById('legend');
  legend.innerHTML = '';
  for (const s of series) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    const sw = document.createElement('i');
    sw.style.background = css(SERIES_VARS[(s.excit - 1) % 6]);
    chip.appendChild(sw);
    chip.appendChild(document.createTextNode(STATE_LABELS[s.excit - 1] || `Excit ${s.excit}`));
    legend.appendChild(chip);
  }
}

// tooltip
const wrap = document.getElementById('chartwrap');
const tip = document.getElementById('tip');
wrap.addEventListener('mousemove', (ev) => {
  if (!chartState) return;
  const svg = document.getElementById('chart');
  const r = svg.getBoundingClientRect();
  const sx = ((ev.clientX - r.left) / r.width) * W;
  if (sx < ML || sx > W - MR) { tip.style.display = 'none'; chartState.cross.setAttribute('visibility', 'hidden'); return; }
  const theta = chartState.xmin + ((sx - ML) / (W - ML - MR)) * (chartState.xmax - chartState.xmin);
  chartState.cross.setAttribute('x1', chartState.x(theta));
  chartState.cross.setAttribute('x2', chartState.x(theta));
  chartState.cross.setAttribute('visibility', 'visible');
  let html = `<div class="th">θ = ${theta.toFixed(1)}°</div>`;
  for (const s of chartState.series) {
    let best = s.points[0];
    for (const p of s.points) if (Math.abs(p[0] - theta) < Math.abs(best[0] - theta)) best = p;
    const color = css(SERIES_VARS[(s.excit - 1) % 6]);
    const name = STATE_LABELS[s.excit - 1] || `Excit ${s.excit}`;
    html += `<div class="row"><i style="width:10px;height:3px;background:${color};display:inline-block;border-radius:2px"></i><span>${name}</span><span>${best[1].toExponential(2)}</span></div>`;
  }
  tip.innerHTML = html;
  tip.style.display = 'block';
  const wx = ev.clientX - wrap.getBoundingClientRect().left;
  tip.style.left = (wx + 16 + 190 > wrap.clientWidth ? wx - 200 : wx + 16) + 'px';
  tip.style.top = (ev.clientY - wrap.getBoundingClientRect().top + 10) + 'px';
});
wrap.addEventListener('mouseleave', () => {
  tip.style.display = 'none';
  if (chartState) chartState.cross.setAttribute('visibility', 'hidden');
});

// ---------- table view ----------
function drawTable(series) {
  const div = document.getElementById('tableview');
  const thetas = series[0].points.map((p) => p[0]);
  let h = '<table><thead><tr><th>θ (deg)</th>';
  for (const s of series) h += `<th>${STATE_LABELS[s.excit - 1] || 'Excit ' + s.excit}</th>`;
  h += '</tr></thead><tbody>';
  thetas.forEach((t, i) => {
    h += `<tr><td>${t.toFixed(1)}</td>`;
    for (const s of series) h += `<td>${s.points[i] ? s.points[i][1].toExponential(3) : ''}</td>`;
    h += '</tr>';
  });
  div.innerHTML = h + '</tbody></table>';
}

// ---------- controls ----------
const params = ['elab', 'jtmax', 'hcm', 'rmatch', 'iblock', 'thmin'];
const getParams = () => Object.fromEntries(params.map((id) => [id, document.getElementById(id).value]));
let inputDirty = false;

function refreshInput() {
  for (const id of params) document.getElementById('v_' + id).textContent = document.getElementById(id).value;
  if (!inputDirty) document.getElementById('input').value = buildInput(getParams());
}
for (const id of params) document.getElementById(id).addEventListener('input', () => { inputDirty = false; refreshInput(); });
document.getElementById('input').addEventListener('input', () => { inputDirty = true; });
refreshInput();

// ---------- tabs ----------
const tabs = { chart: ['chartwrap', 'legend'], table: ['tableview'], log: ['stdout'] };
for (const name of Object.keys(tabs)) {
  document.getElementById('tab-' + name).addEventListener('click', () => {
    for (const n of Object.keys(tabs)) {
      document.getElementById('tab-' + n).setAttribute('aria-selected', n === name);
      for (const id of tabs[n]) document.getElementById(id).classList.toggle('hidden', n !== name);
    }
  });
}

// ---------- worker & run ----------
const worker = new Worker('worker.js');
const runBtn = document.getElementById('run');
const status = document.getElementById('status');

worker.onmessage = (e) => {
  const d = e.data;
  runBtn.disabled = false;
  document.getElementById('stdout').textContent = d.stdout || '';
  if (!d.ok) { status.textContent = 'Run failed: ' + d.error + ' — see Output log.'; return; }
  const series = parseFort16(d.fort16);
  if (!series.length) { status.textContent = `Finished in ${(d.ms / 1000).toFixed(1)} s, but no cross sections found — see Output log.`; return; }
  drawChart(series);
  drawTable(series);
  status.textContent = `Done in ${(d.ms / 1000).toFixed(1)} s — ${series.length} states.`;
};
worker.onerror = (e) => { runBtn.disabled = false; status.textContent = 'Worker error: ' + e.message; };

function run() {
  runBtn.disabled = true;
  status.textContent = 'Running coupled-channels calculation…';
  worker.postMessage({ input: document.getElementById('input').value });
}
runBtn.addEventListener('click', run);

// enable button once page is up; first run happens on user click
status.textContent = 'Ready — press Run FRESCO.';
