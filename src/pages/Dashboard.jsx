/* Trang "/": danh sách môn, GPA/CPA, import/export JSON */
import { useMemo, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { computeGpa, computeEarned, countsForGpa, fmt, sameCode } from '../lib/grades.js';
import { normalizeImport, mergeCourses, toExportJson } from '../lib/courses.js';
import { Modal, ScoreCard, Stat, DistributionBar } from '../components/ui.jsx';
import AddForm from '../components/AddForm.jsx';
import CourseTable from '../components/CourseTable.jsx';

export default function Dashboard() {
  const { courses, isSample, say, addCourse: storeAdd, updateCourse, deleteCourse, replaceCourses, loadSample, resetAll } = useStore();
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(null);   // 'reset' | 'export' | 'paste' | 'conflict'
  const [pending, setPending] = useState(null); // { valid, errors, dupCount }
  const [pasteText, setPasteText] = useState('');
  const [pasteErr, setPasteErr] = useState('');
  const fileRef = useRef(null);

  const term = useMemo(() => computeGpa(courses.filter((c) => c.currentTerm)), [courses]);
  const cum = useMemo(() => computeGpa(courses), [courses]);
  const earned = useMemo(() => computeEarned(courses), [courses]);
  const termCount = courses.filter((c) => c.currentTerm && c.includeInGpa !== false).length;

  function addCourse(c) { storeAdd(c); say(`Đã thêm ${c.code}.`); }
  function removeCourse(c) {
    if (c.syllabus?.components.length && !window.confirm(`Xóa ${c.code}? Công thức syllabus của môn này cũng bị xóa.`)) return;
    deleteCourse(c.code);
  }
  function doReset() {
    resetAll();
    setQuery('');
    setModal(null);
    say('Đã xóa toàn bộ dữ liệu.');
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
    replaceCourses(next);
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
  const exportText = useMemo(() => toExportJson(courses), [courses]);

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

  return (
    <>
      {isSample ? (
        <div className="panel px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--warn)' }}>
          <span>Đang hiển thị dữ liệu mẫu. Sửa, thêm hoặc import dữ liệu thật của bạn; chọn Reset để xóa mẫu.</span>
        </div>
      ) : null}

      {/* dashboard */}
      <section aria-label="Tổng quan điểm" className="grid gap-4 grid-cols-1 md:grid-cols-2">
        <ScoreCard big label="CPA · điểm tích lũy" value={cum.gpa}
                   sub={`Toàn bộ ${courses.filter(countsForGpa).length} môn được tính`}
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
        {courses.length === 0 && !isSample ? <button className="btn" onClick={() => { loadSample(); say('Đã nạp dữ liệu mẫu.'); }}>Nạp dữ liệu mẫu</button> : null}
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
        <CourseTable courses={courses} onChange={updateCourse} onDelete={removeCourse} query={query} />
        <p className="text-muted text-xs mt-3">
          A=4.0, B=3.0, C=2.0, D=1.0, F=0.0, có hỗ trợ +/− (A−=3.7, B+=3.3…). TR, P, S, CR chỉ cộng vào tín chỉ tích lũy. W và I không tính vào đâu cả. Môn tắt “Tính vào GPA/CPA” bị loại khỏi GPA, CPA và biểu đồ phân bố, nhưng vẫn tính vào tín chỉ tích lũy.
        </p>
      </section>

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
    </>
  );
}
