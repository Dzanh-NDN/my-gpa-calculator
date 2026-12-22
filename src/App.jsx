import { useState, useMemo, useEffect, useRef } from 'react';

/* ===== Troy University 4.0 scale ===== */
const GRADE_POINTS = {
  'A': 4.0, 'A-': 3.7,
  'B+': 3.3, 'B': 3.0, 'B-': 2.7,
  'C+': 2.3, 'C': 2.0, 'C-': 1.7,
  'D+': 1.3, 'D': 1.0, 'D-': 0.7,
  'F': 0.0,
};
const EARNED_NO_GPA = ['TR', 'P', 'S', 'CR'];   // count toward earned credits only
const EXCLUDED = ['W', 'I'];                       // count toward nothing
const GRADE_OPTIONS = [...Object.keys(GRADE_POINTS), ...EARNED_NO_GPA, ...EXCLUDED];
const GRADE_NOTE = {
  TR: 'Transfer', P: 'Pass', S: 'Satisfactory', CR: 'Credit', W: 'Withdrawn', I: 'Incomplete',
};

const KEY_DATA = 'troy-gpa:courses:v1';
const KEY_SEEDED = 'troy-gpa:seeded:v1';
const KEY_THEME = 'troy-gpa:theme:v1';

const SAMPLE = [
  { code: 'BIO-1100', name: 'Principles of Biology (transfer)', credits: 4, grade: 'TR', currentTerm: false },
  { code: 'ENG-1101', name: 'English Composition I', credits: 3, grade: 'A-', currentTerm: false },
  { code: 'HIST-1111', name: 'World History to 1500', credits: 3, grade: 'B', currentTerm: false },
  { code: 'MATH-1112', name: 'Pre-Calculus Algebra', credits: 3, grade: 'B+', currentTerm: false },
  { code: 'PHY-1111', name: 'Introductory Physics', credits: 4, grade: 'C+', currentTerm: false },
  { code: 'PE-1100', name: 'Wellness and Fitness', credits: 1, grade: 'P', currentTerm: false },
  { code: 'CS-2250', name: 'Computer Science I', credits: 3, grade: 'A', currentTerm: false },
  { code: 'CS-2260', name: 'Computer Science II', credits: 3, grade: 'A', currentTerm: true },
  { code: 'CS-2280', name: 'Data Structures', credits: 3, grade: 'B+', currentTerm: true },
  { code: 'MATH-2243', name: 'Calculus I', credits: 4, grade: 'B', currentTerm: true },
];

/* ===== Pure logic ===== */
function isGraded(grade) {
  return Object.prototype.hasOwnProperty.call(GRADE_POINTS, grade);
}

// Returns { gpa, gpaCredits, qualityPoints } over the given courses.
function computeGpa(courses) {
  let gpaCredits = 0;
  let qualityPoints = 0;
  for (const c of courses) {
    if (!isGraded(c.grade)) continue;
    const cr = Number(c.credits) || 0;
    gpaCredits += cr;
    qualityPoints += cr * GRADE_POINTS[c.grade];
  }
  return { gpa: gpaCredits > 0 ? qualityPoints / gpaCredits : null, gpaCredits, qualityPoints };
}

// Earned credits: A..D (any +/-) plus TR, P, S, CR. F, W, I do not earn.
function computeEarned(courses) {
  let earned = 0;
  for (const c of courses) {
    const cr = Number(c.credits) || 0;
    if (isGraded(c.grade) && GRADE_POINTS[c.grade] > 0) earned += cr;
    else if (EARNED_NO_GPA.includes(c.grade)) earned += cr;
  }
  return earned;
}

function fmt(n, digits = 2) {
  return n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(digits);
}

