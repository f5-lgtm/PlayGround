import '@fontsource-variable/space-grotesk';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import { createLab, WORLD } from './scene.js';
import { CASES, spermQuality, bestSampleId, scoreRun, formatTime } from './cases.js';
import { LabAudio } from './audio.js';

const $ = (sel) => document.querySelector(sel);
const setText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };

const app = $('#app');
const canvas = $('#scene');
const bootEl = $('#boot');
const bootText = $('#boot-text');

const ui = {
  hudCase: $('#hud-case-code'), hudPatient: $('#hud-patient'), hudTime: $('#hud-time'), hudIntegrity: $('#hud-integrity'),
  chipTime: $('#chip-time'), chipIntegrity: $('#chip-integrity'),
  btnSound: $('#btn-sound'), soundIcon: $('#sound-icon'), btnPause: $('#btn-pause'),
  panel: $('#panel'), phaseStep: $('#phase-step'), phaseTitle: $('#phase-title'), phaseDesc: $('#phase-desc'),
  stepDots: Array.from(document.querySelectorAll('#step-dots i')),
  liveMeter: $('#live-meter'), meterLabel: $('#meter-label'), meterValue: $('#meter-value'), meterFill: $('#meter-fill'),
  samples: $('#samples'), sampleList: $('#sample-list'), sampleCount: $('#sample-count'),
  selectedSummary: $('#selected-summary'), summaryId: $('#summary-id'), summaryNote: $('#summary-note'), tipText: $('#tip-text'),
  hintMain: $('#hint-main'), hintKbd: $('#hint-kbd'), actionBtn: $('#action-btn'), actionLabel: $('#action-label'), actionFill: $('#action-fill'),
  toast: $('#toast'), toastText: $('#toast-text'), toastIcon: $('#toast-icon'),
  labels: {
    egg: $('#label-egg'), needle: $('#label-needle'), target: $('#label-target'), sperm: $('#label-sperm'), spermText: $('#label-sperm-text'),
  },
  screens: {
    title: $('#screen-title'), briefing: $('#screen-briefing'), result: $('#screen-result'), report: $('#screen-report'), pause: $('#screen-pause'),
  },
};

// Briefing fields
const brief = {
  code: $('#brief-code'), title: $('#brief-title'), text: $('#brief-text'), patient: $('#brief-patient'), egg: $('#brief-egg'),
  target: $('#brief-target'), time: $('#brief-time'), diff: Array.from(document.querySelectorAll('#brief-diff i')), diffLabel: $('#brief-diff-label'), tip: $('#brief-tip'),
};
// Result fields
const res = {
  card: $('#result-card'), eyebrow: $('#result-eyebrow'), title: $('#result-title'), sub: $('#result-sub'), score: $('#result-score'), arc: $('#score-arc'),
  stars: Array.from(document.querySelectorAll('#result-stars .star')), status: $('#result-status'),
  bdQualityVal: $('#bd-quality-val'), bdQuality: $('#bd-quality'), bdQualityNote: $('#bd-quality-note'),
  bdIntegrityVal: $('#bd-integrity-val'), bdIntegrity: $('#bd-integrity'), bdIntegrityNote: $('#bd-integrity-note'),
  bdPrecisionVal: $('#bd-precision-val'), bdPrecision: $('#bd-precision'), bdPrecisionNote: $('#bd-precision-note'),
  time: $('#result-time'), sample: $('#result-sample'), bumps: $('#result-bumps'), precision: $('#result-precision'), tip: $('#result-tip-text'),
  primaryLabel: $('#result-primary-label'), secondaryLabel: $('#result-secondary-label'),
};
// Report fields
const rep = {
  lead: $('#report-lead'), score: $('#report-score'), stars: Array.from(document.querySelectorAll('#report-stars .star')), rank: $('#report-rank'), rows: $('#report-rows'),
};

const audio = new LabAudio();
let lab = null;

const S = {
  screen: 'title',
  paused: false,
  caseIndex: 0,
  phase: 'idle',
  selectedId: null,
  hoveredId: null,
  hoveredSource: null,
  timeLeft: 0,
  elapsed: 0,
  integrity: 100,
  bumps: 0,
  precision: 0,
  injectProgress: 0,
  injectStarted: false,
  aspirating: false,
  pendingOutcome: null,
  resultActions: { primary: 'next', secondary: 'retry' },
  results: [null, null, null],
  attempts: [0, 0, 0],
  muted: false,
  keys: new Set(),
  touchId: null,
  lastTickSec: null,
  sampleButtons: new Map(),
};

