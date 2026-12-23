/* Nguồn dữ liệu dùng chung cho cả hai trang + lưu localStorage */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { hydrateCourse } from './lib/courses.js';
import { sameCode } from './lib/grades.js';

// Giữ nguyên khóa cũ để không mất dữ liệu người dùng đang có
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

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}
function remove(key) {
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
}

const sampleCourses = () => SAMPLE.map(hydrateCourse);

function loadInitial() {
  const stored = readJson(KEY_DATA, null);
  if (Array.isArray(stored)) return { courses: stored.filter(Boolean).map(hydrateCourse), sample: false };
  let seeded = false;
  try { seeded = localStorage.getItem(KEY_SEEDED) === '1'; } catch { /* ignore */ }
  return seeded ? { courses: [], sample: false } : { courses: sampleCourses(), sample: true };
}

const StoreContext = createContext(null);
export const useStore = () => useContext(StoreContext);

export function StoreProvider({ children }) {
  const initial = useMemo(loadInitial, []);
  const [courses, setCourses] = useState(initial.courses);
  const [isSample, setIsSample] = useState(initial.sample);
  const [theme, setTheme] = useState(() => readJson(KEY_THEME, 'dark'));
  const [toast, setToast] = useState('');
  const timer = useRef(null);

  useEffect(() => {
    if (courses.length === 0 && !isSample) remove(KEY_DATA);
    else write(KEY_DATA, JSON.stringify(courses));
  }, [courses, isSample]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    write(KEY_THEME, JSON.stringify(theme));
  }, [theme]);

  function say(msg) {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 4500);
  }
  // Người dùng đã sửa gì đó: dữ liệu không còn là "mẫu"
  function touch() {
    if (isSample) { setIsSample(false); write(KEY_SEEDED, '1'); }
  }

  const value = {
    courses, isSample, theme, toast, say,
    toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    addCourse(c) { touch(); setCourses((cs) => [...cs, hydrateCourse(c)]); },
    updateCourse(code, patch) {
      touch();
      setCourses((cs) => cs.map((c) => (sameCode(c.code, code) ? { ...c, ...patch } : c)));
    },
    deleteCourse(code) { touch(); setCourses((cs) => cs.filter((c) => !sameCode(c.code, code))); },
    replaceCourses(next) { touch(); setCourses(next); },
    loadSample() { setCourses(sampleCourses()); setIsSample(true); },
    resetAll() { setCourses([]); setIsSample(false); write(KEY_SEEDED, '1'); },
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