function sameCode(a, b) {
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

// Validates parsed JSON. Returns { valid: Course[], errors: string[] }.
function normalizeImport(data) {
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
    if (valid.some(v => sameCode(v.code, code))) { errors.push(`Dòng ${row} (${code}): trùng mã ngay trong file, đã bỏ qua.`); return; }
    valid.push({
      code,
      name: String(raw.name ?? '').trim() || code,
      credits,
      grade,
      currentTerm: typeof raw.currentTerm === 'boolean' ? raw.currentTerm : undefined,
    });
  });
  return { valid, errors };
}

// mode: 'skip' keeps existing duplicates, 'overwrite' replaces them.
function mergeCourses(current, incoming, mode) {
  const next = current.slice();
  let added = 0, replaced = 0, skipped = 0;
  for (const inc of incoming) {
    const idx = next.findIndex(c => sameCode(c.code, inc.code));
    if (idx === -1) {
      next.push({ ...inc, currentTerm: inc.currentTerm === true });
      added++;
    } else if (mode === 'overwrite') {
      next[idx] = { ...inc, currentTerm: inc.currentTerm === undefined ? next[idx].currentTerm : inc.currentTerm };
      replaced++;
    } else {
      skipped++;
    }
  }
  return { next, added, replaced, skipped };
}

/* ===== Storage ===== */
function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (e) { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
}
function removeKey(key) {
  try { localStorage.removeItem(key); } catch (e) { /* storage unavailable */ }
}
function loadInitial() {
  const stored = readJson(KEY_DATA, null);
  if (Array.isArray(stored)) return { courses: stored, sample: false };
  let seeded = false;
  try { seeded = localStorage.getItem(KEY_SEEDED) === '1'; } catch (e) { seeded = false; }
  if (!seeded) return { courses: SAMPLE.map(c => ({ ...c })), sample: true };
  return { courses: [], sample: false };
}

/* ===== UI pieces ===== */
function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3"
         style={{ background: 'rgba(0,0,0,0.6)' }} onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title}
           className={'panel w-full ' + (wide ? 'max-w-2xl' : 'max-w-md') + ' p-5 max-h-[90vh] overflow-y-auto'}
           style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}
           onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <h2 className="display text-lg font-semibold">{title}</h2>
          <button className="btn" onClick={onClose} aria-label="Đóng">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function GradePill({ grade }) {
  let color = 'var(--muted)';
  if (isGraded(grade)) {
    const p = GRADE_POINTS[grade];
    color = p >= 3.5 ? 'var(--good)' : p >= 2.5 ? 'var(--accent)' : p >= 1.5 ? 'var(--warn)' : 'var(--bad)';
  }
  return <span className="pill" style={{ color }}>{grade}</span>;
}

function ScoreCard({ label, sub, value, credits, big }) {
  return (
    <div className="panel p-5 min-w-0">
      <div className="label">{label}</div>
      <div className={'display num font-bold leading-none mt-3 ' + (big ? 'text-6xl' : 'text-5xl')}
           style={{ color: value === null ? 'var(--muted)' : 'var(--fg)' }}>
        {fmt(value)}
        <span className="text-xl font-medium ml-2" style={{ color: 'var(--muted)' }}>/ 4.00</span>
      </div>
      <div className="mt-3 text-muted">{sub}</div>
      <div className="mt-1 num text-muted">{credits} tín chỉ tính điểm</div>
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="panel px-4 py-3 min-w-0">
      <div className="label">{label}</div>
      <div className="display num text-2xl font-semibold mt-1">{value}</div>
      {hint ? <div className="text-muted text-xs mt-0.5">{hint}</div> : null}
    </div>
  );
}