const DEFAULT_QUALITY_WEIGHTS_TEXT = 'quality = 40% motility + 35% morphology + 25% DNA';
void DEFAULT_QUALITY_WEIGHTS_TEXT;

function getCase() { return CASES[S.caseIndex]; }
function getSample(id) { return getCase().samples.find((s) => s.id === id) || null; }

// ------------------------------------------------------------------ toast
let toastTimer = null;
function showToast(text, tone = 'info', duration = null) {
  ui.toastText.textContent = text;
  ui.toast.classList.remove('is-warn', 'is-good');
  if (tone === 'warn') ui.toast.classList.add('is-warn');
  else if (tone === 'good') ui.toast.classList.add('is-good');
  ui.toastIcon.setAttribute('href', tone === 'warn' ? '#i-alert' : tone === 'good' ? '#i-check' : '#i-info');
  ui.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('is-visible'), duration ?? (tone === 'warn' ? 2500 : 2200));
}
function hideToast() {
  clearTimeout(toastTimer);
  ui.toast.classList.remove('is-visible');
}

// --------------------------------------------------------- number animation
const numTokens = new WeakMap();
function animateNumber(el, to, duration = 900, formatter = (v) => String(Math.round(v))) {
  const token = (numTokens.get(el) || 0) + 1;
  numTokens.set(el, token);
  const from = 0;
  const start = performance.now();
  const tick = (now) => {
    if (numTokens.get(el) !== token) return;
    const k = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = formatter(from + (to - from) * eased);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// -------------------------------------------------------------- sample cards
function traitHTML(label, value) {
  return `<span class="trait"><em>${label}</em><span class="bar"><i style="width:${value}%"></i></span><b>${value}</b></span>`;
}

function renderSampleCards(caseData) {
  ui.sampleList.innerHTML = '';
  S.sampleButtons.clear();
  ui.sampleCount.textContent = `${caseData.samples.length} CANDIDATES`;
  caseData.samples.forEach((s, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sample-card';
    btn.dataset.id = s.id;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');
    btn.setAttribute('aria-label', `Sample ${s.id}, ${s.note}. Motility ${s.motility}, morphology ${s.morphology}, DNA integrity ${s.dna}. Press ${idx + 1} to select.`);
    btn.innerHTML = `
      <span class="sample-radio"><i></i></span>
      <span class="sample-main">
        <span class="sample-top"><span class="sample-id mono">${s.id}</span><span class="sample-note">${s.note}</span></span>
        <span class="trait-row">${traitHTML('MOT', s.motility)}${traitHTML('MOR', s.morphology)}${traitHTML('DNA', s.dna)}</span>
      </span>`;
    btn.addEventListener('click', () => { audio.unlock(); chooseSperm(s.id); });
    btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setHoveredSperm(s.id, 'card'); });
    btn.addEventListener('pointerleave', () => { if (S.hoveredSource === 'card') setHoveredSperm(null); });
    btn.addEventListener('focus', () => { if (S.screen === 'playing' && S.phase === 'select') setHoveredSperm(s.id, 'card'); });
    btn.addEventListener('blur', () => { if (S.hoveredSource === 'card') setHoveredSperm(null); });
    ui.sampleList.appendChild(btn);
    S.sampleButtons.set(s.id, btn);
  });
}

function setHoveredSperm(id, source = 'canvas') {
  if (S.phase !== 'select' || S.screen !== 'playing') id = null;
  if (S.hoveredId === id && (id === null || S.hoveredSource === source)) return;
  S.hoveredId = id;
  S.hoveredSource = id ? source : null;
  if (lab) lab.setHoveredSperm(id);
  S.sampleButtons.forEach((btn, sid) => btn.classList.toggle('is-hovered', sid === id));
  const label = ui.labels.sperm;
  if (id) {
    const sample = getSample(id);
    if (sample) ui.labels.spermText.textContent = `SAMPLE ${sample.id} · ${sample.note.toUpperCase()}`;
  }
  if (!id) label.classList.remove('is-visible');
}

function syncSampleSelection() {
  S.sampleButtons.forEach((btn, sid) => {
    const on = sid === S.selectedId;
    btn.classList.toggle('is-selected', on);
    btn.classList.toggle('is-hovered', false);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  });
}

