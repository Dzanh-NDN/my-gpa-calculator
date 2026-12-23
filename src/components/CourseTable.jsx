import { Link } from 'react-router-dom';
import { GRADE_POINTS, GRADE_OPTIONS, GRADE_NOTE, isGraded, coursePath } from '../lib/grades.js';
import { GradePill } from './ui.jsx';

export default function CourseTable({ courses, onChange, onDelete, query }) {
  const rows = courses.filter((c) => {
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
    <div className="panel relative overflow-x-auto">
      <table className="w-full" style={{ minWidth: 860 }}>
        <thead>
          <tr>
            <th className="label px-3 py-3">Mã môn</th>
            <th className="label px-3 py-3">Tên môn</th>
            <th className="label px-3 py-3" style={{ width: 90 }}>Tín chỉ</th>
            <th className="label px-3 py-3" style={{ width: 120 }}>Điểm chữ</th>
            <th className="label px-3 py-3 num" style={{ width: 70 }}>Điểm 4.0</th>
            <th className="label px-3 py-3" style={{ width: 70 }}>Kỳ này</th>
            <th className="label px-3 py-3" style={{ width: 90 }}>Tính vào GPA/CPA</th>
            <th className="label px-3 py-3">Học phần</th>
            <th className="px-3 py-3" style={{ width: 60 }}><span className="sr-only">Xóa</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.code.toLowerCase()} className={c.currentTerm ? 'is-term' : ''}>
              <td className="px-3 py-2 font-semibold whitespace-nowrap" style={{ opacity: c.includeInGpa === false ? 0.55 : 1 }}>{c.code}</td>
              <td className="px-3 py-1">
                <input className="field field-cell" aria-label={`Tên môn ${c.code}`} value={c.name}
                       onChange={(e) => onChange(c.code, { name: e.target.value })} />
              </td>
              <td className="px-3 py-1">
                <input className="field field-cell num" type="number" min="0" step="1" inputMode="decimal"
                       aria-label={`Số tín chỉ ${c.code}`} value={c.credits}
                       onChange={(e) => {
                         const v = e.target.value;
                         onChange(c.code, { credits: v === '' ? 0 : Math.max(0, Number(v)) });
                       }} />
              </td>
              <td className="px-3 py-1">
                <select className="field field-cell" aria-label={`Điểm chữ ${c.code}`} value={c.grade}
                        onChange={(e) => onChange(c.code, { grade: e.target.value })}>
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
                       onChange={(e) => onChange(c.code, { currentTerm: e.target.checked })} />
              </td>
              <td className="px-3 py-2">
                <input type="checkbox" role="switch" className="switch" aria-label={`Tính vào GPA/CPA: ${c.code}`}
                       checked={c.includeInGpa !== false}
                       onChange={(e) => onChange(c.code, { includeInGpa: e.target.checked })} />
              </td>
              <td className="px-3 py-1 whitespace-nowrap">
                <Link className="btn" style={{ padding: '4px 9px' }} to={coursePath(c.code)}>Chi tiết / Tính điểm</Link>
              </td>
              <td className="px-3 py-1 text-right">
                <button className="btn btn-danger" style={{ padding: '4px 9px' }} aria-label={`Xóa ${c.code}`}
                        onClick={() => onDelete(c)}>✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
