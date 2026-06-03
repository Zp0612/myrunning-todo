import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, useLocation } from 'react-router-dom';
import Dashboard from './components/Dashboard';
import TrainingPlan from './components/TrainingPlan';
import TrainingLog from './components/TrainingLog';
import AIAnalysis from './components/AIAnalysis';
import CalendarView from './components/CalendarView';
import Milestones from './components/Milestones';
import WelcomePopup from './components/WelcomePopup';
import ToastContainer from './components/Toast';
import ConfirmDialog from './components/ConfirmDialog';
import { api } from './api';

const navItems = [
  { to: '/', label: '仪表盘', icon: '📊' },
  { to: '/calendar', label: '日历', icon: '📅' },
  { to: '/plans', label: '训练计划', icon: '📋' },
  { to: '/records', label: '训练记录', icon: '🏃' },
  { to: '/milestones', label: '里程碑', icon: '🏅' },
  { to: '/ai', label: 'AI 教练', icon: '🤖' },
];

export default function App() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('darkMode');
    return saved === 'true' || (saved === null && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [dbReady, setDbReady] = useState(false);
  const location = useLocation();

  useEffect(() => {
    api.init().then(() => setDbReady(true)).catch(() => setDbReady(true));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('darkMode', String(dark));
  }, [dark]);

  // Close menu on route change
  useEffect(() => { setMenuOpen(false); }, [location]);

  const navLinkClass = (isActive: boolean) =>
    `flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
        : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700'
    }`;

  return (
    <div className={`min-h-screen transition-colors ${dark ? 'dark bg-gray-900 text-gray-100' : 'bg-gray-50 text-gray-900'}`}>
      <WelcomePopup />
      <ToastContainer />
      <ConfirmDialog />

      {/* Top navbar */}
      <nav className={`shadow-sm border-b sticky top-0 z-20 backdrop-blur ${dark ? 'bg-gray-800/95 border-gray-700' : 'bg-white/95 border-gray-200'}`}>
        <div className="max-w-5xl mx-auto px-3 sm:px-4 flex items-center justify-between h-12 sm:h-14">
          {/* Hamburger - mobile only */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            aria-label="菜单"
          >
            <div className="w-5 h-4 flex flex-col justify-between">
              <span className={`block h-0.5 w-5 bg-current rounded transition-all ${menuOpen ? 'rotate-45 translate-y-[7px]' : ''}`} />
              <span className={`block h-0.5 w-5 bg-current rounded transition-all ${menuOpen ? 'opacity-0' : ''}`} />
              <span className={`block h-0.5 w-5 bg-current rounded transition-all ${menuOpen ? '-rotate-45 -translate-y-[7px]' : ''}`} />
            </div>
          </button>

          <span className="font-bold text-base sm:text-lg text-blue-600 truncate">🏃 跑步助手</span>

          {/* Desktop nav */}
          <div className="hidden lg:flex gap-1 items-center">
            {navItems.map(({ to, label, icon }) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => navLinkClass(isActive)}>
                <span>{icon}</span><span className="hidden xl:inline">{label}</span>
              </NavLink>
            ))}
            <button
              onClick={() => setDark(!dark)}
              className="ml-1 px-2 py-1.5 rounded text-sm hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              {dark ? '☀️' : '🌙'}
            </button>
          </div>

          {/* Mobile right icons */}
          <div className="flex lg:hidden items-center gap-1">
            <button onClick={() => setDark(!dark)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-sm">
              {dark ? '☀️' : '🌙'}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile slide-out menu overlay */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-30">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <div className={`absolute top-0 left-0 bottom-0 w-64 p-4 pt-16 ${dark ? 'bg-gray-800' : 'bg-white'} shadow-2xl overflow-y-auto`}>
            <div className="space-y-1">
              {navItems.map(({ to, label, icon }) => (
                <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => navLinkClass(isActive)}>
                  <span className="text-lg">{icon}</span><span>{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom tab bar - mobile only */}
      <nav className={`lg:hidden fixed bottom-0 left-0 right-0 z-20 border-t safe-bottom ${dark ? 'bg-gray-800/95 border-gray-700' : 'bg-white/95 border-gray-200'}`}>
        <div className="flex justify-around items-center h-14 px-1">
          {navItems.slice(0, 5).map(({ to, icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1 px-1.5 rounded-lg min-w-0 flex-1 transition-colors ${
                  isActive ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400 dark:text-gray-500'
                }`
              }
            >
              <span className="text-lg leading-none">{icon}</span>
              <span className="text-[10px] leading-tight truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Main content */}
      <main className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-20 lg:pb-6">
        {!dbReady ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center text-gray-400">
              <div className="animate-spin text-4xl mb-3">⏳</div>
              <p className="text-sm">正在加载...</p>
            </div>
          </div>
        ) : (
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/calendar" element={<CalendarView />} />
            <Route path="/plans" element={<TrainingPlan />} />
            <Route path="/records" element={<TrainingLog />} />
            <Route path="/milestones" element={<Milestones />} />
            <Route path="/ai" element={<AIAnalysis />} />
          </Routes>
        )}
      </main>
    </div>
  );
}
