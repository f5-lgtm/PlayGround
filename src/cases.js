// Case data for MICROFERT. All patients and samples are fictional.
// quality = 0.40 * motility + 0.35 * morphology + 0.25 * dna  (0–100)

export const CASES = [
  {
    id: 1,
    code: 'CASE 01',
    title: 'Routine ICSI',
    shortTitle: 'Routine ICSI',
    patient: 'Patient A · 34 y',
    patientLong: 'Patient A, 34 years',
    egg: 'MII oocyte · Grade A',
    targetAngle: -10,
    targetLabel: '3 o’clock',
    targetTolerance: 0.52,
    timeLimit: 90,
    difficulty: 'Routine',
    difficultyLevel: 1,
    needleEase: 15,
    brief:
      'First case of the shift. A mature donor oocyte and a clean semen sample — ideal for a textbook single-sperm injection.',
    tip: 'Choose the sample with the strongest motility, morphology and DNA integrity.',
    samples: [
      { id: 'S-07', motility: 93, morphology: 96, dna: 92, note: 'Progressive · normal oval head' },
      { id: 'S-12', motility: 86, morphology: 72, dna: 78, note: 'Progressive · slightly tapered head' },
      { id: 'S-03', motility: 70, morphology: 62, dna: 58, note: 'Slow progressive · round head' },
      { id: 'S-19', motility: 48, morphology: 40, dna: 52, note: 'Non-progressive · amorphous head' },
    ],
  },
  {
    id: 2,
    code: 'CASE 02',
    title: 'Mild Asthenozoospermia',
    shortTitle: 'Mild Astheno.',
    patient: 'Patient B · 39 y',
    patientLong: 'Patient B, 39 years',
    egg: 'MII oocyte · Grade B+',
    targetAngle: 22,
    targetLabel: '2 o’clock',
    targetTolerance: 0.42,
    timeLimit: 75,
    difficulty: 'Moderate',
    difficultyLevel: 2,
    needleEase: 13,
    brief:
      'Reduced sperm motility in this sample. The oocyte is healthy but the membrane marker sits higher, and the window is tighter.',
    tip: 'Watch the tail beat, not just the head shape — and move the needle in small corrections.',
    samples: [
      { id: 'S-04', motility: 90, morphology: 93, dna: 89, note: 'Progressive · normal oval head' },
      { id: 'S-08', motility: 84, morphology: 70, dna: 76, note: 'Progressive · broad midpiece' },
      { id: 'S-15', motility: 66, morphology: 63, dna: 61, note: 'Slow progressive · pyriform head' },
      { id: 'S-21', motility: 51, morphology: 38, dna: 46, note: 'Non-progressive · amorphous head' },
    ],
  },
  {
    id: 3,
    code: 'CASE 03',
    title: 'Advanced Maternal Age',
    shortTitle: 'Advanced Age',
    patient: 'Patient C · 42 y',
    patientLong: 'Patient C, 42 years',
    egg: 'MII oocyte · Grade B',
    targetAngle: -30,
    targetLabel: '4 o’clock',
    targetTolerance: 0.34,
    timeLimit: 65,
    difficulty: 'Demanding',
    difficultyLevel: 3,
    needleEase: 11,
    brief:
      'The final case of the shift. A lower-grade oocyte, a shorter stability window and a tight membrane target at 4 o’clock. Precision matters.',
    tip: 'Approach the target from outside the membrane. The reticle turns bright when you are aligned.',
    samples: [
      { id: 'S-09', motility: 91, morphology: 94, dna: 90, note: 'Progressive · normal oval head' },
      { id: 'S-02', motility: 82, morphology: 74, dna: 72, note: 'Progressive · slightly small head' },
      { id: 'S-11', motility: 68, morphology: 58, dna: 64, note: 'Slow progressive · tapered head' },
      { id: 'S-17', motility: 44, morphology: 42, dna: 39, note: 'Non-progressive · amorphous head' },
    ],
  },
];

export const QUALITY_WEIGHTS = { motility: 0.4, morphology: 0.35, dna: 0.25 };
export const SCORE_WEIGHTS = { quality: 0.7, integrity: 0.18, precision: 0.12 };
export const PASS_SCORE = 62;
export const STAR_THRESHOLDS = [76, 88]; // 1 star = pass, 2 stars >= 76, 3 stars >= 88

export function spermQuality(sample) {
  return (
    sample.motility * QUALITY_WEIGHTS.motility +
    sample.morphology * QUALITY_WEIGHTS.morphology +
    sample.dna * QUALITY_WEIGHTS.dna
  );
}

export function bestSampleId(caseData) {
  return caseData.samples.reduce((best, s) => (spermQuality(s) > spermQuality(best) ? s : best)).id;
}

export function scoreRun({ quality, integrity, precision }) {
  const qualityPts = quality * SCORE_WEIGHTS.quality;
  const integrityPts = integrity * SCORE_WEIGHTS.integrity;
  const precisionPts = precision * 100 * SCORE_WEIGHTS.precision;
  const total = Math.round(qualityPts + integrityPts + precisionPts);
  const passed = total >= PASS_SCORE;
  const stars = !passed ? 0 : total >= STAR_THRESHOLDS[1] ? 3 : total >= STAR_THRESHOLDS[0] ? 2 : 1;
  return {
    total,
    passed,
    stars,
    qualityPts: Math.round(qualityPts * 10) / 10,
    integrityPts: Math.round(integrityPts * 10) / 10,
    precisionPts: Math.round(precisionPts * 10) / 10,
  };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
