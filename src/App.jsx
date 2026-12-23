/* Khung ứng dụng: thanh điều hướng + 2 trang */
import { lazy, Suspense } from 'react';
import { NavLink, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useStore } from './store.jsx';
import Dashboard from './pages/Dashboard.jsx';

// Tải riêng trang tính điểm vì thư viện mathjs khá nặng
const CourseCalculator = lazy(() => import('./pages/CourseCalculator.jsx'));

export default function App() {
  const { theme, toggleTheme, toast } = useStore();
  const { pathname } = useLocation();
  const onCalculator = pathname.startsWith('/course');

  return (
    <div className="mx-auto w-full" style={{ maxWidth: 1040 }}>
      <nav className="navbar flex flex-wrap items-center justify-between gap-2 py-3 mb-6" aria-label="Điều hướng chính">
        <div className="flex items-center gap-1">
          <NavLink to="/" end className="nav-link">GPA &amp; CPA</NavLink>
          <Link to="/course-calculator" className="nav-link" aria-current={onCalculator ? 'page' : undefined}>
            Điểm học phần
          </Link>
        </div>
        <button className="btn" onClick={toggleTheme} aria-label="Đổi giao diện sáng/tối">
          {theme === 'dark' ? '☀ Sáng' : '☾ Tối'}
        </button>
      </nav>

      <header className="mb-6">
        <div className="label">Troy University · thang điểm 4.0</div>
        <h1 className="display text-3xl font-bold mt-1">{onCalculator ? 'Tính điểm học phần' : <>GPA &amp; CPA</>}</h1>
      </header>

      <Suspense fallback={<div className="panel p-8 text-center text-muted">Đang tải…</div>}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/course-calculator" element={<CourseCalculator />} />
          <Route path="/course/:courseId" element={<CourseCalculator />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>

      {toast ? (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 panel px-4 py-2 z-50 max-w-[92vw]"
             style={{ bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', boxShadow: '0 8px 30px rgba(0,0,0,0.4)' }}>
          {toast}
        </div>
      ) : null}
    </div>
  );
}
