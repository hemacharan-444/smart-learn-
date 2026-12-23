import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  BrainCircuit,
  CalendarClock,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { formatRelativeDueDate } from '../lib/retentionModel';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tracker', label: 'Study Tracker', icon: BookOpen },
  { to: '/retention', label: 'Retention Predictor', icon: BrainCircuit },
  { to: '/planner', label: 'Revision Planner', icon: CalendarClock },
  { to: '/quiz', label: 'AI Quiz Generator', icon: GraduationCap },
  { to: '/analytics', label: 'Learning Analytics', icon: BarChart3 },
  { to: '/reports', label: 'Performance Reports', icon: FileText },
  { to: '/profile', label: 'Profile & Settings', icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Student Dashboard',
  '/tracker': 'Study Tracker',
  '/retention': 'Retention Predictor',
  '/planner': 'Revision Planner',
  '/quiz': 'AI Quiz Generator',
  '/analytics': 'Learning Analytics',
  '/reports': 'Performance Reports',
  '/profile': 'Profile & Settings',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, firebaseUser, signOut } = useAuth();
  const { revisionTasks, stats } = useData();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const urgentTasks = useMemo(() => {
    return revisionTasks
      .filter((t) => {
        if (t.status !== 'pending') return false;
        const rel = formatRelativeDueDate(t.dueDate);
        return rel.isOverdue || rel.isToday;
      })
      .slice(0, 6);
  }, [revisionTasks]);

  const pageTitle = ROUTE_TITLES[location.pathname] || 'Smart Learn';
  const displayName = profile?.displayName || firebaseUser?.displayName || 'Student';
  const avatarSrc =
    profile?.photoURL ||
    firebaseUser?.photoURL ||
    '/src/assets/images/avatar_student_default_1798003222228.jpg';

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-6 h-16 flex items-center border-b border-slate-100">
          <Link
            to="/dashboard"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            Smart Learn
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
              {to === '/planner' && stats.overdueTasksCount + stats.dueTodayCount > 0 && (
                <span className="ml-auto font-mono text-xs tabular-nums text-rose-700 font-medium">
                  {stats.overdueTasksCount + stats.dueTodayCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] bg-white h-full flex flex-col border-r border-slate-200 z-50">
            <div className="px-5 h-16 flex items-center justify-between border-b border-slate-100">
              <Link
                to="/dashboard"
                onClick={() => setMobileNavOpen(false)}
                className="text-lg font-bold tracking-tight text-slate-900"
              >
                Smart Learn
              </Link>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Real Revision Reminder Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                aria-label="Revision reminders"
              >
                <Bell className="w-4 h-4" />
                {urgentTasks.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-600" />
                )}
              </button>
              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-sm z-30 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900">
                        Revision reminders
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {urgentTasks.length} due
                      </span>
                    </div>
                    {urgentTasks.length === 0 ? (
                      <div className="px-4 py-6 text-center text-sm text-slate-500">
                        All scheduled revisions are up to date.
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                        {urgentTasks.map((task) => {
                          const rel = formatRelativeDueDate(task.dueDate);
                          return (
                            <li key={task.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  navigate('/planner');
                                }}
                                className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors"
                              >
                                <p className="text-sm font-medium text-slate-900 truncate">
                                  {task.topicTitle}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                                  <span className={rel.isOverdue ? 'text-rose-700 font-medium' : 'text-amber-700 font-medium'}>
                                    {rel.label}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{task.subjectName}</span>
                                </p>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70">
                      <Link
                        to="/planner"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs font-medium text-blue-700 hover:text-blue-800"
                      >
                        Open revision planner
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </div>

            <Link
              to="/profile"
              className="flex items-center gap-2.5 pl-2 pr-1 py-1 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <img
                src={avatarSrc}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-slate-200 bg-slate-100"
              />
              <span className="hidden sm:inline text-sm font-medium text-slate-800 max-w-[140px] truncate">
                {displayName}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
