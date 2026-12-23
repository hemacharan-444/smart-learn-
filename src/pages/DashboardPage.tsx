import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import {
  completeRevisionTask,
  dismissRecommendation,
  loadSampleCurriculum,
  saveRecommendations,
} from '../lib/db';
import { formatRelativeDueDate, getRiskLabel } from '../lib/retentionModel';
import { formatUserFriendlyDbError } from '../lib/firebase';

export function DashboardPage() {
  const { firebaseUser, profile } = useAuth();
  const {
    topics,
    studySessions,
    revisionTasks,
    quizAttempts,
    recommendations,
    loading,
    error,
    stats,
    refreshAll,
    notify,
  } = useData();
  const navigate = useNavigate();

  const [seeding, setSeeding] = useState(false);
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);
  const [generatingAdvice, setGeneratingAdvice] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);

  const urgentTopics = useMemo(() => {
    return topics.filter((t) => t.riskCategory === 'High' || t.riskCategory === 'Medium').slice(0, 5);
  }, [topics]);

  const upcomingTasks = useMemo(() => {
    return revisionTasks.filter((t) => t.status === 'pending').slice(0, 5);
  }, [revisionTasks]);

  const activeRecommendations = useMemo(() => {
    return recommendations.filter((r) => !r.dismissed).slice(0, 4);
  }, [recommendations]);

  const weeklyActivityData = useMemo(() => {
    const days: Array<{ key: string; label: string; minutes: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const minutes = studySessions
        .filter((s) => s.sessionDate === key)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      days.push({ key, label, minutes });
    }
    return days;
  }, [studySessions]);

  const recentActivity = useMemo(() => {
    return studySessions.slice(0, 5);
  }, [studySessions]);

  const handleSeedStarter = async () => {
    if (!firebaseUser) return;
    setSeeding(true);
    try {
      await loadSampleCurriculum(firebaseUser.uid, profile?.targetRetentionPercent ?? 75);
      await refreshAll();
      notify('Starter subjects and topics added. Explore your retention estimates.');
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleCompleteTask = async (taskId: string) => {
    if (!firebaseUser) return;
    const task = revisionTasks.find((t) => t.id === taskId);
    if (!task) return;
    const topic = topics.find((t) => t.id === task.topicId);
    setCompletingTaskId(taskId);
    try {
      await completeRevisionTask(firebaseUser.uid, task, topic, profile?.targetRetentionPercent ?? 75);
      await refreshAll();
      notify(`Completed revision for ${task.topicTitle}. Next review scheduled.`);
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setCompletingTaskId(null);
    }
  };

  const handleGenerateRecommendations = async () => {
    if (!firebaseUser) return;
    setGeneratingAdvice(true);
    setAdviceError(null);
    try {
      const response = await fetch('/api/ai/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          academicLevel: profile?.academicLevel ?? 'Undergraduate',
          studyGoalMinutesPerDay: profile?.studyGoalMinutesPerDay ?? 60,
          targetRetentionPercent: profile?.targetRetentionPercent ?? 75,
          overdueTasksCount: stats.overdueTasksCount,
          topics: topics.slice(0, 25).map((t) => ({
            id: t.id,
            title: t.title,
            subjectName: t.subjectName,
            difficulty: t.difficulty,
            retentionEstimate: t.retentionEstimate,
            riskCategory: t.riskCategory,
            daysSinceLastReview: Math.max(
              0,
              Math.round((Date.now() - new Date(`${t.lastRevisedAt}T00:00:00`).getTime()) / (1000 * 60 * 60 * 24))
            ),
            averageQuizScore: typeof t.averageQuizScore === 'number' ? t.averageQuizScore : null,
            revisionCount: t.revisionCount,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not generate study recommendations.');
      }
      if (Array.isArray(data.recommendations) && data.recommendations.length > 0) {
        await saveRecommendations(firebaseUser.uid, data.recommendations);
        await refreshAll();
        notify('Personalized study recommendations updated.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate recommendations.';
      setAdviceError(msg);
      notify(msg, 'error');
    } finally {
      setGeneratingAdvice(false);
    }
  };

  const handleDismissRec = async (recId: string) => {
    try {
      await dismissRecommendation(recId);
      await refreshAll();
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    }
  };

  if (loading && topics.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="lg:col-span-5 h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Welcome Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {(profile?.displayName || 'Student').split(' ')[0]}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Daily goal: <span className="font-mono tabular-nums">{stats.todayStudyMinutes}</span> /{' '}
            <span className="font-mono tabular-nums">{profile?.studyGoalMinutesPerDay ?? 60}</span> min logged today
            {stats.highRiskCount > 0 && (
              <>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="text-rose-700 font-medium">
                  {stats.highRiskCount} topic{stats.highRiskCount === 1 ? '' : 's'} at high forgetting risk
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/tracker"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add topic
          </Link>
          <Link
            to="/quiz"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Take AI quiz
          </Link>
        </div>
      </div>

      {/* Empty State for brand-new accounts */}
      {topics.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center">
          <h3 className="text-xl font-semibold text-slate-900 mb-2">
            Start tracking your study topics
          </h3>
          <p className="text-sm text-slate-600 max-w-lg mx-auto mb-6 leading-relaxed">
            Add your first subject and topic in the Study Tracker to generate live forgetting-curve estimates, or load a starter curriculum with realistic study dates to see every feature immediately.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/tracker"
              className="px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Log first subject &amp; topic
            </Link>
            <button
              type="button"
              onClick={handleSeedStarter}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-50 border border-violet-200 text-violet-800 text-sm font-medium hover:bg-violet-100 disabled:opacity-60 transition-colors"
            >
              {seeding && <Loader2 className="w-4 h-4 animate-spin" />}
              Load sample curriculum
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Estimated retention</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {topics.length > 0 ? `${stats.avgRetention}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            Model estimate across {stats.totalTopics} topic{stats.totalTopics === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Subjects &amp; topics</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {stats.totalSubjects} <span className="text-slate-300 font-normal">/</span> {stats.totalTopics}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {Math.round(stats.totalStudyMinutes / 60 * 10) / 10} total study hrs logged
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Average quiz score</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {stats.avgQuizScore !== null ? `${stats.avgQuizScore}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {quizAttempts.length} quiz attempt{quizAttempts.length === 1 ? '' : 's'} graded
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Due revisions</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {stats.overdueTasksCount + stats.dueTodayCount}
          </p>
          <p className="text-xs mt-1.5">
            {stats.overdueTasksCount > 0 ? (
              <span className="text-rose-700 font-medium">{stats.overdueTasksCount} overdue</span>
            ) : (
              <span className="text-emerald-700">No overdue tasks</span>
            )}
            <span className="text-slate-400"> · {stats.pendingRevisionsCount} scheduled</span>
          </p>
        </div>
      </div>

      {/* Middle Row: Topics Requiring Revision + Weekly Study Activity */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Topics requiring revision</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked lowest estimated retention first
              </p>
            </div>
            <Link
              to="/retention"
              className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              View curves <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {urgentTopics.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              {topics.length === 0
                ? 'No topics added yet.'
                : 'All tracked topics are currently above the 75% retention estimate threshold.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {urgentTopics.map((topic) => {
                const risk = getRiskLabel(topic.riskCategory);
                return (
                  <div
                    key={topic.id}
                    className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {topic.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>{topic.subjectName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{topic.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span className={risk.textColor + ' font-medium'}>{risk.text}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {topic.retentionEstimate}%
                        </p>
                        <p className="text-xs text-slate-500">est. recall</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/quiz?topicId=${topic.id}`)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors whitespace-nowrap"
                      >
                        Quiz
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Weekly study progress</h3>
              <p className="text-xs text-slate-500 mt-0.5">Minutes logged over the last 7 days</p>
            </div>
            <Link
              to="/analytics"
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Analytics
            </Link>
          </div>
          <div className="p-5 flex-1 min-h-[240px]">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={weeklyActivityData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [`${String(value)} min`, 'Study time']}
                />
                <Bar dataKey="minutes" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Upcoming Revisions + AI Study Recommendations + Recent Activity */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Upcoming revisions</h3>
            <Link to="/planner" className="text-xs font-medium text-blue-700 hover:text-blue-800">
              Planner
            </Link>
          </div>
          {upcomingTasks.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              No pending revision tasks scheduled.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcomingTasks.map((task) => {
                const rel = formatRelativeDueDate(task.dueDate);
                return (
                  <li key={task.id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{task.topicTitle}</p>
                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                        <span className={rel.isOverdue ? 'text-rose-700 font-medium' : rel.isToday ? 'text-amber-700 font-medium' : 'text-slate-600'}>
                          {rel.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{task.estimatedMinutes}m</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={completingTaskId === task.id}
                      onClick={() => handleCompleteTask(task.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors shrink-0"
                      title="Mark revision complete"
                    >
                      {completingTaskId === task.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">AI study recommendations</h3>
              <p className="text-xs text-slate-500 mt-0.5">Personalized from your real history</p>
            </div>
            <button
              type="button"
              onClick={handleGenerateRecommendations}
              disabled={generatingAdvice || topics.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 border border-violet-200 text-violet-800 text-xs font-medium hover:bg-violet-100 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {generatingAdvice ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Refresh advice
            </button>
          </div>
          {adviceError && (
            <div className="mx-6 mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {adviceError}
            </div>
          )}
          {activeRecommendations.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              Click <span className="font-medium text-slate-700">Refresh advice</span> to generate personalized revision strategies for your tracked topics.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {activeRecommendations.map((rec) => (
                <li key={rec.id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 mb-0.5">
                      <span
                        className={
                          rec.priority === 'High'
                            ? 'text-rose-700 font-medium'
                            : rec.priority === 'Medium'
                            ? 'text-amber-700 font-medium'
                            : 'text-emerald-700 font-medium'
                        }
                      >
                        {rec.priority} priority
                      </span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="capitalize">{rec.actionType}</span>
                    </p>
                    <p className="text-sm font-medium text-slate-900">{rec.title}</p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{rec.rationale}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDismissRec(rec.id)}
                    className="p-1 rounded text-slate-400 hover:text-slate-600 shrink-0"
                    aria-label="Dismiss recommendation"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-slate-100">
            <h3 className="text-base font-semibold text-slate-900">Recent activity</h3>
          </div>
          {recentActivity.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              Logged study and revision sessions appear here.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentActivity.map((session) => (
                <li key={session.id} className="px-6 py-3.5">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {session.topicTitle}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 capitalize">
                    {session.sessionType} · <span className="font-mono tabular-nums">{session.durationMinutes}m</span> · {session.sessionDate}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
