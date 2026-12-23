/* Chuẩn hóa, import và gộp dữ liệu môn học */
import { GRADE_OPTIONS, sameCode } from './grades.js';

export const DEFAULT_THRESHOLDS = { A: '90', B: '80', C: '70', D: '60' };

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const newComponent = (over = {}) => ({
  id: uid(), name: '', weight: '', mode: 'basic', score: '', max: '10', formula: '', vars: [], ...over,
});

const text = (v) => (v === null || v === undefined ? '' : String(v));

// Làm sạch cấu hình syllabus đến từ localStorage hoặc file JSON. Trả về undefined nếu không có.
export function sanitizeSyllabus(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.components)) return undefined;
  const thresholds = {};
  for (const k of Object.keys(DEFAULT_THRESHOLDS)) {
    thresholds[k] = text(raw.thresholds?.[k] ?? DEFAULT_THRESHOLDS[k]);
  }
  const components = raw.components
    .filter((c) => c && typeof c === 'object')
    .map((c) => newComponent({
      id: text(c.id) || uid(),
      name: text(c.name),
      weight: text(c.weight),
      mode: c.mode === 'advanced' ? 'advanced' : 'basic',
      score: text(c.score),
      max: String(c.max) === '100' ? '100' : '10',
      formula: text(c.formula),
      vars: (Array.isArray(c.vars) ? c.vars : []).map((v) => ({ name: text(v?.name), value: text(v?.value) })),
    }));
  return { thresholds, components };
}

// Đọc dữ liệu đã lưu (kể cả dữ liệu từ phiên bản cũ chưa có includeInGpa/syllabus)
export function hydrateCourse(c) {
  return { ...c, includeInGpa: c.includeInGpa !== false, syllabus: sanitizeSyllabus(c.syllabus) };
}

// Kiểm tra JSON được import. Trả về { valid, errors }.
export function normalizeImport(data) {
  const errors = [];
  let list = data;
  if (data && !Array.isArray(data) && Array.isArray(data.courses)) list = data.courses;
  if (!Array.isArray(list)) return { valid: [], errors: ['JSON phải là một mảng các môn học.'] };
  const valid = [];
  list.forEach((raw, i) => {
    const row = i + 1;
    if (!raw || typeof raw !== 'object') { errors.push(`Dòng ${row}: không phải object.`); return; }
    const code = String(raw.code ?? '').trim();
    const grade = String(raw.grade ?? '').trim().toUpperCase();
    const credits = Number(raw.credits);
    if (!code) { errors.push(`Dòng ${row}: thiếu "code".`); return; }
    if (!GRADE_OPTIONS.includes(grade)) { errors.push(`Dòng ${row} (${code}): điểm "${raw.grade}" không hợp lệ.`); return; }
    if (!Number.isFinite(credits) || credits < 0) { errors.push(`Dòng ${row} (${code}): số tín chỉ không hợp lệ.`); return; }
    if (valid.some((v) => sameCode(v.code, code))) { errors.push(`Dòng ${row} (${code}): trùng mã ngay trong file, đã bỏ qua.`); return; }
    valid.push({
      code,
      name: String(raw.name ?? '').trim() || code,
      credits,
      grade,
      // undefined = file không có thông tin này, khi ghi đè sẽ giữ giá trị đang có
      currentTerm: typeof raw.currentTerm === 'boolean' ? raw.currentTerm : undefined,
      includeInGpa: typeof raw.includeInGpa === 'boolean' ? raw.includeInGpa : undefined,
      syllabus: sanitizeSyllabus(raw.syllabus),
    });
  });
  return { valid, errors };
}

// mode: 'skip' giữ môn trùng hiện tại, 'overwrite' cập nhật bằng dữ liệu trong file
export function mergeCourses(current, incoming, mode) {
  const next = current.slice();
  let added = 0, replaced = 0, skipped = 0;
  for (const inc of incoming) {
    const idx = next.findIndex((c) => sameCode(c.code, inc.code));
    if (idx === -1) {
      next.push({ ...inc, currentTerm: inc.currentTerm === true, includeInGpa: inc.includeInGpa !== false });
      added++;
    } else if (mode === 'overwrite') {
      const defined = Object.fromEntries(Object.entries(inc).filter(([, v]) => v !== undefined));
      next[idx] = { ...next[idx], ...defined };
      replaced++;
    } else {
      skipped++;
    }
  }
  return { next, added, replaced, skipped };
}

export function toExportJson(courses) {
  return JSON.stringify(courses.map((c) => ({
    code: c.code, name: c.name, credits: c.credits, grade: c.grade,
    currentTerm: !!c.currentTerm, includeInGpa: c.includeInGpa !== false,
    ...(c.syllabus ? { syllabus: c.syllabus } : {}),
  })), null, 2);
}
