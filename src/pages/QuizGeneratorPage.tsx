import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquareText,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { saveQuizAttemptAndUpdateTopic } from '../lib/db';
import { formatUserFriendlyDbError } from '../lib/firebase';
import type { DifficultyLevel } from '../lib/retentionModel';
import type { QuizAttempt, QuizQuestion } from '../lib/types';

export function QuizGeneratorPage() {
  const { firebaseUser, profile } = useAuth();
  const { subjects, topics, quizAttempts, refreshAll, notify } = useData();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<'generate' | 'history'>('generate');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [questionCount, setQuestionCount] = useState<number>(5);

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<QuizAttempt | null>(null);

  const [deepDiveLoadingIdx, setDeepDiveLoadingIdx] = useState<number | null>(null);
  const [deepDiveNotes, setDeepDiveNotes] = useState<Record<number, string>>({});

  const filteredTopics = useMemo(() => {
    if (selectedSubjectId === 'all') return topics;
    return topics.filter((t) => t.subjectId === selectedSubjectId);
  }, [topics, selectedSubjectId]);

  useEffect(() => {
    const paramTopicId = searchParams.get('topicId');
    if (paramTopicId && topics.some((t) => t.id === paramTopicId)) {
      const target = topics.find((t) => t.id === paramTopicId)!;
      setSelectedSubjectId(target.subjectId);
      setSelectedTopicId(target.id);
      setDifficulty(target.difficulty);
    } else if (filteredTopics.length > 0 && !filteredTopics.some((t) => t.id === selectedTopicId)) {
      setSelectedTopicId(filteredTopics[0].id);
    }
  }, [searchParams, topics, filteredTopics, selectedTopicId]);

  const selectedTopic = useMemo(
    () => topics.find((t) => t.id === selectedTopicId) ?? null,
    [topics, selectedTopicId]
  );

  const handleGenerateQuiz = async () => {
    if (!selectedTopic) return;
    setGenerating(true);
    setGenError(null);
    setResult(null);
    setAnswers({});
    setDeepDiveNotes({});
    try {
      const response = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicTitle: selectedTopic.title,
          subjectName: selectedTopic.subjectName,
          difficulty,
          questionCount,
          notes: selectedTopic.notes || '',
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not generate quiz questions.');
      }
      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('No questions returned. Please try again.');
      }
      setQuestions(data.questions);
      notify(`Generated ${data.questions.length} ${difficulty} questions for ${selectedTopic.title}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate quiz.';
      setGenError(message);
      notify(message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!firebaseUser || !selectedTopic || questions.length === 0) return;
    const allAnswered = questions.every((_, idx) => typeof answers[idx] === 'number');
    if (!allAnswered) {
      notify('Please select an answer for every question before submitting.', 'info');
      return;
    }

    setSubmitting(true);
    try {
      const answerList = questions.map((_, idx) => answers[idx]);
      const saved = await saveQuizAttemptAndUpdateTopic(
        firebaseUser.uid,
        selectedTopic,
        difficulty,
        questions,
        answerList,
        profile?.targetRetentionPercent ?? 75
      );
      setResult(saved);
      await refreshAll();
      notify(
        `Quiz graded: ${saved.scorePercent}% (${saved.correctAnswers}/${saved.totalQuestions}). Retention updated.`
      );
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeepDive = async (qIdx: number, question: QuizQuestion, chosenIdx: number) => {
    if (!selectedTopic) return;
    setDeepDiveLoadingIdx(qIdx);
    try {
      const res = await fetch('/api/ai/explain-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicTitle: selectedTopic.title,
          subjectName: selectedTopic.subjectName,
          question: question.question,
          selectedOption: question.options[chosenIdx] ?? '',
          correctOption: question.options[question.correctIndex] ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load extra explanation.');
      setDeepDiveNotes((prev) => ({ ...prev, [qIdx]: data.explanation }));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Explanation unavailable.', 'error');
    } finally {
      setDeepDiveLoadingIdx(null);
    }
  };

  const resetQuiz = () => {
    setQuestions([]);
    setAnswers({});
    setResult(null);
    setGenError(null);
    setDeepDiveNotes({});
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">AI Quiz Generator</h2>
          <p className="text-sm text-slate-600 mt-1">
            Generate topic-specific multiple-choice assessments. Scores automatically calibrate your retention schedule.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('generate')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'generate' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            New quiz
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            History ({quizAttempts.length})
          </button>
        </div>
      </div>

      {activeTab === 'history' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {quizAttempts.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-slate-500">
              Completed quizzes will appear here with score summaries.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Topic</th>
                    <th className="py-3 px-4">Difficulty</th>
                    <th className="py-3 px-4 text-right">Correct</th>
                    <th className="py-3 px-4 text-right">Score</th>
                    <th className="py-3 px-5 text-right">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quizAttempts.map((attempt) => (
                    <tr key={attempt.id}>
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-slate-900">{attempt.topicTitle}</p>
                        <p className="text-xs text-slate-500">{attempt.subjectName}</p>
                      </td>
                      <td className="py-3.5 px-4 capitalize text-slate-700">{attempt.difficulty}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {attempt.correctAnswers}/{attempt.totalQuestions}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {attempt.scorePercent}%
                      </td>
                      <td className="py-3.5 px-5 text-right text-xs font-medium">
                        {attempt.scorePercent >= 75 ? (
                          <span className="text-emerald-700">Strong recall</span>
                        ) : attempt.scorePercent >= 50 ? (
                          <span className="text-amber-700">Needs review</span>
                        ) : (
                          <span className="text-rose-700">Urgent review queued</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : topics.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <h3 className="text-lg font-semibold text-slate-900 mb-2">Add a topic first</h3>
          <p className="text-sm text-slate-600 mb-6">
            Create a subject and topic in the Study Tracker so quizzes can tailor questions to your notes and update your retention curve.
          </p>
          <Link
            to="/tracker"
            className="inline-flex px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            Open Study Tracker
          </Link>
        </div>
      ) : questions.length === 0 ? (
        /* Configuration Panel */
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-2xl">
          <h3 className="text-lg font-semibold text-slate-900 mb-5">Configure quiz</h3>

          {genError && (
            <div className="mb-5 p-4 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{genError}</span>
            </div>
          )}

          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject</label>
                <select
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="all">All subjects</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Topic</label>
                <select
                  value={selectedTopicId}
                  onChange={(e) => setSelectedTopicId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  {filteredTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.retentionEstimate}% est.)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="easy">Easy (fundamentals)</option>
                  <option value="medium">Medium (applied concepts)</option>
                  <option value="hard">Hard (deep analysis)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Number of questions</label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm bg-white font-mono tabular-nums"
                >
                  <option value={3}>3 questions</option>
                  <option value={5}>5 questions</option>
                  <option value={8}>8 questions</option>
                  <option value={10}>10 questions</option>
                </select>
              </div>
            </div>

            {selectedTopic?.notes && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <span className="font-medium text-slate-800">Using your topic notes:</span>{' '}
                {selectedTopic.notes.slice(0, 180)}
                {selectedTopic.notes.length > 180 ? '...' : ''}
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateQuiz}
              disabled={generating || !selectedTopic}
              className="mt-2 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              {generating && <Loader2 className="w-4 h-4 animate-spin" />}
              {generating ? 'Generating questions...' : 'Generate AI quiz'}
            </button>
          </div>
        </div>
      ) : (
        /* Interactive Quiz & Results */
        <div className="space-y-5 max-w-3xl">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">
                {selectedTopic?.subjectName} · <span className="capitalize">{difficulty}</span>
              </p>
              <h3 className="text-lg font-semibold text-slate-900">{selectedTopic?.title}</h3>
            </div>
            <button
              type="button"
              onClick={resetQuiz}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 self-start"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New quiz
            </button>
          </div>

          {result && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Evaluation saved</p>
                <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-1">
                  {result.scorePercent}%
                </p>
                <p className="text-sm text-slate-600 mt-1">
                  {result.correctAnswers} of {result.totalQuestions} correct.{' '}
                  {result.scorePercent < 65
                    ? 'A high-priority revision task was added for today.'
                    : 'Your topic stability and next revision date were updated.'}
                </p>
              </div>
              <Link
                to="/retention"
                className="px-4 py-2 rounded-lg bg-violet-50 border border-violet-200 text-violet-800 text-xs font-medium hover:bg-violet-100 whitespace-nowrap self-start sm:self-center"
              >
                Inspect updated curve
              </Link>
            </div>
          )}

          <div className="space-y-4">
            {questions.map((q, qIdx) => {
              const chosen = answers[qIdx];
              const isGraded = result !== null;
              const isCorrect = isGraded && chosen === q.correctIndex;
              return (
                <div key={qIdx} className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                      <span className="font-mono text-slate-400 mr-2 tabular-nums">
                        Q{qIdx + 1}.
                      </span>
                      {q.question}
                    </p>
                    {isGraded &&
                      (isCorrect ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                      ))}
                  </div>

                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const isSelected = chosen === optIdx;
                      const isRightOption = optIdx === q.correctIndex;

                      let btnStyle = 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50';
                      if (!isGraded && isSelected) {
                        btnStyle = 'border-blue-600 bg-blue-50 text-blue-900';
                      } else if (isGraded && isRightOption) {
                        btnStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                      } else if (isGraded && isSelected && !isRightOption) {
                        btnStyle = 'border-rose-400 bg-rose-50 text-rose-900';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={isGraded}
                          onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                          className={`w-full text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-start gap-3 ${btnStyle}`}
                        >
                          <span className="font-mono text-xs font-medium mt-0.5 shrink-0 opacity-70">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  {isGraded && (
                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                      <p className="text-xs text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">Explanation:</span>{' '}
                        {q.explanation}
                      </p>

                      {deepDiveNotes[qIdx] ? (
                        <div className="p-3 rounded-lg bg-violet-50 border border-violet-200 text-xs text-violet-950 leading-relaxed">
                          {deepDiveNotes[qIdx]}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={deepDiveLoadingIdx === qIdx}
                          onClick={() => handleDeepDive(qIdx, q, chosen)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 hover:text-violet-900"
                        >
                          {deepDiveLoadingIdx === qIdx ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <MessageSquareText className="w-3.5 h-3.5" />
                          )}
                          Explain with memory tip
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!result && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {Object.keys(answers).length} / {questions.length} answered
              </p>
              <button
                type="button"
                disabled={submitting || Object.keys(answers).length < questions.length}
                onClick={handleSubmitQuiz}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit &amp; grade quiz
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
