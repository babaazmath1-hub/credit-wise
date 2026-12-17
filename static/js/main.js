/* ── CreditWise main.js ── */

// ════════════════════════════════════════════════
//  THREE.JS — 3D Background
// ════════════════════════════════════════════════
function initThreeBG() {
  if (typeof THREE === 'undefined') return;

  const canvas   = document.getElementById('bg-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 0, 35);

  // ── Particle field ──────────────────────────────
  const COUNT = 2500;
  const pos   = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const palette = [
    [0.31, 0.62, 1.0],   // blue
    [0.0,  0.9,  0.63],  // green
    [0.66, 0.33, 0.97],  // purple
  ];
  for (let i = 0; i < COUNT; i++) {
    pos[i*3]   = (Math.random() - 0.5) * 120;
    pos[i*3+1] = (Math.random() - 0.5) * 120;
    pos[i*3+2] = (Math.random() - 0.5) * 80;
    const c = palette[Math.floor(Math.random() * palette.length)];
    colors[i*3] = c[0]; colors[i*3+1] = c[1]; colors[i*3+2] = c[2];
  }
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pgeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const pmat = new THREE.PointsMaterial({ size: 0.18, vertexColors: true, transparent: true, opacity: 0.75 });
  scene.add(new THREE.Points(pgeo, pmat));

  // ── Wireframe geometries ────────────────────────
  function addMesh(geo, color, x, y, z) {
    const mat  = new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.07 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  const m1 = addMesh(new THREE.IcosahedronGeometry(9, 1),  0x4f9eff, -18, 6, -15);
  const m2 = addMesh(new THREE.OctahedronGeometry(6, 0),   0x00e5a0,  18, -7, -8);
  const m3 = addMesh(new THREE.TorusKnotGeometry(5, 1.5, 80, 12), 0xa855f7, 0, 0, -25);

  // ── Mouse parallax ──────────────────────────────
  let mx = 0, my = 0;
  document.addEventListener('mousemove', e => {
    mx = (e.clientX / window.innerWidth  - 0.5) * 2;
    my = (e.clientY / window.innerHeight - 0.5) * 2;
  });

  // ── Resize ──────────────────────────────────────
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ── Animation loop ──────────────────────────────
  const clock = new THREE.Clock();
  (function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();

    // Rotate particles slowly
    const pts = scene.children[0];
    pts.rotation.y = t * 0.018;
    pts.rotation.x = t * 0.009;

    // Rotate wireframes
    m1.rotation.x = t * 0.25; m1.rotation.y = t * 0.18;
    m2.rotation.x = -t * 0.2; m2.rotation.z = t * 0.28;
    m3.rotation.x = t * 0.12; m3.rotation.y = t * 0.1;

    // Smooth camera parallax
    camera.position.x += (mx * 4 - camera.position.x) * 0.04;
    camera.position.y += (-my * 4 - camera.position.y) * 0.04;
    camera.lookAt(scene.position);

    renderer.render(scene, camera);
  })();
}

// ════════════════════════════════════════════════
//  SPA Navigation
// ════════════════════════════════════════════════
const PAGES = ['home','analysis','models','predict'];

function navigate(page) {
  PAGES.forEach(p => {
    const el = document.getElementById('page-' + p);
    if (el) el.classList.remove('active');
  });
  document.querySelectorAll('.nav-link').forEach(l => {
    l.classList.toggle('active', l.dataset.page === page);
  });
  const target = document.getElementById('page-' + page);
  if (target) target.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (page === 'home')     loadHomeStats();
  if (page === 'analysis') loadAnalysis();
  if (page === 'models')   loadModels();
}

function toggleMenu() {
  document.getElementById('navLinks').classList.toggle('open');
}

// ════════════════════════════════════════════════
//  Chart.js Defaults
// ════════════════════════════════════════════════
Chart.defaults.color = '#8899bb';
Chart.defaults.font.family = 'Inter, sans-serif';
Chart.defaults.plugins.legend.labels.usePointStyle = true;

const CHART_COLORS = ['#4f9eff','#00e5a0','#a855f7','#f59e0b','#ff6b6b','#38bdf8'];

function chartOpts(extra) {
  return Object.assign({
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(13,27,53,0.95)',
        borderColor: 'rgba(79,158,255,0.2)',
        borderWidth: 1,
        titleFont: { weight: '700' },
        padding: 12,
      }
    },
    animation: { duration: 800, easing: 'easeOutCubic' }
  }, extra);
}

function mkChart(id, type, data, options) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  const existing = Chart.getChart(canvas);
  if (existing) existing.destroy();
  return new Chart(canvas, { type, data, options });
}

