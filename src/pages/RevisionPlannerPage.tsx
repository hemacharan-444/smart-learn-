import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarPlus,
  CheckCircle2,
  Loader2,
  RefreshCw,
  SkipForward,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import {
  completeRevisionTask,
  createRevisionTask,
  rescheduleRevisionTask,
  skipRevisionTask,
} from '../lib/db';
import { formatUserFriendlyDbError } from '../lib/firebase';
import { formatRelativeDueDate, getTodayDateKey, type RiskCategory } from '../lib/retentionModel';
import type { RevisionTask } from '../lib/types';

type FilterTab = 'overdue_today' | 'upcoming' | 'completed' | 'all';

export function RevisionPlannerPage() {
  const { firebaseUser, profile } = useAuth();
  const { topics, revisionTasks, stats, refreshAll, notify } = useData();
  const navigate = useNavigate();

  const [tab, setTab] = useState<FilterTab>('overdue_today');
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [syncingPlan, setSyncingPlan] = useState(false);

  const [manualTopicId, setManualTopicId] = useState('');
  const [manualDueDate, setManualDueDate] = useState(getTodayDateKey());
  const [manualMinutes, setManualMinutes] = useState(25);
  const [addingManual, setAddingManual] = useState(false);

  const filteredTasks = useMemo(() => {
    const list = revisionTasks.filter((task) => {
      if (tab === 'all') return true;
      if (tab === 'completed') return task.status === 'completed' || task.status === 'skipped';
      if (task.status !== 'pending') return false;
      const rel = formatRelativeDueDate(task.dueDate);
      if (tab === 'overdue_today') return rel.isOverdue || rel.isToday;
      return !rel.isOverdue && !rel.isToday;
    });

    const priorityRank: Record<RiskCategory, number> = { High: 0, Medium: 1, Low: 2 };
    return [...list].sort((a, b) => {
      const dateCmp = a.dueDate.localeCompare(b.dueDate);
      if (dateCmp !== 0) return dateCmp;
      return priorityRank[a.priority] - priorityRank[b.priority];
    });
  }, [revisionTasks, tab]);

  const weeklyPlan = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today.getTime() + i * 24 * 60 * 60 * 1000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const tasks = revisionTasks.filter((t) => t.status === 'pending' && t.dueDate === key);
      const totalMins = tasks.reduce((s, t) => s + t.estimatedMinutes, 0);
      return {
        key,
        dayName: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: d.getDate(),
        count: tasks.length,
        totalMins,
      };
    });
  }, [revisionTasks]);

  const handleComplete = async (task: RevisionTask) => {
    if (!firebaseUser) return;
    setBusyTaskId(task.id);
    const topic = topics.find((t) => t.id === task.topicId);
    try {
      await completeRevisionTask(firebaseUser.uid, task, topic, profile?.targetRetentionPercent ?? 75);
      await refreshAll();
      notify(`Marked "${task.topicTitle}" reviewed and scheduled next interval.`);
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleSkip = async (task: RevisionTask) => {
    setBusyTaskId(task.id);
    try {
      await skipRevisionTask(task.id);
      await refreshAll();
      notify(`Skipped revision for "${task.topicTitle}".`, 'info');
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleReschedule = async (task: RevisionTask, newDate: string) => {
    if (!newDate) return;
    setBusyTaskId(task.id);
    try {
      await rescheduleRevisionTask(task.id, newDate, task.priority);
      await refreshAll();
      notify(`Rescheduled "${task.topicTitle}" to ${newDate}.`);
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleSyncFromRisks = async () => {
    if (!firebaseUser) return;
    setSyncingPlan(true);
    try {
      const pendingTopicIds = new Set(
        revisionTasks.filter((t) => t.status === 'pending').map((t) => t.topicId)
      );
      const candidates = topics.filter(
        (t) => !pendingTopicIds.has(t.id) && (t.riskCategory === 'High' || t.riskCategory === 'Medium')
      );
      if (candidates.length === 0) {
        notify('All High and Medium risk topics already have pending revision tasks.', 'info');
        return;
      }
      for (const topic of candidates.slice(0, 6)) {
        await createRevisionTask(firebaseUser.uid, {
          subjectId: topic.subjectId,
          subjectName: topic.subjectName,
          topicId: topic.id,
          topicTitle: topic.title,
          dueDate: topic.riskCategory === 'High' ? getTodayDateKey() : topic.nextRevisionDueAt,
          priority: topic.riskCategory,
          reason: topic.retentionReason,
          estimatedMinutes: topic.riskCategory === 'High' ? 30 : 20,
        });
      }
      await refreshAll();
      notify(`Added ${Math.min(candidates.length, 6)} priority revision task(s) from retention risks.`);
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setSyncingPlan(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const topic = topics.find((t) => t.id === (manualTopicId || topics[0]?.id));
    if (!topic) return;
    setAddingManual(true);
    try {
      await createRevisionTask(firebaseUser.uid, {
        subjectId: topic.subjectId,
        subjectName: topic.subjectName,
        topicId: topic.id,
        topicTitle: topic.title,
        dueDate: manualDueDate,
        priority: topic.riskCategory,
        reason: `Manually scheduled review (${topic.retentionEstimate}% estimated recall).`,
        estimatedMinutes: manualMinutes,
      });
      await refreshAll();
      notify(`Scheduled "${topic.title}" for ${manualDueDate}.`);
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setAddingManual(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Personalized Revision Planner
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Prioritized spaced-repetition queue updated automatically from study sessions and quiz scores.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncFromRisks}
          disabled={syncingPlan || topics.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          {syncingPlan ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Generate from risk tiers
        </button>
      </div>

      {/* 7-Day Schedule Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-900">Next 7 days load</h3>
          <p className="text-xs text-slate-500">
            <span className="text-rose-700 font-medium font-mono tabular-nums">{stats.overdueTasksCount}</span> overdue ·{' '}
            <span className="font-mono tabular-nums">{stats.completedRevisionsCount}</span> completed total
          </p>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {weeklyPlan.map((day) => (
            <div
              key={day.key}
              className={`rounded-lg border p-3 text-center ${
                day.count > 0 ? 'border-blue-200 bg-blue-50/50' : 'border-slate-100 bg-slate-50/60'
              }`}
            >
              <p className="text-xs font-medium text-slate-600">{day.dayName}</p>
              <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                {day.dayNum}
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums truncate">
                {day.count > 0 ? `${day.count} · ${day.totalMins}m` : '—'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Schedule Form */}
      {topics.length > 0 && (
        <form
          onSubmit={handleAddManual}
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-end gap-4"
        >
          <div className="flex-1 min-w-0">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Topic</label>
            <select
              value={manualTopicId || topics[0]?.id || ''}
              onChange={(e) => setManualTopicId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.retentionEstimate}% est.)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Due date</label>
            <input
              type="date"
              value={manualDueDate}
              onChange={(e) => setManualDueDate(e.target.value)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Est. minutes</label>
            <input
              type="number"
              min={5}
              max={180}
              value={manualMinutes}
              onChange={(e) => setManualMinutes(Number(e.target.value))}
              className="w-24 px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={addingManual}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            {addingManual ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />}
            Schedule task
          </button>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start w-fit">
        {(
          [
            ['overdue_today', `Today & overdue (${stats.overdueTasksCount + stats.dueTodayCount})`],
            ['upcoming', 'Upcoming'],
            ['completed', `Completed (${stats.completedRevisionsCount})`],
            ['all', `All (${revisionTasks.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tasks List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm text-slate-500 mb-3">
              {topics.length === 0
                ? 'Add topics in the Study Tracker to build your revision queue.'
                : 'No revision tasks in this view.'}
            </p>
            {topics.length === 0 && (
              <Link to="/tracker" className="text-sm font-medium text-blue-700 hover:underline">
                Go to Study Tracker
              </Link>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredTasks.map((task) => {
              const rel = formatRelativeDueDate(task.dueDate);
              const isPending = task.status === 'pending';
              const isBusy = busyTaskId === task.id;
              return (
                <li
                  key={task.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                      <span
                        className={
                          task.priority === 'High'
                            ? 'text-rose-700 font-semibold'
                            : task.priority === 'Medium'
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700 font-semibold'
                        }
                      >
                        {task.priority} priority
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-600">{task.subjectName}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {task.estimatedMinutes} min
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span
                        className={
                          !isPending
                            ? 'text-slate-500 capitalize'
                            : rel.isOverdue
                            ? 'text-rose-700 font-medium'
                            : rel.isToday
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-600'
                        }
                      >
                        {isPending ? `${rel.label} (${task.dueDate})` : `${task.status} ${task.completedAt || ''}`}
                      </span>
                    </div>
                    <h4 className="text-base font-semibold text-slate-900">{task.topicTitle}</h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{task.reason}</p>
                  </div>

                  {isPending && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <input
                        type="date"
                        defaultValue={task.dueDate}
                        aria-label={`Reschedule ${task.topicTitle}`}
                        onChange={(e) => handleReschedule(task, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => navigate(`/quiz?topicId=${task.topicId}`)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Quiz
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSkip(task)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100"
                        title="Skip task"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Skip
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleComplete(task)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Mark complete
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
