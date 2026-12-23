import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchQuizAttempts,
  fetchRecommendations,
  fetchRetentionSnapshots,
  fetchRevisionTasks,
  fetchStudySessions,
  fetchSubjects,
  fetchTopics,
  upsertTodaySnapshot,
} from '../lib/db';
import { formatUserFriendlyDbError } from '../lib/firebase';
import { calculateRetentionEstimate, formatRelativeDueDate, getTodayDateKey } from '../lib/retentionModel';
import type {
  QuizAttempt,
  RetentionSnapshot,
  RevisionTask,
  StudyRecommendation,
  StudySession,
  Subject,
  Topic,
} from '../lib/types';
import { useAuth } from './AuthContext';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface DataContextValue {
  subjects: Subject[];
  topics: Topic[];
  studySessions: StudySession[];
  revisionTasks: RevisionTask[];
  quizAttempts: QuizAttempt[];
  recommendations: StudyRecommendation[];
  snapshots: RetentionSnapshot[];
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  notify: (text: string, type?: ToastMessage['type']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  stats: {
    totalSubjects: number;
    totalTopics: number;
    avgRetention: number;
    avgQuizScore: number | null;
    highRiskCount: number;
    mediumRiskCount: number;
    lowRiskCount: number;
    overdueTasksCount: number;
    dueTodayCount: number;
    completedRevisionsCount: number;
    pendingRevisionsCount: number;
    totalStudyMinutes: number;
    todayStudyMinutes: number;
  };
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { firebaseUser, profile, authReady } = useAuth();
  const uid = firebaseUser?.uid;
  const targetRetention = profile?.targetRetentionPercent ?? 75;

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [revisionTasks, setRevisionTasks] = useState<RevisionTask[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [recommendations, setRecommendations] = useState<StudyRecommendation[]>([]);
  const [snapshots, setSnapshots] = useState<RetentionSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const snapshotSyncedRef = useRef<string>('');

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshAll = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      const [subjs, tops, sess, tasks, quizzes, recs, snaps] = await Promise.all([
        fetchSubjects(uid),
        fetchTopics(uid),
        fetchStudySessions(uid),
        fetchRevisionTasks(uid),
        fetchQuizAttempts(uid),
        fetchRecommendations(uid),
        fetchRetentionSnapshots(uid),
      ]);

      // Recompute live retention estimates in memory based on current time
      const liveTopics = tops
        .map((t) => {
          const est = calculateRetentionEstimate({
            difficulty: t.difficulty,
            lastStudiedAt: t.lastStudiedAt,
            lastRevisedAt: t.lastRevisedAt,
            studyDurationMinutes: t.studyDurationMinutes,
            revisionCount: t.revisionCount,
            lastQuizScore: t.lastQuizScore,
            averageQuizScore: t.averageQuizScore,
            quizAttemptsCount: t.quizAttemptsCount,
            targetRetentionPercent: targetRetention,
          });
          return {
            ...t,
            retentionEstimate: est.retentionEstimate,
            riskCategory: est.riskCategory,
            stabilityDays: est.stabilityDays,
            retentionReason: est.retentionReason,
          };
        })
        .sort((a, b) => a.retentionEstimate - b.retentionEstimate);

      setSubjects(subjs);
      setTopics(liveTopics);
      setStudySessions(sess);
      setRevisionTasks(tasks);
      setQuizAttempts(quizzes);
      setRecommendations(recs);
      setSnapshots(snaps);

      // Keep today's retention snapshot synced once per refresh if topics exist
      const todayKey = getTodayDateKey();
      const syncSignature = `${uid}_${todayKey}_${liveTopics.length}_${sess.length}_${quizzes.length}`;
      if (liveTopics.length > 0 && snapshotSyncedRef.current !== syncSignature) {
        snapshotSyncedRef.current = syncSignature;
        const avgRet = Math.round(
          liveTopics.reduce((sum, t) => sum + t.retentionEstimate, 0) / liveTopics.length
        );
        const avgQuiz = quizzes.length
          ? Math.round(quizzes.reduce((sum, q) => sum + q.scorePercent, 0) / quizzes.length)
          : 0;
        const todayMins = sess
          .filter((s) => s.sessionDate === todayKey)
          .reduce((sum, s) => sum + s.durationMinutes, 0);
        const todayRevCount = sess.filter(
          (s) => s.sessionDate === todayKey && s.sessionType === 'revision'
        ).length;
        const todaySnapshotId = `${uid.slice(0, 117)}_${todayKey}`;
        const todaySnapshotExists = snaps.some((s) => s.id === todaySnapshotId);
        void upsertTodaySnapshot(
          uid,
          {
            avgRetention: avgRet,
            topicsReviewed: todayRevCount,
            quizAvg: avgQuiz,
            studyMinutes: todayMins,
          },
          todaySnapshotExists
        ).catch((e) => console.warn('Snapshot sync skipped:', e));
      }
    } catch (err) {
      setError(formatUserFriendlyDbError(err));
    } finally {
      setLoading(false);
    }
  }, [uid, targetRetention]);

  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setSubjects([]);
      setTopics([]);
      setStudySessions([]);
      setRevisionTasks([]);
      setQuizAttempts([]);
      setRecommendations([]);
      setSnapshots([]);
      setError(null);
      return;
    }
    void refreshAll();
  }, [authReady, uid, refreshAll]);

  const stats = useMemo(() => {
    const today = getTodayDateKey();
    const avgRetention = topics.length
      ? Math.round(topics.reduce((sum, t) => sum + t.retentionEstimate, 0) / topics.length)
      : 0;
    const avgQuizScore = quizAttempts.length
      ? Math.round(quizAttempts.reduce((sum, q) => sum + q.scorePercent, 0) / quizAttempts.length)
      : null;

    let highRiskCount = 0;
    let mediumRiskCount = 0;
    let lowRiskCount = 0;
    for (const t of topics) {
      if (t.riskCategory === 'High') highRiskCount += 1;
      else if (t.riskCategory === 'Medium') mediumRiskCount += 1;
      else lowRiskCount += 1;
    }

    let overdueTasksCount = 0;
    let dueTodayCount = 0;
    let completedRevisionsCount = 0;
    let pendingRevisionsCount = 0;
    for (const task of revisionTasks) {
      if (task.status === 'completed') completedRevisionsCount += 1;
      else if (task.status === 'pending') {
        pendingRevisionsCount += 1;
        const rel = formatRelativeDueDate(task.dueDate);
        if (rel.isOverdue) overdueTasksCount += 1;
        else if (rel.isToday) dueTodayCount += 1;
      }
    }

    const totalStudyMinutes = topics.reduce((sum, t) => sum + t.studyDurationMinutes, 0);
    const todayStudyMinutes = studySessions
      .filter((s) => s.sessionDate === today)
      .reduce((sum, s) => sum + s.durationMinutes, 0);

    return {
      totalSubjects: subjects.length,
      totalTopics: topics.length,
      avgRetention,
      avgQuizScore,
      highRiskCount,
      mediumRiskCount,
      lowRiskCount,
      overdueTasksCount,
      dueTodayCount,
      completedRevisionsCount,
      pendingRevisionsCount,
      totalStudyMinutes,
      todayStudyMinutes,
    };
  }, [subjects, topics, studySessions, revisionTasks, quizAttempts]);

  return (
    <DataContext.Provider
      value={{
        subjects,
        topics,
        studySessions,
        revisionTasks,
        quizAttempts,
        recommendations,
        snapshots,
        loading,
        error,
        refreshAll,
        notify,
        toasts,
        dismissToast,
        stats,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
