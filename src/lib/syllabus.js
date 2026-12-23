/* Tính điểm học phần theo syllabus, công thức được kiểm tra trước khi tính */
import { create, all } from 'mathjs';
import { GRADE_POINTS } from './grades.js';

const math = create(all);

const FUNCTIONS = ['min', 'max', 'avg', 'sum', 'round', 'floor', 'ceil', 'abs', 'sqrt'];
const RESERVED = [...FUNCTIONS, 'e', 'pi', 'PI', 'E', 'i', 'true', 'false', 'null', 'undefined',
  'Infinity', 'NaN', 'and', 'or', 'not', 'xor', 'mod', 'to', 'in', 'constructor', 'prototype', '__proto__'];
const OPERATORS = ['+', '-', '*', '/', '^', '%', '<', '>', '<=', '>=', '==', '!='];

// Đọc số, chấp nhận "8,5" hoặc "8.5". Rỗng -> null, sai -> NaN
export function parseNum(value) {
  const s = String(value ?? '').trim().replace(',', '.');
  if (s === '') return null;
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

// Chỉ cho phép số, biến, phép toán cơ bản và các hàm trong FUNCTIONS
function checkNode(node, used) {
  switch (node.type) {
    case 'ConstantNode':
      if (typeof node.value !== 'number') throw new Error('Công thức chỉ được chứa số và biến.');
      return;
    case 'SymbolNode':
      used.add(node.name); return;
    case 'ParenthesisNode':
      checkNode(node.content, used); return;
    case 'OperatorNode':
      if (!OPERATORS.includes(node.op) || node.implicit)
        throw new Error('Phép toán không được hỗ trợ (khi nhân hãy viết dấu *, ví dụ 2 * x).');
      node.args.forEach((a) => checkNode(a, used)); return;
    case 'RelationalNode':
      node.params.forEach((a) => checkNode(a, used)); return;
    case 'ConditionalNode':
      [node.condition, node.trueExpr, node.falseExpr].forEach((a) => checkNode(a, used)); return;
    case 'FunctionNode':
      if (!FUNCTIONS.includes(node.fn.name)) throw new Error(`Hàm "${node.fn.name}" không được hỗ trợ.`);
      node.args.forEach((a) => checkNode(a, used)); return;
    default:
      throw new Error('Cú pháp này không được hỗ trợ trong công thức.');
  }
}

export function evaluateFormula(formula, vars) {
  if (!formula.trim()) throw new Error('Chưa nhập công thức.');
  let tree;
  try { tree = math.parse(formula); }
  catch { throw new Error('Sai cú pháp. Kiểm tra lại dấu ngoặc và toán tử.'); }
  const used = new Set();
  checkNode(tree, used);

  const scope = { avg: (...args) => math.mean(...args) };
  const seen = new Set();
  for (const v of vars) {
    const name = v.name.trim();
    if (!name) continue;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`Tên biến "${name}" không hợp lệ.`);
    if (RESERVED.includes(name)) throw new Error(`"${name}" là từ khóa, hãy đặt tên biến khác.`);
    if (seen.has(name)) throw new Error(`Biến "${name}" bị trùng.`);
    seen.add(name);
    const value = parseNum(v.value);
    if (Number.isNaN(value)) throw new Error(`Giá trị của biến "${name}" không phải là số.`);
    if (value !== null) scope[name] = value;
  }
  const missing = [...used].filter((n) => !seen.has(n) || !Object.prototype.hasOwnProperty.call(scope, n));
  if (missing.length) throw new Error('Thiếu giá trị cho biến: ' + missing.join(', '));

  let result;
  try { result = tree.compile().evaluate(scope); }
  catch { throw new Error('Không tính được. Kiểm tra số tham số của các hàm.'); }
  if (typeof result !== 'number' || !Number.isFinite(result))
    throw new Error('Kết quả không phải số hữu hạn (có thể do chia cho 0).');
  return result;
}

// Kết quả của một đầu điểm: raw (theo thang của nó), points (đóng góp trên 100)
function computeComponent(comp) {
  const max = Number(comp.max);
  const weight = parseNum(comp.weight);
  const validWeight = weight !== null && !Number.isNaN(weight) && weight >= 0 && weight <= 100;
  const out = { raw: null, points: null, weight: validWeight ? weight : 0, error: '', warn: '' };
  if (weight !== null && !validWeight) out.error = 'Trọng số phải là số từ 0 đến 100.';
  try {
    if (comp.mode === 'basic') {
      const s = parseNum(comp.score);
      if (s !== null) {
        if (Number.isNaN(s) || s < 0 || s > max) throw new Error(`Điểm phải là số từ 0 đến ${max}.`);
        out.raw = s;
      }
    } else {
      out.raw = evaluateFormula(comp.formula, comp.vars);
      if (out.raw < 0 || out.raw > max) out.warn = `Kết quả nằm ngoài khoảng 0 đến ${max}.`;
    }
  } catch (e) {
    out.error = e.message;
  }
  if (out.raw !== null && validWeight) out.points = (out.raw / max) * weight;
  return out;
}

const round2 = (x) => Math.round((x + 1e-9) * 100) / 100;

export function computeSyllabus({ components, thresholds }) {
  const rows = components.map(computeComponent);
  const weightSum = round2(rows.reduce((s, r) => s + r.weight, 0));
  const total = round2(rows.reduce((s, r) => s + (r.points ?? 0), 0));   // thang 100
  const hasScore = rows.some((r) => r.points !== null);
  const complete = weightSum === 100 && rows.every((r) => !r.error && (r.points !== null || r.weight === 0));

  const cuts = ['A', 'B', 'C', 'D'].map((k) => parseNum(thresholds[k]));
  const thresholdsOk = cuts.every((v, i) =>
    v !== null && !Number.isNaN(v) && v >= 0 && v <= 100 && (i === 0 || v < cuts[i - 1]));

  let letter = null;
  if (complete && thresholdsOk) {
    const i = cuts.findIndex((cut) => total >= cut);
    letter = i === -1 ? 'F' : ['A', 'B', 'C', 'D'][i];
  }
  return { rows, weightSum, total, hasScore, complete, thresholdsOk, letter, point: letter ? GRADE_POINTS[letter] : null };
}
