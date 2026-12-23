/* Thang điểm và phép tính GPA/CPA (hàm thuần, không phụ thuộc React) */
export const GRADE_POINTS = {
  'A': 4.0, 'A-': 3.7,
  'B+': 3.3, 'B': 3.0, 'B-': 2.7,
  'C+': 2.3, 'C': 2.0, 'C-': 1.7,
  'D+': 1.3, 'D': 1.0, 'D-': 0.7,
  'F': 0.0,
};
export const EARNED_NO_GPA = ['TR', 'P', 'S', 'CR'];   // chỉ cộng vào tín chỉ tích lũy
export const EXCLUDED = ['W', 'I'];                     // không tính vào đâu
export const GRADE_OPTIONS = [...Object.keys(GRADE_POINTS), ...EARNED_NO_GPA, ...EXCLUDED];
export const GRADE_NOTE = {
  TR: 'Transfer', P: 'Pass', S: 'Satisfactory', CR: 'Credit', W: 'Withdrawn', I: 'Incomplete',
};

export function isGraded(grade) {
  return Object.prototype.hasOwnProperty.call(GRADE_POINTS, grade);
}

// Môn được tính vào GPA/CPA: có điểm A–F và không bị tắt công tắc
export function countsForGpa(c) {
  return c.includeInGpa !== false && isGraded(c.grade);
}

export function computeGpa(courses) {
  let gpaCredits = 0;
  let qualityPoints = 0;
  for (const c of courses) {
    if (!countsForGpa(c)) continue;
    const cr = Number(c.credits) || 0;
    gpaCredits += cr;
    qualityPoints += cr * GRADE_POINTS[c.grade];
  }
  return { gpa: gpaCredits > 0 ? qualityPoints / gpaCredits : null, gpaCredits, qualityPoints };
}

// Tín chỉ tích lũy: không phụ thuộc công tắc GPA (môn GDTC đã qua vẫn là tín chỉ đã đạt)
export function computeEarned(courses) {
  let earned = 0;
  for (const c of courses) {
    const cr = Number(c.credits) || 0;
    if (isGraded(c.grade) && GRADE_POINTS[c.grade] > 0) earned += cr;
    else if (EARNED_NO_GPA.includes(c.grade)) earned += cr;
  }
  return earned;
}

export function fmt(n, digits = 2) {
  return n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(digits);
}

export function sameCode(a, b) {
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

export const coursePath = (code) => '/course/' + encodeURIComponent(code);