function DistributionBar({ courses }) {
  const groups = [
    { key: 'A', color: 'var(--good)', test: g => isGraded(g) && g[0] === 'A' },
    { key: 'B', color: 'var(--accent)', test: g => isGraded(g) && g[0] === 'B' },
    { key: 'C', color: 'var(--warn)', test: g => isGraded(g) && g[0] === 'C' },
    { key: 'D', color: 'var(--bad)', test: g => isGraded(g) && g[0] === 'D' },
    { key: 'F', color: 'var(--bad)', test: g => g === 'F' },
  ];
  const sums = groups.map(gr => ({
    ...gr,
    credits: courses.filter(c => gr.test(c.grade)).reduce((s, c) => s + (Number(c.credits) || 0), 0),
  }));
  const total = sums.reduce((s, g) => s + g.credits, 0);
  return (
    <div className="panel p-4 min-w-0">
      <div className="label mb-3">Phân bố điểm theo tín chỉ</div>
      <div className="flex flex-col gap-2">
        {sums.map(g => (
          <div key={g.key} className="flex items-center gap-3">
            <span className="w-4 font-semibold">{g.key}</span>
            <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: 'var(--surface2)' }}>
              <div className="bar h-full rounded-full" style={{ width: (total ? (g.credits / total) * 100 : 0) + '%', background: g.color }} />
            </div>
            <span className="num w-8 text-right text-muted">{g.credits}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AddForm({ courses, onAdd }) {
  const empty = { code: '', name: '', credits: '3', grade: 'A', currentTerm: true };
  const [f, setF] = useState(empty);
  const [err, setErr] = useState('');
  const codeRef = useRef(null);

  function submit(e) {
    e.preventDefault();
    const code = f.code.trim();
    const credits = Number(f.credits);
    if (!code) { setErr('Nhập mã môn.'); return; }
    if (courses.some(c => sameCode(c.code, code))) { setErr(`Mã ${code} đã có trong danh sách. Hãy sửa trực tiếp ở bảng bên dưới.`); return; }
    if (!Number.isFinite(credits) || credits < 0) { setErr('Số tín chỉ phải là số từ 0 trở lên.'); return; }
    onAdd({ code, name: f.name.trim() || code, credits, grade: f.grade, currentTerm: f.currentTerm });
    setF({ ...empty, currentTerm: f.currentTerm });
    setErr('');
    if (codeRef.current) codeRef.current.focus();
  }

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <form onSubmit={submit} className="panel p-4" noValidate>
      <div className="label mb-3">Thêm môn học</div>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-12 items-end">
        <div className="col-span-1 md:col-span-2">
          <label htmlFor="add-code" className="label block mb-1">Mã môn</label>
          <input id="add-code" ref={codeRef} className="field" placeholder="CS-2250" value={f.code} onChange={set('code')} autoComplete="off" />
        </div>
        <div className="col-span-2 md:col-span-4">
          <label htmlFor="add-name" className="label block mb-1">Tên môn</label>
          <input id="add-name" className="field" placeholder="Computer Science I" value={f.name} onChange={set('name')} autoComplete="off" />
        </div>
        <div className="col-span-1 md:col-span-2">
          <label htmlFor="add-credits" className="label block mb-1">Tín chỉ</label>
          <input id="add-credits" className="field num" type="number" min="0" step="1" inputMode="decimal" value={f.credits} onChange={set('credits')} />
        </div>
        <div className="col-span-1 md:col-span-2">
          <label htmlFor="add-grade" className="label block mb-1">Điểm chữ</label>
          <select id="add-grade" className="field" value={f.grade} onChange={set('grade')}>
            {GRADE_OPTIONS.map(g => <option key={g} value={g}>{GRADE_NOTE[g] ? `${g} (${GRADE_NOTE[g]})` : g}</option>)}
          </select>
        </div>
        <div className="col-span-1 md:col-span-2 flex flex-col gap-2">
          <label htmlFor="add-term" className="flex items-center gap-2 cursor-pointer select-none">
            <input id="add-term" type="checkbox" className="chk" checked={f.currentTerm} onChange={set('currentTerm')} />
            <span>Kỳ này</span>
          </label>
        </div>
        <div className="col-span-2 md:col-span-12 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary">Thêm môn</button>
          {err ? <span role="alert" style={{ color: 'var(--bad)' }}>{err}</span> : null}
        </div>
      </div>
    </form>
  );
}

function CourseTable({ courses, onChange, onDelete, query }) {
  const rows = courses
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => {
      const q = query.trim().toLowerCase();
      return !q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
    });

  if (courses.length === 0) {
    return (
      <div className="panel p-8 text-center text-muted">
        Chưa có môn học nào. Thêm môn ở form phía trên, import file JSON, hoặc dán JSON.
      </div>
    );
  }
  if (rows.length === 0) {
    return <div className="panel p-8 text-center text-muted">Không có môn nào khớp “{query}”.</div>;
  }

  return (
    <div className="panel overflow-x-auto">
      <table className="w-full" style={{ minWidth: 640 }}>
        <thead>
          <tr>
            <th className="label px-3 py-3">Mã môn</th>
            <th className="label px-3 py-3">Tên môn</th>
            <th className="label px-3 py-3" style={{ width: 90 }}>Tín chỉ</th>
            <th className="label px-3 py-3" style={{ width: 120 }}>Điểm chữ</th>
            <th className="label px-3 py-3 num" style={{ width: 70 }}>Điểm 4.0</th>
            <th className="label px-3 py-3" style={{ width: 70 }}>Kỳ này</th>
            <th className="px-3 py-3" style={{ width: 60 }}><span className="sr-only">Xóa</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ c, i }) => (
            <tr key={c.code.toLowerCase()} className={c.currentTerm ? 'is-term' : ''}>
              <td className="px-3 py-2 font-semibold whitespace-nowrap">{c.code}</td>
              <td className="px-3 py-1">
                <input className="field field-cell" aria-label={`Tên môn ${c.code}`} value={c.name}
                       onChange={(e) => onChange(i, { name: e.target.value })} />
              </td>
              <td className="px-3 py-1">
                <input className="field field-cell num" type="number" min="0" step="1" inputMode="decimal"
                       aria-label={`Số tín chỉ ${c.code}`} value={c.credits}
                       onChange={(e) => {
                         const v = e.target.value;
                         onChange(i, { credits: v === '' ? 0 : Math.max(0, Number(v)) });
                       }} />
              </td>
              <td className="px-3 py-1">
                <select className="field field-cell" aria-label={`Điểm chữ ${c.code}`} value={c.grade}
                        onChange={(e) => onChange(i, { grade: e.target.value })}>
                  {GRADE_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </td>
              <td className="px-3 py-2 num">
                {isGraded(c.grade) ? <GradePill grade={c.grade} /> : null}
                <span className="ml-2 text-muted">
                  {isGraded(c.grade) ? GRADE_POINTS[c.grade].toFixed(1) : (GRADE_NOTE[c.grade] || '—')}
                </span>
              </td>
              <td className="px-3 py-2">
                <input type="checkbox" className="chk" aria-label={`Kỳ này: ${c.code}`} checked={!!c.currentTerm}
                       onChange={(e) => onChange(i, { currentTerm: e.target.checked })} />
              </td>
              <td className="px-3 py-1 text-right">
                <button className="btn btn-danger" style={{ padding: '4px 9px' }} aria-label={`Xóa ${c.code}`}
                        onClick={() => onDelete(i)}>✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function App() {
  const initial = useMemo(loadInitial, []);
  const [courses, setCourses] = useState(initial.courses);
  const [isSample, setIsSample] = useState(initial.sample);
  const [theme, setTheme] = useState(() => readJson(KEY_THEME, 'dark'));
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');
  const [modal, setModal] = useState(null);   // 'reset' | 'export' | 'paste' | 'conflict'
  const [pending, setPending] = useState(null); // { valid, errors, dupCount }
  const [pasteText, setPasteText] = useState('');
  const [pasteErr, setPasteErr] = useState('');
  const fileRef = useRef(null);
  const toastTimer = useRef(null);

  // persist courses (also persists sample data once, so edits survive reloads)
  useEffect(() => { writeJson(KEY_DATA, courses); }, [courses]);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    writeJson(KEY_THEME, theme);
  }, [theme]);

  function say(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 4500);
  }

  function touch() {
    if (isSample) { setIsSample(false); try { localStorage.setItem(KEY_SEEDED, '1'); } catch (e) {} }
  }

  const term = useMemo(() => computeGpa(courses.filter(c => c.currentTerm)), [courses]);
  const cum = useMemo(() => computeGpa(courses), [courses]);
  const earned = useMemo(() => computeEarned(courses), [courses]);
  const termCount = courses.filter(c => c.currentTerm).length;

  function addCourse(c) { touch(); setCourses(cs => [...cs, c]); say(`Đã thêm ${c.code}.`); }
  function changeCourse(i, patch) { touch(); setCourses(cs => cs.map((c, k) => (k === i ? { ...c, ...patch } : c))); }
  function deleteCourse(i) { touch(); setCourses(cs => cs.filter((_, k) => k !== i)); }

  function loadSample() {
    setCourses(SAMPLE.map(c => ({ ...c })));
    setIsSample(true);
    say('Đã nạp dữ liệu mẫu.');
  }

  /* ---- import ---- */
  function handleParsed(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { return 'File không phải JSON hợp lệ: ' + e.message; }
    const { valid, errors } = normalizeImport(data);
    if (valid.length === 0) return errors.length ? errors.slice(0, 4).join(' ') : 'Không có môn học hợp lệ nào để import.';
    const dupCount = valid.filter(v => courses.some(c => sameCode(c.code, v.code))).length;
    if (dupCount > 0) {
      setPending({ valid, errors, dupCount });
      setModal('conflict');
    } else {
      applyImport(valid, errors, 'skip');
    }
    return '';
  }

  function applyImport(valid, errors, mode) {
    const { next, added, replaced, skipped } = mergeCourses(courses, valid, mode);
    touch();
    setCourses(next);
    setPending(null);
    setModal(null);
    const parts = [`thêm ${added}`];
    if (replaced) parts.push(`ghi đè ${replaced}`);
    if (skipped) parts.push(`bỏ qua ${skipped} trùng mã`);
    if (errors.length) parts.push(`${errors.length} dòng lỗi`);
    say('Import xong: ' + parts.join(', ') + '.');
  }

  function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { const msg = handleParsed(String(reader.result)); if (msg) say(msg); };
    reader.onerror = () => say('Không đọc được file.');
    reader.readAsText(file);
  }

  function submitPaste() {
    const msg = handleParsed(pasteText);
    if (msg) { setPasteErr(msg); return; }
    setPasteErr('');
    setPasteText('');
    if (modal === 'paste') setModal(m => (m === 'paste' ? null : m));
  }

  /* ---- export ---- */
  const exportText = useMemo(() => JSON.stringify(
    courses.map(c => ({ code: c.code, name: c.name, credits: c.credits, grade: c.grade, currentTerm: !!c.currentTerm })), null, 2
  ), [courses]);

  function downloadJson() {
    try {
      const blob = new Blob([exportText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'troy-courses.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      say('Đã tạo file troy-courses.json. Nếu không thấy tải về, dùng nút Sao chép.');
    } catch (e) { say('Trình duyệt chặn tải file. Dùng nút Sao chép.'); }
  }
  async function copyJson() {
    try { await navigator.clipboard.writeText(exportText); say('Đã sao chép JSON.'); }
    catch (e) {
      const ta = document.getElementById('export-text');
      if (ta) { ta.focus(); ta.select(); }
      say('Không tự sao chép được. JSON đã được chọn, nhấn Ctrl+C.');
    }
  }

  /* ---- reset ---- */
  function doReset() {
    setCourses([]);
    setIsSample(false);
    setQuery('');
    removeKey(KEY_DATA);
    try { localStorage.setItem(KEY_SEEDED, '1'); } catch (e) {}
    setModal(null);
    say('Đã xóa toàn bộ dữ liệu.');
  }
  // after reset, the effect above rewrites [] — remove it once more so storage is truly clean
  useEffect(() => { if (courses.length === 0 && !isSample) removeKey(KEY_DATA); }, [courses, isSample]);

  return (
    <div className="mx-auto w-full" style={{ maxWidth: 1040 }}>
      {/* header */}
      <header className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="min-w-0">
          <div className="label">Troy University · thang điểm 4.0</div>
          <h1 className="display text-3xl font-bold mt-1">GPA &amp; CPA</h1>
        </div>
        <button className="btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label="Đổi giao diện sáng/tối">
          {theme === 'dark' ? '☀ Sáng' : '☾ Tối'}
        </button>
      </header>

      {isSample ? (
        <div className="panel px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--warn)' }}>
          <span>Đang hiển thị dữ liệu mẫu. Sửa, thêm hoặc import dữ liệu thật của bạn; chọn Reset để xóa mẫu.</span>
        </div>
      ) : null}

      {/* dashboard */}
      <section aria-label="Tổng quan điểm" className="grid gap-4 grid-cols-1 md:grid-cols-2">
        <ScoreCard big label="CPA · điểm tích lũy" value={cum.gpa}
                   sub={`Toàn bộ ${courses.filter(c => isGraded(c.grade)).length} môn có điểm A–F`}
                   credits={cum.gpaCredits} />
        <ScoreCard big label="GPA · kỳ này" value={term.gpa}
                   sub={termCount ? `${termCount} môn đánh dấu “Kỳ này”` : 'Chưa chọn môn nào cho kỳ này'}
                   credits={term.gpaCredits} />
      </section>

      <section className="grid gap-3 grid-cols-2 md:grid-cols-4 mt-4">
        <Stat label="Tín chỉ tích lũy" value={earned} hint="Gồm cả TR, P, S, CR" />
        <Stat label="Tín chỉ tính CPA" value={cum.gpaCredits} />
        <Stat label="Điểm chất lượng" value={fmt(cum.qualityPoints)} hint="Σ tín chỉ × điểm" />
        <Stat label="Điểm chất lượng kỳ" value={fmt(term.qualityPoints)} />
      </section>

      <section className="mt-4"><DistributionBar courses={courses} /></section>

      {/* tools */}
      <section className="mt-6 flex flex-wrap items-center gap-2">
        <input ref={fileRef} id="import-file" type="file" accept=".json,application/json" className="hidden" onChange={onFile} />
        <button className="btn" onClick={() => fileRef.current && fileRef.current.click()}>Import JSON</button>
        <button className="btn" onClick={() => { setPasteErr(''); setModal('paste'); }}>Dán JSON</button>
        <button className="btn" onClick={() => setModal('export')}>Export JSON</button>
        <button className="btn btn-danger" onClick={() => setModal('reset')}>Reset</button>
        {courses.length === 0 && !isSample ? <button className="btn" onClick={loadSample}>Nạp dữ liệu mẫu</button> : null}
      </section>

      <section className="mt-4"><AddForm courses={courses} onAdd={addCourse} /></section>

      <section className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <div>
            <h2 className="display text-xl font-semibold">Danh sách môn học</h2>
            <p className="text-muted mt-1">Đổi điểm, tín chỉ hoặc “Kỳ này” trực tiếp trên dòng để xem GPA/CPA thay đổi ngay.</p>
          </div>
          <div className="w-full sm:w-64">
            <label htmlFor="search" className="sr-only">Tìm môn học</label>
            <input id="search" className="field" placeholder="Tìm theo mã hoặc tên" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
        <CourseTable courses={courses} onChange={changeCourse} onDelete={deleteCourse} query={query} />
        <p className="text-muted text-xs mt-3">
          A=4.0, B=3.0, C=2.0, D=1.0, F=0.0, có hỗ trợ +/− (A−=3.7, B+=3.3…). TR, P, S, CR chỉ cộng vào tín chỉ tích lũy. W và I không tính vào đâu cả.
        </p>
      </section>

      {/* toast */}
      {toast ? (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 panel px-4 py-2 z-50 max-w-[92vw]"
             style={{ bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', boxShadow: '0 8px 30px rgba(0,0,0,0.4)' }}>
          {toast}
        </div>
      ) : null}

      {/* modals */}
      {modal === 'reset' ? (
        <Modal title="Xóa toàn bộ dữ liệu?" onClose={() => setModal(null)}>
          <p className="text-muted">Tất cả {courses.length} môn học trên giao diện và trong bộ nhớ trình duyệt sẽ bị xóa. Bạn không thể hoàn tác. Hãy Export JSON trước nếu cần giữ bản sao.</p>
          <div className="flex justify-end gap-2 mt-5">
            <button className="btn" onClick={() => setModal(null)}>Hủy</button>
            <button className="btn btn-danger" onClick={doReset}>Xóa tất cả</button>
          </div>
        </Modal>
      ) : null}

      {modal === 'conflict' && pending ? (
        <Modal title="Có môn trùng mã" onClose={() => { setModal(null); setPending(null); }}>
          <p className="text-muted">
            File có {pending.valid.length} môn hợp lệ, trong đó {pending.dupCount} môn trùng mã với danh sách hiện tại. Bạn muốn xử lý thế nào?
          </p>
          {pending.errors.length ? (
            <ul className="mt-3 text-xs list-disc pl-5" style={{ color: 'var(--warn)' }}>
              {pending.errors.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}
              {pending.errors.length > 5 ? <li>… và {pending.errors.length - 5} lỗi khác</li> : null}
            </ul>
          ) : null}
          <div className="flex flex-col gap-2 mt-5">
            <button className="btn btn-primary" onClick={() => applyImport(pending.valid, pending.errors, 'skip')}>
              Gộp: thêm môn mới, giữ bản hiện tại của môn trùng
            </button>
            <button className="btn" onClick={() => applyImport(pending.valid, pending.errors, 'overwrite')}>
              Ghi đè: dùng dữ liệu trong file cho môn trùng
            </button>
            <button className="btn" onClick={() => { setModal(null); setPending(null); }}>Hủy import</button>
          </div>
        </Modal>
      ) : null}

      {modal === 'paste' ? (
        <Modal title="Dán JSON để import" wide onClose={() => setModal(null)}>
          <label htmlFor="paste-text" className="label block mb-1">Mảng môn học</label>
          <textarea id="paste-text" className="field num" rows={10} spellCheck={false}
                    style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 12 }}
                    placeholder={'[\n  { "code": "CS-2250", "name": "Computer Science I", "credits": 3, "grade": "A" }\n]'}
                    value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
          {pasteErr ? <p role="alert" className="mt-2" style={{ color: 'var(--bad)' }}>{pasteErr}</p> : null}
          <div className="flex justify-end gap-2 mt-4">
            <button className="btn" onClick={() => setModal(null)}>Đóng</button>
            <button className="btn btn-primary" onClick={submitPaste}>Import</button>
          </div>
        </Modal>
      ) : null}

      {modal === 'export' ? (
        <Modal title="Export JSON" wide onClose={() => setModal(null)}>
          <label htmlFor="export-text" className="label block mb-1">{courses.length} môn học</label>
          <textarea id="export-text" className="field" rows={12} readOnly spellCheck={false} value={exportText}
                    style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 12 }} />
          <div className="flex flex-wrap justify-end gap-2 mt-4">
            <button className="btn" onClick={copyJson}>Sao chép</button>
            <button className="btn btn-primary" onClick={downloadJson}>Tải file .json</button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

export default App;
