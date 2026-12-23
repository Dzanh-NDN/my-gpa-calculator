import { useRef, useState } from 'react';
import { GRADE_OPTIONS, GRADE_NOTE, sameCode } from '../lib/grades.js';

export default function AddForm({ courses, onAdd }) {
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