// ════════════════════════════════════════════════
//  HOME — stats
// ════════════════════════════════════════════════
let statsLoaded = false;

async function loadHomeStats() {
  if (statsLoaded) return;
  try {
    const r = await fetch('/api/stats');
    const d = await r.json();
    statsLoaded = true;
    animateCounter('statTotal',    d.total);
    animateCounter('statApproved', d.approved);
    animateValue('statRate', 0, d.approval_rate, '%');
    setText('sbTotal',    d.total.toLocaleString());
    setText('sbFeatures', d.features);
    setText('sbApproved', d.approved.toLocaleString());
    setText('sbRejected', d.rejected.toLocaleString());
  } catch(e) { console.error('Stats error', e); }
}

function animateCounter(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  let start = 0, duration = 1200, step = 16;
  const inc = target / (duration / step);
  const timer = setInterval(() => {
    start += inc;
    if (start >= target) { start = target; clearInterval(timer); }
    el.textContent = Math.floor(start).toLocaleString();
  }, step);
}

function animateValue(id, from, to, suffix) {
  const el = document.getElementById(id);
  if (!el) return;
  let start = from, duration = 1200, step = 16;
  const inc = (to - from) / (duration / step);
  const timer = setInterval(() => {
    start += inc;
    if (start >= to) { start = to; clearInterval(timer); }
    el.textContent = start.toFixed(1) + suffix;
  }, step);
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ════════════════════════════════════════════════
//  ANALYSIS — charts
// ════════════════════════════════════════════════
let analysisLoaded = false;

async function loadAnalysis() {
  if (analysisLoaded) return;
  try {
    const r = await fetch('/api/analysis');
    const d = await r.json();
    analysisLoaded = true;
    buildAnalysisCharts(d);
  } catch(e) { console.error('Analysis error', e); }
}

function buildAnalysisCharts(d) {
  mkChart('pieChart', 'doughnut', {
    labels: d.pie.labels,
    datasets: [{ data: d.pie.values, backgroundColor: ['#ff6b6b','#00e5a0'], borderWidth: 0, hoverOffset: 10 }]
  }, chartOpts({ plugins: { legend: { display: true, position: 'bottom' } }, cutout: '65%' }));

  mkChart('eduChart', 'bar', {
    labels: d.education.labels,
    datasets: [{ data: d.education.values, backgroundColor: CHART_COLORS, borderRadius: 6 }]
  }, chartOpts({ scales: barScales() }));

  mkChart('empChart', 'bar', {
    labels: d.employment.labels,
    datasets: [{ data: d.employment.values, backgroundColor: ['#4f9eff','#a855f7'], borderRadius: 6 }]
  }, chartOpts({ scales: barScales() }));

  mkChart('purposeChart', 'bar', {
    labels: d.loan_purpose.labels,
    datasets: [{ data: d.loan_purpose.values, backgroundColor: CHART_COLORS, borderRadius: 6 }]
  }, chartOpts({ scales: barScales() }));

  mkChart('incomeHistChart', 'bar', {
    labels: d.income_hist.labels,
    datasets: [{ data: d.income_hist.values, backgroundColor: '#4f9eff88', borderColor: '#4f9eff', borderWidth: 1, borderRadius: 3 }]
  }, chartOpts({ scales: barScales() }));

  mkChart('creditHistChart', 'bar', {
    labels: d.credit_hist.labels,
    datasets: [{ data: d.credit_hist.values, backgroundColor: '#a855f788', borderColor: '#a855f7', borderWidth: 1, borderRadius: 3 }]
  }, chartOpts({ scales: barScales() }));

  mkChart('incomeApprovalChart', 'bar', {
    labels: d.income_by_approval.labels,
    datasets: [{ label: 'Avg Income', data: d.income_by_approval.values, backgroundColor: ['#ff6b6b','#00e5a0'], borderRadius: 8 }]
  }, chartOpts({ scales: barScales() }));

  mkChart('creditApprovalChart', 'bar', {
    labels: d.credit_by_approval.labels,
    datasets: [{ label: 'Avg Credit Score', data: d.credit_by_approval.values, backgroundColor: ['#ff6b6b','#00e5a0'], borderRadius: 8 }]
  }, chartOpts({ scales: barScales() }));
}

function barScales() {
  return {
    x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#8899bb' } },
    y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#8899bb' } }
  };
}

// ════════════════════════════════════════════════
//  MODELS — performance cards + chart
// ════════════════════════════════════════════════
let modelsLoaded = false;

// ════════════════════════════════════════════════
//  RADAR AVERAGES — fetched once from API
// ════════════════════════════════════════════════
let _radarAvgs = null;

async function loadRadarAvgs() {
  if (_radarAvgs) return _radarAvgs;
  try {
    const r = await fetch('/api/radar_averages');
    const d = await r.json();
    _radarAvgs = d.averages;
  } catch(e) {
    // Fallback to hardcoded values if API fails
    _radarAvgs = [0.70, 0.49, 0.70, 0.49, 0.50, 0.56];
  }
  return _radarAvgs;
}

async function loadModels() {
  if (modelsLoaded) return;
  try {
    const r = await fetch('/api/models');
    const d = await r.json();
    modelsLoaded = true;
    buildModelCards(d);
    buildModelChart(d);
  } catch(e) { console.error('Models error', e); }
}

const MODEL_META = {
  'Naive Bayes':         { badge: '⭐ Best Model', cls: 'badge-best' },
  'Logistic Regression': { badge: 'Classifier',    cls: 'badge-other' },
  'KNN (k=5)':           { badge: 'k-NN',           cls: 'badge-other' }
};

function buildModelCards(data) {
  const container = document.getElementById('modelCards');
  if (!container) return;
  container.innerHTML = '';
  Object.entries(data).forEach(([name, metrics]) => {
    const meta = MODEL_META[name] || { badge: 'Model', cls: 'badge-other' };
    const rows = Object.entries(metrics).map(([k, v]) =>
      `<div class="metric-row">
        <span class="metric-name">${k}</span>
        <span class="metric-val ${name==='Naive Bayes'&&k==='Precision'?'best-metric':''}">${(v*100).toFixed(2)}%</span>
      </div>`
    ).join('');
    container.innerHTML += `
      <div class="model-card glass-card">
        <span class="model-badge ${meta.cls}">${meta.badge}</span>
        <div class="model-name">${name}</div>
        ${rows}
      </div>`;
  });
}

function buildModelChart(data) {
  const names   = Object.keys(data);
  const metrics = ['Accuracy','Precision','Recall','F1 Score'];
  const colors  = ['#4f9eff','#00e5a0','#a855f7','#f59e0b'];

  mkChart('modelCompareChart', 'bar', {
    labels: names,
    datasets: metrics.map((m, i) => ({
      label: m,
      data: names.map(n => +(data[n][m] * 100).toFixed(2)),
      backgroundColor: colors[i],
      borderRadius: 5,
    }))
  }, chartOpts({
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#8899bb' } },
      y: {
        grid: { color: 'rgba(255,255,255,0.04)' },
        ticks: { color: '#8899bb', callback: v => v + '%' },
        min: 50, max: 100
      }
    },
    plugins: {
      legend: { display: true, position: 'top', labels: { color: '#8899bb', padding: 20 } },
      tooltip: {
        backgroundColor: 'rgba(13,27,53,0.95)',
        borderColor: 'rgba(79,158,255,0.2)',
        borderWidth: 1,
        padding: 12,
        callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y}%` }
      }
    }
  }));
}

// ════════════════════════════════════════════════
//  PREDICT — multi-step form
// ════════════════════════════════════════════════
let currentStep = 1;

function nextStep(step) {
  document.querySelectorAll('.form-step').forEach(s => s.classList.remove('active'));
  document.getElementById('step' + step).classList.add('active');
  currentStep = step;
  document.querySelectorAll('.step').forEach(s => {
    const n = parseInt(s.dataset.step);
    s.classList.remove('active','done');
    if (n === step) s.classList.add('active');
    if (n < step)   s.classList.add('done');
  });
}

function resetForm() {
  nextStep(1);
  document.getElementById('resultContainer').innerHTML = '';
  document.querySelectorAll('.field-error').forEach(e => e.remove());
  document.querySelectorAll('.out-of-range').forEach(e => e.classList.remove('out-of-range'));
}

// ════════════════════════════════════════════════
//  REAL-TIME VALIDATION
// ════════════════════════════════════════════════

// Exact training dataset ranges
const RANGES = {
  applicant_income:   { min: 2009,  max: 19988, label: 'Applicant Income',    formStep: 1 },
  coapplicant_income: { min: 0,     max: 9996,  label: 'Co-applicant Income', formStep: 1 },
  credit_score:       { min: 550,   max: 799,   label: 'Credit Score',        formStep: 1 },
  dti_ratio:          { min: 0.1,   max: 0.6,   label: 'DTI Ratio',           formStep: 1 },
  savings:            { min: 65,    max: 19996, label: 'Savings',             formStep: 1 },
  collateral_value:   { min: 36,    max: 49954, label: 'Collateral Value',    formStep: 1 },
  age:                { min: 21,    max: 59,    label: 'Age',                 formStep: 2 },
  existing_loans:     { min: 0,     max: 4,     label: 'Existing Loans',      formStep: 2 },
  dependents:         { min: 0,     max: 3,     label: 'Dependents',          formStep: 2 },
  loan_amount:        { min: 1015,  max: 39995, label: 'Loan Amount',         formStep: 3 },
  loan_term:          { min: 12,    max: 84,    label: 'Loan Term (months)',   formStep: 3 },
};

// Validate a single field — shows/hides inline error, returns bool
function validateField(fieldId) {
  const r = RANGES[fieldId];
  if (!r) return true;
  const el = document.getElementById(fieldId);
  if (!el) return true;

  const val = parseFloat(el.value);

  // Remove previous error
  const oldErr = document.getElementById('err_' + fieldId);
  if (oldErr) oldErr.remove();
  el.classList.remove('out-of-range');

  if (isNaN(val) || el.value === '') return true;

  let msg = null;
  if (val > r.max) {
    msg = `⚠️ <strong>Too high!</strong> Maximum allowed: <strong>${r.max.toLocaleString()}</strong> &nbsp;(you entered ${val.toLocaleString()})`;
  } else if (val < r.min) {
    msg = `⚠️ <strong>Too low!</strong> Minimum allowed: <strong>${r.min.toLocaleString()}</strong> &nbsp;(you entered ${val.toLocaleString()})`;
  }

  if (msg) {
    el.classList.add('out-of-range');
    const errEl = document.createElement('div');
    errEl.id = 'err_' + fieldId;
    errEl.className = 'field-error';
    errEl.innerHTML = msg;
    el.parentNode.appendChild(errEl);
    return false;
  }
  return true;
}

// Validate all fields on a given step — returns true if all valid
function validateStep(stepNum) {
  let allValid = true;
  Object.entries(RANGES).forEach(([id, r]) => {
    if (r.formStep === stepNum) {
      if (!validateField(id)) allValid = false;
    }
  });
  return allValid;
}

// Called by "Next" buttons — validates current step before advancing
function goNextStep(targetStep) {
  const fromStep = targetStep - 1;
  if (fromStep >= 1 && !validateStep(fromStep)) {
    // Shake the Next button
    const btn = document.querySelector(`#step${fromStep} .btn-primary`);
    if (btn) {
      btn.classList.add('shake');
      setTimeout(() => btn.classList.remove('shake'), 500);
    }
    // Scroll to first error
    const firstErr = document.querySelector(`#step${fromStep} .field-error`);
    if (firstErr) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  nextStep(targetStep);
}

// ════════════════════════════════════════════════
//  Submit prediction
// ════════════════════════════════════════════════
async function submitPrediction() {
  if (!validateStep(3)) {
    const btn = document.getElementById('predictBtn');
    if (btn) { btn.classList.add('shake'); setTimeout(() => btn.classList.remove('shake'), 500); }
    const firstErr = document.querySelector('#step3 .field-error');
    if (firstErr) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  nextStep(4);
  const rc = document.getElementById('resultContainer');
  rc.innerHTML = `<div class="loading-spinner"><div class="spinner"></div><span>Analysing application…</span></div>`;

  const fd = id => document.getElementById(id);
  const payload = {
    applicant_income:   fd('applicant_income').value,
    coapplicant_income: fd('coapplicant_income').value,
    credit_score:       fd('credit_score').value,
    dti_ratio:          fd('dti_ratio').value,
    savings:            fd('savings').value,
    collateral_value:   fd('collateral_value').value,
    age:                fd('age').value,
    gender:             fd('gender').value,
    marital_status:     fd('marital_status').value,
    dependents:         fd('dependents').value,
    education_level:    fd('education_level').value,
    employment_status:  fd('employment_status').value,
    employer_category:  fd('employer_category').value,
    existing_loans:     fd('existing_loans').value,
    loan_amount:        fd('loan_amount').value,
    loan_term:          fd('loan_term').value,
    loan_purpose:       fd('loan_purpose').value,
    property_area:      fd('property_area').value,
  };

  try {
    const r = await fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await r.json();
    if (result.error) throw new Error(result.error);
    renderResult(result, payload);
  } catch(e) {
    rc.innerHTML = `<div class="result-box"><p style="color:#ff6b6b">❌ Error: ${e.message}</p></div>`;
  }
}

function renderResult(result, payload) {
  const approved    = result.prediction === 1;
  const approvalPct = result.approved_prob;
  const rejectedPct = result.rejected_prob;
  const totalIncome = +payload.applicant_income + +payload.coapplicant_income;

  // SVG gauge (radius=80, circumference=~502.65)
  const R = 80, CIRC = 2 * Math.PI * R;
  const gaugePct    = approvalPct;
  const gaugeOffset = CIRC - (gaugePct / 100) * CIRC;
  const gaugeColor  = approved ? '#00e5a0' : '#ff6b6b';

  document.getElementById('resultContainer').innerHTML = `
    <div class="result-box">

      <!-- Animated gauge -->
      <div class="gauge-section">
        <div class="gauge-wrap">
          <svg class="gauge-svg" width="200" height="200" viewBox="0 0 200 200">
            <circle class="gauge-bg" cx="100" cy="100" r="${R}"/>
            <circle class="gauge-arc" cx="100" cy="100" r="${R}"
              id="gaugeArc" stroke="${gaugeColor}"
              stroke-dasharray="${CIRC.toFixed(2)}"
              stroke-dashoffset="${CIRC.toFixed(2)}"/>
          </svg>
          <div class="gauge-center">
            <span class="gauge-pct" id="gaugePctTxt" style="color:${gaugeColor}">0%</span>
            <span class="gauge-lbl" style="color:${gaugeColor}">${approved ? 'APPROVED' : 'REJECTED'}</span>
          </div>
        </div>
      </div>

      <!-- Prob bars -->
      <div class="prob-bars">
        <div class="prob-row">
          <span class="prob-name">Approved</span>
          <div class="prob-track"><div class="prob-fill" id="pf-approved" style="width:0%;background:#00e5a0"></div></div>
          <span class="prob-pct" style="color:#00e5a0">${approvalPct}%</span>
        </div>
        <div class="prob-row">
          <span class="prob-name">Rejected</span>
          <div class="prob-track"><div class="prob-fill" id="pf-rejected" style="width:0%;background:#ff6b6b"></div></div>
          <span class="prob-pct" style="color:#ff6b6b">${rejectedPct}%</span>
        </div>
      </div>

      <!-- Summary -->
      <div class="result-grid">
        <div class="result-item"><div class="result-item-label">Total Income</div><div class="result-item-val">₹${Number(totalIncome).toLocaleString()}</div></div>
        <div class="result-item"><div class="result-item-label">Credit Score</div><div class="result-item-val">${payload.credit_score}</div></div>
        <div class="result-item"><div class="result-item-label">DTI Ratio</div><div class="result-item-val">${parseFloat(payload.dti_ratio).toFixed(2)}</div></div>
        <div class="result-item"><div class="result-item-label">Loan Amount</div><div class="result-item-val">₹${Number(payload.loan_amount).toLocaleString()}</div></div>
        <div class="result-item"><div class="result-item-label">Loan Term</div><div class="result-item-val">${payload.loan_term} months</div></div>
        <div class="result-item"><div class="result-item-label">Purpose</div><div class="result-item-val">${payload.loan_purpose}</div></div>
      </div>

      <!-- Suggestions (only on rejection) -->
      ${!approved ? `
      <div class="suggest-section">
        <div class="suggest-title">🔧 What would get you approved?</div>
        <div class="suggest-cards" id="suggestCards">
          <div class="suggest-loading"><div class="suggest-spinner"></div>Analysing improvements…</div>
        </div>
      </div>` : ''}

      <p style="color:var(--text-muted);font-size:0.78rem;margin-top:20px">
        Model: Naive Bayes (highest precision) · Based on 18 input features
      </p>

      <!-- Radar Chart -->
      <div class="radar-section">
        <div class="radar-title">📡 Your Profile vs Avg Approved</div>
        <div class="radar-wrap"><canvas id="radarChart"></canvas></div>
      </div>

      <!-- All 3 Models Comparison -->
      <div class="model-compare-section">
        <div class="model-compare-title">🤖 All 3 Models Verdict</div>
        <div class="model-compare-grid" id="modelCompareCards">
          <div class="mc-card"><div class="mc-name">Loading…</div></div>
          <div class="mc-card"><div class="mc-name">Loading…</div></div>
          <div class="mc-card"><div class="mc-name">Loading…</div></div>
        </div>
      </div>

      <!-- PDF Download -->
      <button class="pdf-btn" onclick="downloadPDF()">📄 Download PDF Report</button>

    </div>`;

  // Animate gauge arc
  setTimeout(() => {
    const arc = document.getElementById('gaugeArc');
    const txt = document.getElementById('gaugePctTxt');
    if (arc) arc.style.strokeDashoffset = gaugeOffset.toFixed(2);
    let cur = 0;
    const target = Math.round(gaugePct);
    const t = setInterval(() => {
      cur = Math.min(cur + 2, target);
      if (txt) txt.textContent = cur + '%';
      if (cur >= target) clearInterval(t);
    }, 18);
  }, 150);

  // Animate probability bars
  setTimeout(() => {
    const ap = document.getElementById('pf-approved');
    const rp = document.getElementById('pf-rejected');
    if (ap) ap.style.width = approvalPct + '%';
    if (rp) rp.style.width = rejectedPct + '%';
  }, 200);

  // Confetti celebration on approval
  if (approved && typeof confetti === 'function') {
    setTimeout(() => {
      confetti({ particleCount: 130, spread: 80, origin: { y: 0.55 }, colors: ['#00e5a0','#4f9eff','#a855f7','#f59e0b'] });
      setTimeout(() => confetti({ particleCount: 60, spread: 100, origin: { x: 0.1, y: 0.6 } }), 350);
      setTimeout(() => confetti({ particleCount: 60, spread: 100, origin: { x: 0.9, y: 0.6 } }), 600);
    }, 700);
  }

  // Load suggestions on rejection
  if (!approved) loadSuggestions(payload);
  // Always load radar + model comparison
  buildRadarChart(payload);
  loadAllModels(payload);
  // Store for PDF
  window._lastPayload = payload;
  window._lastResult  = result;
}

async function loadSuggestions(payload) {
  try {
    const r = await fetch('/api/suggest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await r.json();
    const cards = document.getElementById('suggestCards');
    if (!cards) return;

    if (!data.suggestions || data.suggestions.length === 0) {
      cards.innerHTML = `<p style="color:var(--text-muted);font-size:0.85rem">Try improving multiple factors simultaneously for approval.</p>`;
      return;
    }

    cards.innerHTML = data.suggestions.map(s => `
      <div class="suggest-card">
        <span class="sc-icon">${s.icon}</span>
        <div class="sc-body">
          <div class="sc-field">${s.field}</div>
          <div class="sc-change">${s.change}</div>
        </div>
      </div>`).join('');
  } catch(e) {
    const cards = document.getElementById('suggestCards');
    if (cards) cards.innerHTML = `<p style="color:#ff6b6b;font-size:0.82rem">Could not load suggestions.</p>`;
  }
}

// ════════════════════════════════════════════════
//  Radar Chart — Applicant vs Avg Approved
// ════════════════════════════════════════════════
async function buildRadarChart(p) {
  const canvas = document.getElementById('radarChart');
  if (!canvas) return;
  const norm = (val, min, max) => Math.min(Math.max((+val - min) / (max - min), 0), 1);
  const applicant = [
    norm(p.credit_score,     550, 799),
    norm(p.applicant_income, 2009, 19988),
    1 - norm(p.dti_ratio,    0.1, 0.6),
    norm(p.savings,          65, 19996),
    norm(p.collateral_value, 36, 49954),
    1 - norm(p.loan_amount,  1015, 39995)
  ];

  // Fetch real averages from dataset (cached after first call)
  const avgApproved = await loadRadarAvgs();

  const existing = Chart.getChart(canvas);
  if (existing) existing.destroy();
  new Chart(canvas, {
    type: 'radar',
    data: {
      labels: ['Credit Score','Income','Low DTI','Savings','Collateral','Low Loan'],
      datasets: [
        { label: 'You', data: applicant.map(v => +(v*100).toFixed(1)),
          backgroundColor: 'rgba(79,158,255,0.15)', borderColor: '#4f9eff',
          borderWidth: 2, pointBackgroundColor: '#4f9eff', pointRadius: 4 },
        { label: 'Avg Approved', data: avgApproved.map(v => +(v*100).toFixed(1)),
          backgroundColor: 'rgba(0,229,160,0.08)', borderColor: '#00e5a0',
          borderWidth: 2, pointBackgroundColor: '#00e5a0', pointRadius: 4, borderDash: [5,4] }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { r: {
        min: 0, max: 100,
        grid: { color: 'rgba(255,255,255,0.07)' },
        angleLines: { color: 'rgba(255,255,255,0.07)' },
        pointLabels: { color: '#8899bb', font: { size: 11 } },
        ticks: { display: false }
      }},
      plugins: {
        legend: { display: true, position: 'bottom', labels: { color: '#8899bb', padding: 16, usePointStyle: true } },
        tooltip: { backgroundColor: 'rgba(13,27,53,0.95)', padding: 10 }
      },
      animation: { duration: 900, easing: 'easeOutCubic' }
    }
  });
}

// ════════════════════════════════════════════════
//  All 3 Models Comparison
// ════════════════════════════════════════════════
async function loadAllModels(payload) {
  try {
    const r = await fetch('/api/predict_all', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await r.json();
    const grid = document.getElementById('modelCompareCards');
    if (!grid || data.error) return;
    const icons = { 'Naive Bayes': '🎯', 'Logistic Regression': '📈', 'KNN (k=5)': '🔭' };
    grid.innerHTML = Object.entries(data).map(([name, m]) => {
      const ok  = m.prediction === 1;
      const col = ok ? '#00e5a0' : '#ff6b6b';
      const pct = ok ? m.approved_prob : m.rejected_prob;
      return `<div class="mc-card ${ok?'approved':'rejected'}">
        <div class="mc-name">${icons[name]||''} ${name}</div>
        <div class="mc-verdict" style="color:${col}">${ok ? '✅ APPROVED' : '❌ REJECTED'}</div>
        <div class="mc-prob" style="color:${col}">${pct}%</div>
      </div>`;
    }).join('');
  } catch(e) { console.error('Model compare failed', e); }
}

// ════════════════════════════════════════════════
//  Random Sample Demo Fill
// ════════════════════════════════════════════════
async function fillRandomSample() {
  const btn = document.getElementById('randomSampleBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-spin"></span> Loading…';
  }
  try {
    const r = await fetch('/api/random_sample');
    const d = await r.json();
    if (d.error) throw new Error(d.error);

    const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    const setOpt = (id, val) => {
      const el = document.getElementById(id);
      if (!el) return;
      const opt = Array.from(el.options).find(o => o.value === val);
      if (opt) el.value = val;
    };

    // Fill all numeric fields
    set('applicant_income',   d.applicant_income);
    set('coapplicant_income', d.coapplicant_income);
    set('credit_score',       d.credit_score);
    set('dti_ratio',          d.dti_ratio);
    set('savings',            d.savings);
    set('collateral_value',   d.collateral_value);
    set('age',                d.age);
    set('dependents',         d.dependents);
    set('existing_loans',     d.existing_loans);
    set('loan_amount',        d.loan_amount);
    set('loan_term',          d.loan_term);

    // Fill select fields
    setOpt('gender',            d.gender);
    setOpt('marital_status',    d.marital_status);
    setOpt('education_level',   d.education_level);
    setOpt('employment_status', d.employment_status);
    setOpt('employer_category', d.employer_category);
    setOpt('loan_purpose',      d.loan_purpose);
    setOpt('property_area',     d.property_area);

    // Re-run live validators and credit bar
    Object.keys(RANGES).forEach(id => validateField(id));
    updateCreditBar();

    // Navigate to step 1 and show a brief toast
    nextStep(1);
    showToast(`🎲 Sample loaded · Actual outcome: <strong style="color:${d.actual_label==='Yes'?'#00e5a0':'#ff6b6b'}">${d.actual_label==='Yes'?'Approved':'Rejected'}</strong>`);
  } catch(e) {
    showToast('❌ Could not load sample. Is the server running?', true);
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '🎲 Random Sample'; }
  }
}

// ════════════════════════════════════════════════
//  Toast Notification
// ════════════════════════════════════════════════
function showToast(html, isError = false) {
  const existing = document.getElementById('cwToast');
  if (existing) existing.remove();
  const t = document.createElement('div');
  t.id = 'cwToast';
  t.className = 'cw-toast' + (isError ? ' toast-error' : '');
  t.innerHTML = html;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('toast-show'));
  setTimeout(() => { t.classList.remove('toast-show'); setTimeout(() => t.remove(), 400); }, 3800);
}

// ════════════════════════════════════════════════
//  PDF Report Download
// ════════════════════════════════════════════════
function downloadPDF() {
  if (typeof window.jspdf === 'undefined') {
    alert('PDF library loading, please try again in a moment.');
    return;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const p = window._lastPayload || {};
  const r = window._lastResult  || {};
  const approved = r.prediction === 1;
  const W = 210, M = 20;

  // Header
  doc.setFillColor(2, 8, 22);
  doc.rect(0, 0, W, 44, 'F');
  doc.setTextColor(79, 158, 255);
  doc.setFontSize(24); doc.setFont('helvetica', 'bold');
  doc.text('CreditWise', M, 20);
  doc.setFontSize(10); doc.setTextColor(136, 153, 187);
  doc.text('AI Loan Approval Prediction Report', M, 29);
  doc.text('Generated: ' + new Date().toLocaleString(), M, 37);

  // Result banner
  const bc = approved ? [0,229,160] : [255,107,107];
  doc.setFillColor(...bc);
  doc.roundedRect(M, 52, W-M*2, 22, 4, 4, 'F');
  doc.setTextColor(2, 8, 22);
  doc.setFontSize(15); doc.setFont('helvetica','bold');
  doc.text(approved ? 'LOAN APPROVED' : 'LOAN REJECTED', W/2, 65, { align: 'center' });

  doc.setTextColor(60, 60, 90);
  doc.setFontSize(10); doc.setFont('helvetica','normal');
  doc.text(`Approval Probability: ${r.approved_prob}%   |   Confidence: ${approved ? r.approved_prob : r.rejected_prob}%`, W/2, 84, { align: 'center' });

  // Table
  doc.setFontSize(12); doc.setFont('helvetica','bold'); doc.setTextColor(20,20,50);
  doc.text('Applicant Details', M, 96);
  const rows = [
    ['Credit Score', p.credit_score, 'DTI Ratio', parseFloat(p.dti_ratio||0).toFixed(2)],
    ['Applicant Income', 'Rs.' + Number(p.applicant_income||0).toLocaleString(), 'Co-Income', 'Rs.' + Number(p.coapplicant_income||0).toLocaleString()],
    ['Loan Amount', 'Rs.' + Number(p.loan_amount||0).toLocaleString(), 'Loan Term', p.loan_term + ' months'],
    ['Savings', 'Rs.' + Number(p.savings||0).toLocaleString(), 'Collateral', 'Rs.' + Number(p.collateral_value||0).toLocaleString()],
    ['Education', p.education_level, 'Employment', p.employment_status],
    ['Age', p.age, 'Dependents', p.dependents],
    ['Purpose', p.loan_purpose, 'Property Area', p.property_area],
  ];
  let y = 104;
  doc.setFontSize(9);
  rows.forEach((row, i) => {
    doc.setFillColor(i%2===0 ? 242 : 250, i%2===0 ? 246 : 251, 255);
    doc.rect(M, y, W-M*2, 10, 'F');
    doc.setTextColor(100,110,140); doc.setFont('helvetica','normal');
    doc.text(String(row[0]), M+3, y+7);
    doc.setTextColor(20,20,50); doc.setFont('helvetica','bold');
    doc.text(String(row[1]||''), M+52, y+7);
    doc.setFont('helvetica','normal'); doc.setTextColor(100,110,140);
    doc.text(String(row[2]), M+98, y+7);
    doc.setTextColor(20,20,50); doc.setFont('helvetica','bold');
    doc.text(String(row[3]||''), M+148, y+7);
    doc.setFont('helvetica','normal');
    y += 10;
  });

  // Footer
  doc.setFillColor(2, 8, 22);
  doc.rect(0, 277, W, 20, 'F');
  doc.setTextColor(136,153,187); doc.setFontSize(7);
  doc.text('CreditWise AI · Naive Bayes | Logistic Regression | KNN · For educational purposes only', W/2, 287, { align: 'center' });

  doc.save('CreditWise_Report_' + Date.now() + '.pdf');
}

// ════════════════════════════════════════════════
//  Credit Score Live Bar
// ════════════════════════════════════════════════
function updateCreditBar() {
  const input = document.getElementById('credit_score');
  const bar   = document.getElementById('creditBar');
  const lbl   = document.getElementById('creditLabel');
  if (!input || !bar) return;
  const val = parseInt(input.value) || 300;
  const pct = ((val - 300) / 550) * 100;
  let color, label;
  if (val < 580)      { color = '#ff6b6b'; label = 'Poor'; }
  else if (val < 670) { color = '#f59e0b'; label = 'Fair'; }
  else if (val < 740) { color = '#4f9eff'; label = 'Good'; }
  else if (val < 800) { color = '#00e5a0'; label = 'Very Good'; }
  else                { color = '#a855f7'; label = 'Exceptional'; }
  bar.style.width = pct + '%';
  bar.style.background = color;
  if (lbl) { lbl.textContent = label; lbl.style.color = color; }
}

// ════════════════════════════════════════════════
//  Init
// ════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  navigate('home');
  initThreeBG();  // 3D background

  // Prefetch radar averages so the chart loads instantly
  loadRadarAvgs();

  // ── Real-time validation: fire on every keystroke + on blur ──
  Object.keys(RANGES).forEach(fieldId => {
    const el = document.getElementById(fieldId);
    if (el) {
      el.addEventListener('input', () => validateField(fieldId));
      el.addEventListener('blur',  () => validateField(fieldId));
    }
  });

  // Credit score live bar
  const cs = document.getElementById('credit_score');
  if (cs) { cs.addEventListener('input', updateCreditBar); updateCreditBar(); }

  // Navbar scroll shadow
  window.addEventListener('scroll', () => {
    document.getElementById('navbar').style.boxShadow =
      window.scrollY > 10 ? '0 4px 24px rgba(0,0,0,0.4)' : 'none';
  });
});
