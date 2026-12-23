/* Trang "/course-calculator" và "/course/:courseId" */
import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { coursePath, sameCode, fmt, isGraded, GRADE_POINTS } from '../lib/grades.js';
import { DEFAULT_THRESHOLDS, newComponent } from '../lib/courses.js';
import { computeSyllabus } from '../lib/syllabus.js';
import { Modal, GradePill, Stat } from '../components/ui.jsx';

export default function CourseCalculator() {
  const { courseId } = useParams();
  const { courses } = useStore();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const course = courseId ? courses.find((c) => sameCode(c.code, courseId)) : null;

  return (
    <>
      <section className="panel p-4 flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-0" style={{ flexBasis: 240 }}>
          <span className="label block mb-1">Môn học</span>
          <select className="field" value={course ? course.code : ''}
                  onChange={(e) => navigate(e.target.value ? coursePath(e.target.value) : '/course-calculator')}>
            <option value="">Chọn một môn…</option>
            {courses.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
          </select>
        </label>
        <button className="btn" onClick={() => setCreating(true)}>+ Tạo môn mới</button>
        <Link className="btn" to="/">← Về danh sách</Link>
      </section>

      {course ? <SyllabusEditor key={course.code} course={course} /> : (
        <div className="panel p-8 mt-4 text-center text-muted">
          {courseId ? `Không tìm thấy môn “${courseId}”. ` : ''}Chọn môn ở trên hoặc tạo môn mới để nhập các đầu điểm.
        </div>
      )}

      {creating ? <CreateCourse onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function CreateCourse({ onClose }) {
  const { courses, addCourse } = useStore();
  const navigate = useNavigate();
  const [f, setF] = useState({ code: '', name: '', credits: '3' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function submit(e) {
    e.preventDefault();
    const code = f.code.trim();
    const credits = Number(f.credits);
    if (!code) return setErr('Nhập mã môn.');
    if (courses.some((c) => sameCode(c.code, code))) return setErr(`Mã ${code} đã có.`);
    if (!Number.isFinite(credits) || credits < 0) return setErr('Số tín chỉ phải là số từ 0 trở lên.');
    // "I" (Incomplete) không tính vào GPA cho đến khi bạn lưu điểm
    addCourse({ code, name: f.name.trim() || code, credits, grade: 'I', currentTerm: true });
    onClose();
    navigate(coursePath(code));
  }

  return (
    <Modal title="Tạo môn mới" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label><span className="label block mb-1">Mã môn</span>
          <input className="field" autoFocus value={f.code} onChange={set('code')} placeholder="CS-3310" /></label>
        <label><span className="label block mb-1">Tên môn</span>
          <input className="field" value={f.name} onChange={set('name')} /></label>
        <label><span className="label block mb-1">Tín chỉ</span>
          <input className="field num" type="number" min="0" value={f.credits} onChange={set('credits')} /></label>
        <p className="text-muted text-xs">Môn mới có điểm I (chưa hoàn thành) cho đến khi bạn lưu điểm.</p>
        {err ? <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p> : null}
        <button type="submit" className="btn btn-primary">Tạo môn</button>
      </form>
    </Modal>
  );
}

function SyllabusEditor({ course }) {
  const { updateCourse, say } = useStore();
  const [confirmReset, setConfirmReset] = useState(false);
  const syllabus = course.syllabus ?? { thresholds: DEFAULT_THRESHOLDS, components: [] };
  const result = computeSyllabus(syllabus);
  const { weightSum, total, complete, letter, point } = result;

  // Mọi thay đổi được lưu ngay vào môn học (chưa đổi điểm chữ ở trang GPA)
  const save = (patch) => updateCourse(course.code, { syllabus: { ...syllabus, ...patch } });
  const setComponents = (components) => save({ components });
  const patchComponent = (id, patch) =>
    setComponents(syllabus.components.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const addExample = () => setComponents([
    newComponent({ name: 'Cuối kỳ', weight: '60', score: '85', max: '100' }),
    newComponent({ name: 'Lab', weight: '40', mode: 'advanced', formula: '(x + y) / 2', max: '100',
      vars: [{ name: 'x', value: '80' }, { name: 'y', value: '90' }] }),
  ]);

  function pushGrade() {
    updateCourse(course.code, { grade: letter, syllabus });
    say(`Đã cập nhật ${course.code}: ${letter} (${point.toFixed(1)}).`);
  }

  const diff = Math.round((100 - weightSum) * 100) / 100;
  const tone = diff === 0 ? 'var(--good)' : diff > 0 ? 'var(--warn)' : 'var(--bad)';

  return (
    <>
      <section className="grid gap-3 grid-cols-2 md:grid-cols-4 mt-4" aria-live="polite">
        <Stat label={complete ? 'Tổng · thang 100' : 'Tích lũy · thang 100'} value={result.hasScore ? fmt(total) : '—'} />
        <Stat label={complete ? 'Tổng · thang 10' : 'Tích lũy · thang 10'} value={result.hasScore ? fmt(total / 10) : '—'} />
        <Stat label="Điểm chữ" value={letter ? <GradePill grade={letter} /> : '—'} />
        <Stat label="Thang 4.0" value={point === null ? '—' : point.toFixed(1)} />
      </section>

      <section className="panel p-4 mt-4">
        <div className="flex justify-between gap-2">
          <span>Tổng trọng số: <b className="num">{weightSum}%</b></span>
          <span className="font-semibold text-right" style={{ color: tone }}>
            {diff === 0 ? '✓ Đủ 100%' : diff > 0 ? `Thiếu ${diff}%` : `Thừa ${-diff}%`}
          </span>
        </div>
        <div className="h-2 rounded-full overflow-hidden mt-2" style={{ background: 'var(--surface2)' }}>
          <div className="bar h-full" style={{ width: Math.min(weightSum, 100) + '%', background: tone }} />
        </div>

        <div className="label mt-4 mb-2">Mốc điểm chữ theo syllabus (thang 100, dưới mốc D là F)</div>
        <div className="flex flex-wrap gap-3">
          {['A', 'B', 'C', 'D'].map((k) => (
            <label key={k} className="flex items-center gap-2">
              <b>{k} ≥</b>
              <input className="field num" style={{ width: 80 }} inputMode="decimal" value={syllabus.thresholds[k]}
                     onChange={(e) => save({ thresholds: { ...syllabus.thresholds, [k]: e.target.value } })} />
            </label>
          ))}
        </div>
        {!result.thresholdsOk ? (
          <p className="mt-2" style={{ color: 'var(--bad)' }}>Các mốc phải từ 0 đến 100 và giảm dần từ A đến D.</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 mt-4">
          <button className="btn btn-primary" disabled={!letter} onClick={pushGrade}>Lưu &amp; Cập nhật vào GPA</button>
          <span className="text-muted">
            Điểm đang ghi ở trang GPA: <b>{course.grade}</b>
            {isGraded(course.grade) ? ` (${GRADE_POINTS[course.grade].toFixed(1)})` : ''}
            {course.includeInGpa === false ? ' · môn này đang không tính vào GPA/CPA' : ''}
          </span>
        </div>
        {!letter ? <p className="text-muted text-xs mt-2">Nút lưu bật khi trọng số đủ 100% và mọi đầu điểm đã có điểm hợp lệ.</p> : null}
      </section>

      <div className="flex flex-wrap gap-2 mt-4">
        <button className="btn btn-primary" onClick={() => setComponents([...syllabus.components, newComponent()])}>+ Add</button>
        <button className="btn btn-danger" disabled={!syllabus.components.length} onClick={() => setConfirmReset(true)}>Reset</button>
        {!syllabus.components.length ? <button className="btn" onClick={addExample}>Nạp ví dụ</button> : null}
      </div>

      <div className="flex flex-col gap-3 mt-3">
        {syllabus.components.map((comp, i) => (
          <ComponentCard key={comp.id} comp={comp} result={result.rows[i]}
            onChange={(patch) => patchComponent(comp.id, patch)}
            onDelete={() => setComponents(syllabus.components.filter((c) => c.id !== comp.id))} />
        ))}
      </div>

      {confirmReset ? (
        <Modal title={`Xóa các đầu điểm của ${course.code}?`} onClose={() => setConfirmReset(false)}>
          <p className="text-muted">Toàn bộ đầu điểm, công thức và mốc điểm chữ của môn này sẽ bị xóa. Điểm đã ghi ở trang GPA được giữ nguyên.</p>
          <div className="flex justify-end gap-2 mt-5">
            <button className="btn" onClick={() => setConfirmReset(false)}>Hủy</button>
            <button className="btn btn-danger" onClick={() => { updateCourse(course.code, { syllabus: undefined }); setConfirmReset(false); }}>Xóa</button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

function ComponentCard({ comp, result, onChange, onDelete }) {
  const set = (k) => (e) => onChange({ [k]: e.target.value });
  const setVar = (i, patch) => onChange({ vars: comp.vars.map((v, k) => (k === i ? { ...v, ...patch } : v)) });

  function setMode(e) {
    const mode = e.target.value;
    // Lần đầu chuyển sang nâng cao: gợi ý sẵn x, y
    if (mode === 'advanced' && !comp.vars.length) {
      onChange({ mode, formula: comp.formula || '(x + y) / 2', vars: [{ name: 'x', value: '' }, { name: 'y', value: '' }] });
    } else onChange({ mode });
  }
  function addVar() {
    let n = 1;
    while (comp.vars.some((v) => v.name === 'v' + n)) n++;
    onChange({ vars: [...comp.vars, { name: 'v' + n, value: '' }] });
  }

  return (
    <article className="panel p-4">
      <div className="grid gap-3 grid-cols-2 md:grid-cols-12 items-end">
        <label className="col-span-2 md:col-span-4"><span className="label block mb-1">Tên thành phần</span>
          <input className="field" value={comp.name} onChange={set('name')} placeholder="Giữa kỳ" /></label>
        <label className="md:col-span-2"><span className="label block mb-1">Trọng số %</span>
          <input className="field num" inputMode="decimal" value={comp.weight} onChange={set('weight')} /></label>
        <label className="md:col-span-2"><span className="label block mb-1">Chế độ</span>
          <select className="field" value={comp.mode} onChange={setMode}>
            <option value="basic">Cơ bản</option>
            <option value="advanced">Nâng cao</option>
          </select></label>
        <label className="md:col-span-2"><span className="label block mb-1">Thang điểm</span>
          <select className="field" value={comp.max} onChange={set('max')}>
            <option value="10">10</option>
            <option value="100">100</option>
          </select></label>
        <div className="md:col-span-2 text-right">
          <button className="btn btn-danger" onClick={onDelete}>Delete</button>
        </div>
      </div>

      {comp.mode === 'basic' ? (
        <label className="block mt-3" style={{ maxWidth: 200 }}><span className="label block mb-1">Điểm đạt được</span>
          <input className="field num" inputMode="decimal" value={comp.score} onChange={set('score')} placeholder="Chưa có" /></label>
      ) : (
        <div className="mt-3">
          <span className="label block mb-1">Biến và giá trị</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {comp.vars.map((v, i) => (
              <div key={i} className="flex items-center gap-2">
                <input className="field" style={{ width: 90 }} aria-label="Tên biến" value={v.name}
                       onChange={(e) => setVar(i, { name: e.target.value })} />
                <span>=</span>
                <input className="field num" inputMode="decimal" aria-label={`Giá trị ${v.name}`} value={v.value}
                       onChange={(e) => setVar(i, { value: e.target.value })} />
                <button className="btn" aria-label={`Xóa biến ${v.name}`}
                        onClick={() => onChange({ vars: comp.vars.filter((_, k) => k !== i) })}>✕</button>
              </div>
            ))}
          </div>
          <button className="btn mt-2" onClick={addVar}>+ Thêm biến</button>
          <label className="block mt-3"><span className="label block mb-1">Công thức</span>
            <input className="field" style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace' }} spellCheck={false}
                   autoCapitalize="off" value={comp.formula} onChange={set('formula')} placeholder="0.4 * x + 0.6 * y" /></label>
          <p className="text-muted text-xs mt-1">+ − * / ^ ( ) và min, max, avg, sum, round, floor, ceil, abs, sqrt. Số thập phân dùng dấu chấm.</p>
        </div>
      )}

      {result.error || result.warn ? (
        <p role="status" className="mt-3" style={{ color: result.error ? 'var(--bad)' : 'var(--warn)' }}>
          {result.error || result.warn}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-between gap-2 mt-3 pt-3 num" style={{ borderTop: '1px solid var(--line)' }}>
        <span>{comp.mode === 'advanced' ? 'Kết quả công thức' : 'Điểm'}: <b>{result.raw === null ? '—' : `${fmt(result.raw)} / ${comp.max}`}</b></span>
        <span>Đóng góp: <b>{result.points === null ? '—' : `${fmt(result.points)} / ${result.weight}`}</b></span>
      </div>
    </article>
  );
}