// ------------------------------------------------------------------ HUD/panel
const PHASE_COPY = {
  select: (c) => ({
    step: 'STEP 1 OF 4', index: 0, title: 'Select a sperm',
    desc: 'Read the sample. Pick the single sperm with the strongest motility, morphology and DNA integrity.',
    tip: c.tip,
  }),
  aspirate: () => ({
    step: 'STEP 2 OF 4', index: 1, title: 'Aspirate the sperm',
    desc: 'Guide the injection needle onto the selected sperm. When the reticle locks on, draw it into the pipette.',
    tip: 'The needle stops at the membrane — take your time and make small corrections.',
  }),
  approach: (c) => ({
    step: 'STEP 3 OF 4', index: 2, title: 'Align with the target',
    desc: `Guide the loaded pipette to the pulsing marker at ${c.targetLabel} on the oocyte membrane. Centering the reticle improves precision.`,
    tip: 'The reticle brightens inside the marker. Press once aligned to inject.',
  }),
  inject: () => ({
    step: 'STEP 4 OF 4', index: 3, title: 'Deliver the sperm',
    desc: 'Hold steady while the micropipette enters the ooplasm and releases the sperm.',
    tip: 'Fertilization is assessed from sample viability, membrane integrity and alignment.',
  }),
  done: () => ({
    step: 'PROCEDURE COMPLETE', index: 4, title: 'Watching for fertilization',
    desc: 'The sperm has been delivered. Watching for pronuclei…', tip: 'Results are being analysed.',
  }),
};

function setPanelPhase(phase) {
  const c = getCase();
  const copy = (PHASE_COPY[phase] || PHASE_COPY.select)(c);
  app.dataset.phase = phase;
  setText(ui.phaseStep, copy.step);
  setText(ui.phaseTitle, copy.title);
  setText(ui.phaseDesc, copy.desc);
  setText(ui.tipText, copy.tip);
  ui.stepDots.forEach((dot, i) => {
    dot.classList.toggle('is-done', i < copy.index);
    dot.classList.toggle('is-active', i === copy.index);
  });
  ui.selectedSummary.hidden = !S.selectedId || phase === 'select';
  ui.sampleList.scrollLeft = 0;
}

function updateHudStatic() {
  const c = getCase();
  setText(ui.hudCase, `${c.code} / 0${CASES.length}`);
  setText(ui.hudPatient, c.patient);
  setText(ui.hudIntegrity, `${S.integrity}%`);
  ui.chipIntegrity.classList.toggle('is-low', S.integrity <= 50);
  updateTimerHud();
}
function updateTimerHud() {
  setText(ui.hudTime, formatTime(S.timeLeft));
  const low = S.screen === 'playing' && S.timeLeft <= 10.2 && S.timeLeft > 0 && (S.phase === 'select' || S.phase === 'aspirate' || S.phase === 'approach');
  ui.chipTime.classList.toggle('is-low', low);
}

let lastActionKey = '';
function setAction({ icon, label, state, fill = 0, ariaDisabled = true }) {
  const key = `${icon}|${label}|${state}|${fill.toFixed(2)}|${ariaDisabled}`;
  if (key === lastActionKey) return;
  lastActionKey = key;
  ui.actionBtn.dataset.icon = icon;
  ui.actionBtn.classList.toggle('is-ready', state === 'ready');
  ui.actionBtn.classList.toggle('is-busy', state === 'busy');
  ui.actionBtn.classList.toggle('is-idle', state === 'idle');
  ui.actionBtn.setAttribute('aria-disabled', ariaDisabled ? 'true' : 'false');
  setText(ui.actionLabel, label);
  ui.actionFill.style.width = `${Math.max(0, Math.min(100, fill * 100))}%`;
}

let lastMeterKey = '';
function setMeter(label, value, pct, hot) {
  const key = `${label}|${value}|${pct.toFixed(1)}|${hot}`;
  if (key === lastMeterKey) return;
  lastMeterKey = key;
  setText(ui.meterLabel, label);
  setText(ui.meterValue, value);
  ui.meterFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  ui.liveMeter.classList.toggle('is-hot', hot);
  ui.meterLabel.classList.toggle('is-hot', hot);
}

let lastHint = '';
function setHint(main, showKbd) {
  const key = `${main}|${showKbd}`;
  if (key === lastHint) return;
  lastHint = key;
  setText(ui.hintMain, main);
  ui.hintKbd.hidden = !showKbd;
}

function showScreen(name) {
  S.screen = name;
  app.dataset.screen = name;
  Object.entries(ui.screens).forEach(([key, el]) => {
    const active = key === name;
    el.classList.toggle('is-active', active);
    el.setAttribute('aria-hidden', active ? 'false' : 'true');
  });
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  if (name !== 'playing') hideToast();
}

// __MAIN_PART2__
