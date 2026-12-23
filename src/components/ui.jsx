import { useEffect } from 'react';
import { GRADE_POINTS, isGraded, fmt } from '../lib/grades.js';

export function Modal({ title, onClose, children, wide }) {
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

export function GradePill({ grade }) {
  let color = 'var(--muted)';
  if (isGraded(grade)) {
    const p = GRADE_POINTS[grade];
    color = p >= 3.5 ? 'var(--good)' : p >= 2.5 ? 'var(--accent)' : p >= 1.5 ? 'var(--warn)' : 'var(--bad)';
  }
  return <span className="pill" style={{ color }}>{grade}</span>;
}

export function ScoreCard({ label, sub, value, credits, big }) {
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

export function Stat({ label, value, hint }) {
  return (
    <div className="panel px-4 py-3 min-w-0">
      <div className="label">{label}</div>
      <div className="display num text-2xl font-semibold mt-1">{value}</div>
      {hint ? <div className="text-muted text-xs mt-0.5">{hint}</div> : null}
    </div>
  );
}

export function DistributionBar({ courses }) {
  const groups = [
    { key: 'A', color: 'var(--good)', test: g => isGraded(g) && g[0] === 'A' },
    { key: 'B', color: 'var(--accent)', test: g => isGraded(g) && g[0] === 'B' },
    { key: 'C', color: 'var(--warn)', test: g => isGraded(g) && g[0] === 'C' },
    { key: 'D', color: 'var(--bad)', test: g => isGraded(g) && g[0] === 'D' },
    { key: 'F', color: 'var(--bad)', test: g => g === 'F' },
  ];
  const sums = groups.map(gr => ({
    ...gr,
    credits: courses.filter(c => c.includeInGpa !== false && gr.test(c.grade)).reduce((s, c) => s + (Number(c.credits) || 0), 0),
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
