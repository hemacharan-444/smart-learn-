import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarPlus, GraduationCap, Info, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { createRevisionTask } from '../lib/db';
import { formatUserFriendlyDbError } from '../lib/firebase';
import {
  calculateRetentionEstimate,
  getRiskLabel,
  getTodayDateKey,
  type RiskCategory,
} from '../lib/retentionModel';

export function RetentionPredictorPage() {
  const { firebaseUser, profile } = useAuth();
  const { topics, stats, refreshAll, notify } = useData();
  const navigate = useNavigate();

  const [riskFilter, setRiskFilter] = useState<'all' | RiskCategory>('all');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [scheduling, setScheduling] = useState(false);

  // Interactive "What-if" simulator overrides
  const [extraRevisions, setExtraRevisions] = useState(0);
  const [simulatedQuizScore, setSimulatedQuizScore] = useState<number>(80);
  const [useQuizSim, setUseQuizSim] = useState(false);

  const filteredTopics = useMemo(() => {
    if (riskFilter === 'all') return topics;
    return topics.filter((t) => t.riskCategory === riskFilter);
  }, [topics, riskFilter]);

  useEffect(() => {
    if (filteredTopics.length === 0) {
      setSelectedTopicId('');
      return;
    }
    if (!filteredTopics.some((t) => t.id === selectedTopicId)) {
      setSelectedTopicId(filteredTopics[0].id);
      setExtraRevisions(0);
      setUseQuizSim(false);
    }
  }, [filteredTopics, selectedTopicId]);

  const selectedTopic = useMemo(
    () => topics.find((t) => t.id === selectedTopicId) ?? null,
    [topics, selectedTopicId]
  );

  const targetThreshold = profile?.targetRetentionPercent ?? 75;

  const prediction = useMemo(() => {
    if (!selectedTopic) return null;
    return calculateRetentionEstimate({
      difficulty: selectedTopic.difficulty,
      lastStudiedAt: selectedTopic.lastStudiedAt,
      lastRevisedAt: selectedTopic.lastRevisedAt,
      studyDurationMinutes: selectedTopic.studyDurationMinutes,
      revisionCount: selectedTopic.revisionCount + extraRevisions,
      lastQuizScore: useQuizSim ? simulatedQuizScore : selectedTopic.lastQuizScore,
      averageQuizScore: useQuizSim ? simulatedQuizScore : selectedTopic.averageQuizScore,
      quizAttemptsCount: useQuizSim
        ? Math.max(1, selectedTopic.quizAttemptsCount)
        : selectedTopic.quizAttemptsCount,
      targetRetentionPercent: targetThreshold,
    });
  }, [selectedTopic, extraRevisions, useQuizSim, simulatedQuizScore, targetThreshold]);

  const handleScheduleRevision = async () => {
    if (!firebaseUser || !selectedTopic || !prediction) return;
    setScheduling(true);
    try {
      await createRevisionTask(firebaseUser.uid, {
        subjectId: selectedTopic.subjectId,
        subjectName: selectedTopic.subjectName,
        topicId: selectedTopic.id,
        topicTitle: selectedTopic.title,
        dueDate: getTodayDateKey(),
        priority: prediction.riskCategory,
        reason: prediction.retentionReason,
        estimatedMinutes: prediction.recommendedDurationMinutes,
      });
      await refreshAll();
      notify(`Scheduled revision for "${selectedTopic.title}" today.`);
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setScheduling(false);
    }
  };

  if (topics.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-xl font-semibold text-slate-900 mb-2">No topics to predict yet</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          Log your study topics and dates in the Study Tracker to inspect forgetting-curve estimates and schedule revisions.
        </p>
        <Link
          to="/tracker"
          className="inline-flex px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          Open Study Tracker
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Knowledge Retention Predictor
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Modified Ebbinghaus forgetting-curve and spaced-repetition stability model.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(['all', 'High', 'Medium', 'Low'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setRiskFilter(tier)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                riskFilter === tier
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tier === 'all' ? `All (${topics.length})` : `${tier} (${tier === 'High' ? stats.highRiskCount : tier === 'Medium' ? stats.mediumRiskCount : stats.lowRiskCount})`}
            </button>
          ))}
        </div>
      </div>

      {/* Explicit Estimate Disclaimer */}
      <div className="px-4 py-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-start gap-3 text-xs text-blue-900 leading-relaxed">
        <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        <p>
          <span className="font-semibold">Model transparency:</span> Retention percentages and forgetting curves shown below are mathematical estimates based on elapsed time, topic difficulty, study duration, revision count, and quiz performance. They are planning aids rather than direct measurements of human memory.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ranked Topic Selector */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Tracked topics</h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {filteredTopics.length} shown
            </span>
          </div>
          {filteredTopics.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No topics in the {riskFilter} risk tier.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {filteredTopics.map((topic) => {
                const risk = getRiskLabel(topic.riskCategory);
                const isActive = topic.id === selectedTopicId;
                return (
                  <li key={topic.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTopicId(topic.id);
                        setExtraRevisions(0);
                        setUseQuizSim(false);
                      }}
                      className={`w-full text-left px-5 py-3.5 transition-colors ${
                        isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {topic.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {topic.subjectName} · <span className="capitalize">{topic.difficulty}</span>
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                          {topic.retentionEstimate}%
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className={risk.textColor + ' font-medium'}>{risk.text}</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {topic.revisionCount} rev
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right: Interactive Forgetting Curve & Explanation */}
        <div className="lg:col-span-8 space-y-6">
          {selectedTopic && prediction && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">
                      {selectedTopic.subjectName} · <span className="capitalize">{selectedTopic.difficulty} difficulty</span> · Last reviewed {selectedTopic.lastRevisedAt}
                    </p>
                    <h3 className="text-xl font-bold text-slate-900">{selectedTopic.title}</h3>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleScheduleRevision}
                      disabled={scheduling}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                    >
                      {scheduling ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CalendarPlus className="w-3.5 h-3.5" />
                      )}
                      Schedule today
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/quiz?topicId=${selectedTopic.id}`)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      Quiz topic
                    </button>
                  </div>
                </div>

                {/* Key Estimate Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">Est. retention</p>
                    <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                      {prediction.retentionEstimate}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Risk category</p>
                    <p
                      className={`text-base font-semibold mt-2 ${
                        getRiskLabel(prediction.riskCategory).textColor
                      }`}
                    >
                      {prediction.riskCategory} risk
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Memory stability</p>
                    <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                      {prediction.stabilityDays}d
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Next review date</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-2.5">
                      {prediction.nextRevisionDueAt}
                    </p>
                  </div>
                </div>

                {/* Explanation */}
                <div className="pt-5">
                  <p className="text-xs font-semibold text-slate-900 mb-1">
                    Why this topic is classified as {prediction.riskCategory} risk
                  </p>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {prediction.retentionReason} Recommended review length:{' '}
                    <span className="font-mono tabular-nums text-slate-800">
                      {prediction.recommendedDurationMinutes} minutes
                    </span>
                    .
                  </p>
                </div>
              </div>

              {/* Dual-Curve Recharts Visualizer */}
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                  <div>
                    <h4 className="text-base font-semibold text-slate-900">
                      30-day forgetting curve projection
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Compare estimated decay with no further review vs. revising today
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-blue-600 inline-block" />
                      Current trajectory
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-violet-600 inline-block" />
                      After 1 revision
                    </span>
                  </div>
                </div>

                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={prediction.curvePoints}
                      margin={{ top: 10, right: 12, left: -20, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="currFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2563eb" stopOpacity={0.14} />
                          <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.12} />
                          <stop offset="95%" stopColor="#7c3aed" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                        formatter={(value: unknown, name: unknown) => [
                          `${String(value)}%`,
                          name === 'currentEstimate' ? 'Without review' : 'After revision today',
                        ]}
                      />
                      <ReferenceLine
                        y={targetThreshold}
                        stroke="#94a3b8"
                        strokeDasharray="4 4"
                        label={{
                          value: `Target ${targetThreshold}%`,
                          position: 'insideTopRight',
                          fill: '#475569',
                          fontSize: 11,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="afterRevisionEstimate"
                        stroke="#7c3aed"
                        strokeWidth={2}
                        fill="url(#revFill)"
                      />
                      <Area
                        type="monotone"
                        dataKey="currentEstimate"
                        stroke="#2563eb"
                        strokeWidth={2}
                        fill="url(#currFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {/* Interactive What-If Controls */}
                <div className="mt-6 pt-5 border-t border-slate-100 grid sm:grid-cols-2 gap-6">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-2">
                      <label htmlFor="sim-rev" className="font-medium text-slate-700">
                        Simulate extra revisions
                      </label>
                      <span className="font-mono text-slate-900 tabular-nums">
                        +{extraRevisions} revision{extraRevisions === 1 ? '' : 's'}
                      </span>
                    </div>
                    <input
                      id="sim-rev"
                      type="range"
                      min={0}
                      max={5}
                      step={1}
                      value={extraRevisions}
                      onChange={(e) => setExtraRevisions(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-2">
                      <label htmlFor="sim-quiz" className="font-medium text-slate-700 flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={useQuizSim}
                          onChange={(e) => setUseQuizSim(e.target.checked)}
                          className="rounded accent-violet-600"
                        />
                        Simulate quiz score
                      </label>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {useQuizSim ? `${simulatedQuizScore}%` : 'Actual'}
                      </span>
                    </div>
                    <input
                      id="sim-quiz"
                      type="range"
                      min={20}
                      max={100}
                      step={5}
                      disabled={!useQuizSim}
                      value={simulatedQuizScore}
                      onChange={(e) => setSimulatedQuizScore(Number(e.target.value))}
                      className="w-full accent-violet-600 disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
