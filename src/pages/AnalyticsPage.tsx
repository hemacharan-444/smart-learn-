import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useData } from '../contexts/DataContext';

export function AnalyticsPage() {
  const { subjects, topics, studySessions, quizAttempts, snapshots, stats } = useData();

  const subjectPerfData = useMemo(() => {
    return subjects.map((subject) => {
      const sTopics = topics.filter((t) => t.subjectId === subject.id);
      const sQuizzes = quizAttempts.filter((q) => q.subjectId === subject.id);
      const avgRet = sTopics.length
        ? Math.round(sTopics.reduce((sum, t) => sum + t.retentionEstimate, 0) / sTopics.length)
        : 0;
      const avgQuiz = sQuizzes.length
        ? Math.round(sQuizzes.reduce((sum, q) => sum + q.scorePercent, 0) / sQuizzes.length)
        : 0;
      return {
        name: subject.name.length > 18 ? `${subject.name.slice(0, 16)}…` : subject.name,
        retention: avgRet,
        quizAvg: avgQuiz,
      };
    });
  }, [subjects, topics, quizAttempts]);

  const retentionTrendData = useMemo(() => {
    if (snapshots.length > 0) {
      return snapshots.slice(-14).map((s) => ({
        date: s.dateKey.slice(5),
        retention: s.avgRetention,
        studyMinutes: s.studyMinutes,
      }));
    }
    return [];
  }, [snapshots]);

  const quizTrendData = useMemo(() => {
    return [...quizAttempts]
      .reverse()
      .slice(-12)
      .map((q, idx) => ({
        attempt: `#${idx + 1}`,
        score: q.scorePercent,
        topic: q.topicTitle,
      }));
  }, [quizAttempts]);

  const riskPieData = useMemo(() => {
    return [
      { name: 'Low risk', value: stats.lowRiskCount, color: '#059669' },
      { name: 'Medium risk', value: stats.mediumRiskCount, color: '#d97706' },
      { name: 'High risk', value: stats.highRiskCount, color: '#e11d48' },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const monthlyStudyData = useMemo(() => {
    const map = new Map<string, number>();
    const now = new Date();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      map.set(key, 0);
    }
    for (const ses of studySessions) {
      if (map.has(ses.sessionDate)) {
        map.set(ses.sessionDate, (map.get(ses.sessionDate) || 0) + ses.durationMinutes);
      }
    }
    return Array.from(map.entries()).map(([key, minutes]) => ({
      date: key.slice(5),
      minutes,
    }));
  }, [studySessions]);

  const totalTasks = stats.completedRevisionsCount + stats.pendingRevisionsCount;
  const completionPct = totalTasks > 0 ? Math.round((stats.completedRevisionsCount / totalTasks) * 100) : 0;

  if (topics.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-xl font-semibold text-slate-900 mb-2">Analytics will populate as you study</h2>
        <p className="text-sm text-slate-600 mb-6">
          Add subjects, topics, and complete quizzes to view live retention trends and subject-wise comparisons.
        </p>
        <Link
          to="/tracker"
          className="inline-flex px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
        >
          Open Study Tracker
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Learning Analytics</h2>
        <p className="text-sm text-slate-600 mt-1">
          Interactive performance breakdown derived from your recorded study history and quiz evaluations.
        </p>
      </div>

      {/* Top Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Revision completion</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums mt-2">
            {completionPct}%
          </p>
          <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 rounded-full" style={{ width: `${completionPct}%` }} />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Avg. retention estimate</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums mt-2">
            {stats.avgRetention}%
          </p>
          <p className="text-xs text-slate-500 mt-2">Across {stats.totalTopics} topics</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Quiz accuracy</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums mt-2">
            {stats.avgQuizScore !== null ? `${stats.avgQuizScore}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-2">{quizAttempts.length} quizzes taken</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Cumulative study time</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums mt-2">
            {Math.round((stats.totalStudyMinutes / 60) * 10) / 10}h
          </p>
          <p className="text-xs text-slate-500 mt-2">{studySessions.length} sessions logged</p>
        </div>
      </div>

      {/* Row 1: Subject-wise Performance + Risk Tier Distribution */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900">Subject-wise performance</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Estimated retention vs. average quiz score by subject
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectPerfData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  formatter={(value: unknown, name: unknown) => [
                    `${String(value)}%`,
                    name === 'retention' ? 'Est. retention' : 'Quiz average',
                  ]}
                />
                <Bar dataKey="retention" fill="#2563eb" radius={[5, 5, 0, 0]} maxBarSize={30} />
                <Bar dataKey="quizAvg" fill="#7c3aed" radius={[5, 5, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h3 className="text-base font-semibold text-slate-900">Retention risk mix</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Current topic classification</p>
          <div className="flex-1 min-h-[200px]">
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={riskPieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {riskPieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 pt-3 border-t border-slate-100 text-xs">
            {riskPieData.map((d) => (
              <div key={d.name} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: d.color }} />
                  {d.name}
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Retention Trends + Quiz Score Improvement */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900">Retention trend snapshots</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Daily recorded average retention estimate
          </p>
          {retentionTrendData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500">
              Daily trend snapshots appear as you study across days.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={retentionTrendData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="retTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                  <Area type="monotone" dataKey="retention" stroke="#2563eb" strokeWidth={2} fill="url(#retTrendFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900">Quiz score progression</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">Scores across your most recent AI quizzes</p>
          {quizTrendData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500">
              Complete quizzes in the AI Quiz Generator to plot progress.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={quizTrendData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="attempt" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                    formatter={(value: unknown) => [`${String(value)}%`, 'Score']}
                  />
                  <Line type="monotone" dataKey="score" stroke="#7c3aed" strokeWidth={2.5} dot={{ r: 4, fill: '#7c3aed' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 14-day Study Activity */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-base font-semibold text-slate-900">14-day study activity</h3>
        <p className="text-xs text-slate-500 mt-0.5 mb-5">Daily study and revision minutes logged</p>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyStudyData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                formatter={(value: unknown) => [`${String(value)} min`, 'Study time']}
              />
              <Bar dataKey="minutes" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
