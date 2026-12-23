import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  calculateRetentionEstimate,
  deriveTopicStatus,
  getTodayDateKey,
  type DifficultyLevel,
  type RiskCategory,
} from './retentionModel';
import {
  BLUEPRINT_LIMITS,
  type AccentColor,
  type AcademicLevel,
  type QuizAttempt,
  type QuizQuestion,
  type RecommendationAction,
  type RetentionSnapshot,
  type RevisionTask,
  type SessionType,
  type StudyRecommendation,
  type StudySession,
  type Subject,
  type Topic,
  type UserProfile,
} from './types';

function clip(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function makeId(prefix = ''): string {
  const ref = doc(collection(db, '_ids'));
  return prefix ? `${prefix}_${ref.id}`.slice(0, 120) : ref.id;
}

function toPastDateKey(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ------------------------------------------------------------
// Users
// ------------------------------------------------------------
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
}): Promise<UserProfile> {
  const existing = await getUserProfile(params.uid);
  if (existing) return existing;

  const path = `users/${params.uid}`;
  const cleanName = clip(params.displayName || params.email.split('@')[0] || 'Student', BLUEPRINT_LIMITS.displayName);
  const payload = {
    uid: params.uid,
    displayName: cleanName,
    email: clip(params.email, BLUEPRINT_LIMITS.email),
    ...(params.photoURL ? { photoURL: clip(params.photoURL, 500) } : {}),
    academicLevel: 'Undergraduate' as AcademicLevel,
    studyGoalMinutesPerDay: 60,
    targetRetentionPercent: 75,
    examDate: '',
    bio: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', params.uid), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    academicLevel: AcademicLevel;
    studyGoalMinutesPerDay: number;
    targetRetentionPercent: number;
    examDate?: string;
    bio?: string;
    photoURL?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clip(updates.displayName || 'Student', BLUEPRINT_LIMITS.displayName),
      academicLevel: updates.academicLevel,
      studyGoalMinutesPerDay: Math.max(5, Math.min(720, Math.round(updates.studyGoalMinutesPerDay))),
      targetRetentionPercent: Math.max(50, Math.min(100, Math.round(updates.targetRetentionPercent))),
      examDate: clip(updates.examDate, 32),
      bio: clip(updates.bio, BLUEPRINT_LIMITS.bio),
      ...(updates.photoURL !== undefined ? { photoURL: clip(updates.photoURL, 500) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ------------------------------------------------------------
// Read All User Workspace Data (bounded, owner-scoped queries)
// ------------------------------------------------------------
export async function fetchSubjects(uid: string): Promise<Subject[]> {
  try {
    const q = query(collection(db, 'subjects'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Subject).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subjects');
  }
}

export async function fetchTopics(uid: string): Promise<Topic[]> {
  try {
    const q = query(collection(db, 'topics'), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Topic)
      .sort((a, b) => a.retentionEstimate - b.retentionEstimate);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'topics');
  }
}

export async function fetchStudySessions(uid: string): Promise<StudySession[]> {
  try {
    const q = query(collection(db, 'studySessions'), where('ownerId', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as StudySession)
      .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'studySessions');
  }
}

export async function fetchRevisionTasks(uid: string): Promise<RevisionTask[]> {
  try {
    const q = query(collection(db, 'revisionTasks'), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RevisionTask)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'revisionTasks');
  }
}

export async function fetchQuizAttempts(uid: string): Promise<QuizAttempt[]> {
  try {
    const q = query(collection(db, 'quizAttempts'), where('ownerId', '==', uid), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as QuizAttempt)
      .sort((a, b) => {
        const at = a.createdAt?.toMillis?.() ?? 0;
        const bt = b.createdAt?.toMillis?.() ?? 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quizAttempts');
  }
}

export async function fetchRecommendations(uid: string): Promise<StudyRecommendation[]> {
  try {
    const q = query(collection(db, 'recommendations'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as StudyRecommendation)
      .sort((a, b) => {
        const at = a.createdAt?.toMillis?.() ?? 0;
        const bt = b.createdAt?.toMillis?.() ?? 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'recommendations');
  }
}

export async function fetchRetentionSnapshots(uid: string): Promise<RetentionSnapshot[]> {
  try {
    const q = query(collection(db, 'retentionSnapshots'), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RetentionSnapshot)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'retentionSnapshots');
  }
}

// ------------------------------------------------------------
// Subjects CRUD
// ------------------------------------------------------------
export async function createSubject(
  uid: string,
  input: {
    name: string;
    code?: string;
    description?: string;
    accentColor: AccentColor;
    targetMastery: number;
  }
): Promise<string> {
  const id = makeId('subj');
  const path = `subjects/${id}`;
  try {
    await setDoc(doc(db, 'subjects', id), {
      id,
      ownerId: uid,
      name: clip(input.name, BLUEPRINT_LIMITS.subjectName),
      code: clip(input.code, BLUEPRINT_LIMITS.subjectCode),
      description: clip(input.description, BLUEPRINT_LIMITS.subjectDescription),
      accentColor: input.accentColor,
      targetMastery: Math.max(50, Math.min(100, Math.round(input.targetMastery))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubject(
  subjectId: string,
  updates: {
    name: string;
    code?: string;
    description?: string;
    accentColor: AccentColor;
    targetMastery: number;
  }
): Promise<void> {
  const path = `subjects/${subjectId}`;
  try {
    await updateDoc(doc(db, 'subjects', subjectId), {
      name: clip(updates.name, BLUEPRINT_LIMITS.subjectName),
      code: clip(updates.code, BLUEPRINT_LIMITS.subjectCode),
      description: clip(updates.description, BLUEPRINT_LIMITS.subjectDescription),
      accentColor: updates.accentColor,
      targetMastery: Math.max(50, Math.min(100, Math.round(updates.targetMastery))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubjectCascade(uid: string, subjectId: string): Promise<void> {
  try {
    const [topicsSnap, sessionsSnap, tasksSnap, quizzesSnap] = await Promise.all([
      getDocs(query(collection(db, 'topics'), where('ownerId', '==', uid), where('subjectId', '==', subjectId), limit(150))),
      getDocs(query(collection(db, 'studySessions'), where('ownerId', '==', uid), where('subjectId', '==', subjectId), limit(150))),
      getDocs(query(collection(db, 'revisionTasks'), where('ownerId', '==', uid), where('subjectId', '==', subjectId), limit(150))),
      getDocs(query(collection(db, 'quizAttempts'), where('ownerId', '==', uid), where('subjectId', '==', subjectId), limit(100))),
    ]);

    const deletes: Array<Promise<void>> = [];
    for (const d of sessionsSnap.docs) deletes.push(deleteDoc(d.ref));
    for (const d of tasksSnap.docs) deletes.push(deleteDoc(d.ref));
    for (const d of quizzesSnap.docs) deletes.push(deleteDoc(d.ref));
    for (const d of topicsSnap.docs) deletes.push(deleteDoc(d.ref));
    await Promise.all(deletes);
    await deleteDoc(doc(db, 'subjects', subjectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

// ------------------------------------------------------------
// Topics CRUD
// ------------------------------------------------------------
export async function createTopic(
  uid: string,
  subject: Subject,
  input: {
    title: string;
    notes?: string;
    difficulty: DifficultyLevel;
    lastStudiedAt: string;
    studyDurationMinutes: number;
    revisionCount?: number;
  },
  targetRetentionPercent = 75
): Promise<string> {
  const id = makeId('top');
  const revCount = Math.max(0, Math.min(1000, Math.round(input.revisionCount ?? 0)));
  const lastStudied = clip(input.lastStudiedAt || getTodayDateKey(), 40);
  const estimate = calculateRetentionEstimate({
    difficulty: input.difficulty,
    lastStudiedAt: lastStudied,
    lastRevisedAt: lastStudied,
    studyDurationMinutes: input.studyDurationMinutes,
    revisionCount: revCount,
    quizAttemptsCount: 0,
    targetRetentionPercent,
  });

  const path = `topics/${id}`;
  try {
    await setDoc(doc(db, 'topics', id), {
      id,
      ownerId: uid,
      subjectId: subject.id,
      subjectName: clip(subject.name, BLUEPRINT_LIMITS.subjectName),
      title: clip(input.title, BLUEPRINT_LIMITS.topicTitle),
      notes: clip(input.notes, BLUEPRINT_LIMITS.topicNotes),
      difficulty: input.difficulty,
      status: deriveTopicStatus(estimate.retentionEstimate, revCount),
      lastStudiedAt: lastStudied,
      lastRevisedAt: lastStudied,
      studyDurationMinutes: Math.max(0, Math.min(100000, Math.round(input.studyDurationMinutes))),
      revisionCount: revCount,
      quizAttemptsCount: 0,
      retentionEstimate: estimate.retentionEstimate,
      riskCategory: estimate.riskCategory,
      stabilityDays: estimate.stabilityDays,
      nextRevisionDueAt: estimate.nextRevisionDueAt,
      retentionReason: clip(estimate.retentionReason, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Automatically create an initial personalized revision task
    await createRevisionTask(uid, {
      subjectId: subject.id,
      subjectName: subject.name,
      topicId: id,
      topicTitle: input.title,
      dueDate: estimate.nextRevisionDueAt,
      priority: estimate.riskCategory,
      reason: estimate.retentionReason,
      estimatedMinutes: estimate.recommendedDurationMinutes,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTopicDetails(
  topic: Topic,
  updates: {
    title: string;
    notes?: string;
    difficulty: DifficultyLevel;
    status: Topic['status'];
  },
  targetRetentionPercent = 75
): Promise<void> {
  const estimate = calculateRetentionEstimate({
    difficulty: updates.difficulty,
    lastStudiedAt: topic.lastStudiedAt,
    lastRevisedAt: topic.lastRevisedAt,
    studyDurationMinutes: topic.studyDurationMinutes,
    revisionCount: topic.revisionCount,
    lastQuizScore: topic.lastQuizScore,
    averageQuizScore: topic.averageQuizScore,
    quizAttemptsCount: topic.quizAttemptsCount,
    targetRetentionPercent,
  });

  const path = `topics/${topic.id}`;
  try {
    await updateDoc(doc(db, 'topics', topic.id), {
      title: clip(updates.title, BLUEPRINT_LIMITS.topicTitle),
      notes: clip(updates.notes, BLUEPRINT_LIMITS.topicNotes),
      difficulty: updates.difficulty,
      status: updates.status,
      retentionEstimate: estimate.retentionEstimate,
      riskCategory: estimate.riskCategory,
      stabilityDays: estimate.stabilityDays,
      nextRevisionDueAt: estimate.nextRevisionDueAt,
      retentionReason: clip(estimate.retentionReason, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTopicCascade(uid: string, topicId: string): Promise<void> {
  try {
    const [sessionsSnap, tasksSnap, quizzesSnap] = await Promise.all([
      getDocs(query(collection(db, 'studySessions'), where('ownerId', '==', uid), where('topicId', '==', topicId), limit(100))),
      getDocs(query(collection(db, 'revisionTasks'), where('ownerId', '==', uid), where('topicId', '==', topicId), limit(100))),
      getDocs(query(collection(db, 'quizAttempts'), where('ownerId', '==', uid), where('topicId', '==', topicId), limit(100))),
    ]);
    await Promise.all([
      ...sessionsSnap.docs.map((d) => deleteDoc(d.ref)),
      ...tasksSnap.docs.map((d) => deleteDoc(d.ref)),
      ...quizzesSnap.docs.map((d) => deleteDoc(d.ref)),
    ]);
    await deleteDoc(doc(db, 'topics', topicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `topics/${topicId}`);
  }
}

// ------------------------------------------------------------
// Study & Revision Sessions
// ------------------------------------------------------------
export async function logStudySession(
  uid: string,
  topic: Topic,
  input: {
    sessionType: SessionType;
    durationMinutes: number;
    confidenceRating: number;
    sessionDate: string;
    notes?: string;
  },
  targetRetentionPercent = 75
): Promise<string> {
  const id = makeId('ses');
  const sessionDate = clip(input.sessionDate || getTodayDateKey(), 40);
  const duration = Math.max(1, Math.min(720, Math.round(input.durationMinutes)));
  const confidence = Math.max(1, Math.min(5, Math.round(input.confidenceRating)));

  try {
    await setDoc(doc(db, 'studySessions', id), {
      id,
      ownerId: uid,
      subjectId: topic.subjectId,
      topicId: topic.id,
      subjectName: clip(topic.subjectName, BLUEPRINT_LIMITS.subjectName),
      topicTitle: clip(topic.title, BLUEPRINT_LIMITS.topicTitle),
      sessionType: input.sessionType,
      durationMinutes: duration,
      confidenceRating: confidence,
      notes: clip(input.notes, BLUEPRINT_LIMITS.sessionNotes),
      sessionDate,
      createdAt: serverTimestamp(),
    });

    const newRevCount = input.sessionType === 'revision' ? topic.revisionCount + 1 : topic.revisionCount;
    const newDuration = topic.studyDurationMinutes + duration;
    const newLastRevised = input.sessionType === 'revision' ? sessionDate : topic.lastRevisedAt;
    const newLastStudied = sessionDate >= topic.lastStudiedAt ? sessionDate : topic.lastStudiedAt;

    const estimate = calculateRetentionEstimate({
      difficulty: topic.difficulty,
      lastStudiedAt: newLastStudied,
      lastRevisedAt: newLastRevised,
      studyDurationMinutes: newDuration,
      revisionCount: newRevCount,
      lastQuizScore: topic.lastQuizScore,
      averageQuizScore: topic.averageQuizScore,
      quizAttemptsCount: topic.quizAttemptsCount,
      targetRetentionPercent,
    });

    await updateDoc(doc(db, 'topics', topic.id), {
      lastStudiedAt: newLastStudied,
      lastRevisedAt: newLastRevised,
      studyDurationMinutes: newDuration,
      revisionCount: newRevCount,
      status: deriveTopicStatus(estimate.retentionEstimate, newRevCount),
      retentionEstimate: estimate.retentionEstimate,
      riskCategory: estimate.riskCategory,
      stabilityDays: estimate.stabilityDays,
      nextRevisionDueAt: estimate.nextRevisionDueAt,
      retentionReason: clip(estimate.retentionReason, 400),
      updatedAt: serverTimestamp(),
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `studySessions/${id}`);
  }
}

// ------------------------------------------------------------
// Revision Tasks
// ------------------------------------------------------------
export async function createRevisionTask(
  uid: string,
  input: {
    subjectId: string;
    subjectName: string;
    topicId: string;
    topicTitle: string;
    dueDate: string;
    priority: RiskCategory;
    reason: string;
    estimatedMinutes: number;
  }
): Promise<string> {
  const id = makeId('rev');
  try {
    await setDoc(doc(db, 'revisionTasks', id), {
      id,
      ownerId: uid,
      subjectId: input.subjectId,
      topicId: input.topicId,
      subjectName: clip(input.subjectName, BLUEPRINT_LIMITS.subjectName),
      topicTitle: clip(input.topicTitle, BLUEPRINT_LIMITS.topicTitle),
      dueDate: clip(input.dueDate || getTodayDateKey(), 40),
      priority: input.priority,
      reason: clip(input.reason || 'Scheduled spaced-repetition review.', BLUEPRINT_LIMITS.taskReason),
      estimatedMinutes: Math.max(5, Math.min(240, Math.round(input.estimatedMinutes))),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `revisionTasks/${id}`);
  }
}

export async function completeRevisionTask(
  uid: string,
  task: RevisionTask,
  topic: Topic | undefined,
  targetRetentionPercent = 75
): Promise<void> {
  const today = getTodayDateKey();
  try {
    await updateDoc(doc(db, 'revisionTasks', task.id), {
      status: 'completed',
      completedAt: today,
      updatedAt: serverTimestamp(),
    });

    if (topic) {
      await logStudySession(
        uid,
        topic,
        {
          sessionType: 'revision',
          durationMinutes: task.estimatedMinutes,
          confidenceRating: 4,
          sessionDate: today,
          notes: `Completed scheduled revision: ${task.reason}`,
        },
        targetRetentionPercent
      );

      // Schedule next spaced-repetition follow-up task
      const updatedEstimate = calculateRetentionEstimate({
        difficulty: topic.difficulty,
        lastStudiedAt: today,
        lastRevisedAt: today,
        studyDurationMinutes: topic.studyDurationMinutes + task.estimatedMinutes,
        revisionCount: topic.revisionCount + 1,
        lastQuizScore: topic.lastQuizScore,
        averageQuizScore: topic.averageQuizScore,
        quizAttemptsCount: topic.quizAttemptsCount,
        targetRetentionPercent,
      });

      await createRevisionTask(uid, {
        subjectId: topic.subjectId,
        subjectName: topic.subjectName,
        topicId: topic.id,
        topicTitle: topic.title,
        dueDate: updatedEstimate.nextRevisionDueAt,
        priority: updatedEstimate.riskCategory,
        reason: `Next spaced-repetition check (${updatedEstimate.recommendedIntervalDays}-day interval after revision).`,
        estimatedMinutes: updatedEstimate.recommendedDurationMinutes,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `revisionTasks/${task.id}`);
  }
}

export async function skipRevisionTask(taskId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'revisionTasks', taskId), {
      status: 'skipped',
      completedAt: getTodayDateKey(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `revisionTasks/${taskId}`);
  }
}

export async function rescheduleRevisionTask(
  taskId: string,
  dueDate: string,
  priority: RiskCategory
): Promise<void> {
  try {
    await updateDoc(doc(db, 'revisionTasks', taskId), {
      dueDate: clip(dueDate, 40),
      priority,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `revisionTasks/${taskId}`);
  }
}

// ------------------------------------------------------------
// Quiz Attempts
// ------------------------------------------------------------
export async function saveQuizAttemptAndUpdateTopic(
  uid: string,
  topic: Topic,
  difficulty: DifficultyLevel,
  questions: QuizQuestion[],
  userAnswers: number[],
  targetRetentionPercent = 75
): Promise<QuizAttempt> {
  const id = makeId('quiz');
  const boundedQuestions = questions.slice(0, 15).map((q) => ({
    question: clip(q.question, 500),
    options: q.options.slice(0, 4).map((o) => clip(o, 240)),
    correctIndex: q.correctIndex,
    explanation: clip(q.explanation, 500),
  }));
  const boundedAnswers = userAnswers.slice(0, boundedQuestions.length).map((a) => Math.trunc(a));
  const correctAnswers = boundedQuestions.reduce(
    (sum, q, idx) => sum + (boundedAnswers[idx] === q.correctIndex ? 1 : 0),
    0
  );
  const scorePercent = Math.round((correctAnswers / boundedQuestions.length) * 100);
  const today = getTodayDateKey();

  try {
    await setDoc(doc(db, 'quizAttempts', id), {
      id,
      ownerId: uid,
      subjectId: topic.subjectId,
      topicId: topic.id,
      subjectName: clip(topic.subjectName, BLUEPRINT_LIMITS.subjectName),
      topicTitle: clip(topic.title, BLUEPRINT_LIMITS.topicTitle),
      difficulty,
      totalQuestions: boundedQuestions.length,
      correctAnswers,
      scorePercent,
      questions: boundedQuestions,
      userAnswers: boundedAnswers,
      createdAt: serverTimestamp(),
    });

    const newAttemptsCount = topic.quizAttemptsCount + 1;
    const prevAvg = typeof topic.averageQuizScore === 'number' ? topic.averageQuizScore : scorePercent;
    const newAvg = Math.round(((prevAvg * topic.quizAttemptsCount) + scorePercent) / newAttemptsCount);
    const newRevCount = scorePercent >= 70 ? topic.revisionCount + 1 : topic.revisionCount;
    const newLastRevised = scorePercent >= 70 ? today : topic.lastRevisedAt;
    const quizMinutes = Math.max(5, boundedQuestions.length * 2);

    const estimate = calculateRetentionEstimate({
      difficulty: topic.difficulty,
      lastStudiedAt: today,
      lastRevisedAt: newLastRevised,
      studyDurationMinutes: topic.studyDurationMinutes + quizMinutes,
      revisionCount: newRevCount,
      lastQuizScore: scorePercent,
      averageQuizScore: newAvg,
      quizAttemptsCount: newAttemptsCount,
      targetRetentionPercent,
    });

    await updateDoc(doc(db, 'topics', topic.id), {
      lastStudiedAt: today,
      lastRevisedAt: newLastRevised,
      studyDurationMinutes: topic.studyDurationMinutes + quizMinutes,
      revisionCount: newRevCount,
      lastQuizScore: scorePercent,
      averageQuizScore: newAvg,
      quizAttemptsCount: newAttemptsCount,
      status: deriveTopicStatus(estimate.retentionEstimate, newRevCount),
      retentionEstimate: estimate.retentionEstimate,
      riskCategory: estimate.riskCategory,
      stabilityDays: estimate.stabilityDays,
      nextRevisionDueAt: estimate.nextRevisionDueAt,
      retentionReason: clip(estimate.retentionReason, 400),
      updatedAt: serverTimestamp(),
    });

    // If low quiz score, automatically queue a high-priority revision task
    if (scorePercent < 65) {
      await createRevisionTask(uid, {
        subjectId: topic.subjectId,
        subjectName: topic.subjectName,
        topicId: topic.id,
        topicTitle: topic.title,
        dueDate: today,
        priority: 'High',
        reason: `Quiz score was ${scorePercent}%. Review missed concepts today to strengthen recall.`,
        estimatedMinutes: 25,
      });
    }

    return {
      id,
      ownerId: uid,
      subjectId: topic.subjectId,
      topicId: topic.id,
      subjectName: topic.subjectName,
      topicTitle: topic.title,
      difficulty,
      totalQuestions: boundedQuestions.length,
      correctAnswers,
      scorePercent,
      questions: boundedQuestions,
      userAnswers: boundedAnswers,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `quizAttempts/${id}`);
  }
}

// ------------------------------------------------------------
// AI Recommendations
// ------------------------------------------------------------
export async function saveRecommendations(
  uid: string,
  items: Array<{
    title: string;
    rationale: string;
    actionType: RecommendationAction;
    priority: RiskCategory;
    targetTopicId?: string;
    targetTopicTitle?: string;
  }>
): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 6)) {
      const id = makeId('rec');
      batch.set(doc(db, 'recommendations', id), {
        id,
        ownerId: uid,
        title: clip(item.title, BLUEPRINT_LIMITS.recTitle),
        rationale: clip(item.rationale, BLUEPRINT_LIMITS.recRationale),
        actionType: item.actionType,
        priority: item.priority,
        targetTopicId: clip(item.targetTopicId, 128),
        targetTopicTitle: clip(item.targetTopicTitle, BLUEPRINT_LIMITS.topicTitle),
        dismissed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'recommendations');
  }
}

export async function dismissRecommendation(recId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'recommendations', recId), {
      dismissed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `recommendations/${recId}`);
  }
}

// ------------------------------------------------------------
// Daily Retention Snapshot Upsert
// ------------------------------------------------------------
export async function upsertTodaySnapshot(
  uid: string,
  metrics: {
    avgRetention: number;
    topicsReviewed: number;
    quizAvg: number;
    studyMinutes: number;
  },
  alreadyExists?: boolean
): Promise<void> {
  const dateKey = getTodayDateKey();
  const id = `${uid.slice(0, 117)}_${dateKey}`;
  const path = `retentionSnapshots/${id}`;
  const ref = doc(db, 'retentionSnapshots', id);

  const bounded = {
    avgRetention: Math.max(0, Math.min(100, Math.round(metrics.avgRetention))),
    topicsReviewed: Math.max(0, Math.min(500, Math.round(metrics.topicsReviewed))),
    quizAvg: Math.max(0, Math.min(100, Math.round(metrics.quizAvg))),
    studyMinutes: Math.max(0, Math.min(1440, Math.round(metrics.studyMinutes))),
  };

  let exists = alreadyExists;
  if (exists === undefined) {
    try {
      const existingSnap = await getDoc(ref);
      exists = existingSnap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (exists) {
    try {
      await updateDoc(ref, {
        ...bounded,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        id,
        ownerId: uid,
        dateKey,
        ...bounded,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

// ------------------------------------------------------------
// Explicit User-Triggered Sample Curriculum Starter (<= 10 docs)
// ------------------------------------------------------------
export async function loadSampleCurriculum(uid: string, targetRetentionPercent = 75): Promise<void> {
  const subjDefs: Array<{ name: string; code: string; description: string; accentColor: AccentColor; targetMastery: number }> = [
    {
      name: 'Data Structures & Algorithms',
      code: 'CS-204',
      description: 'Core trees, graphs, sorting, and dynamic programming patterns.',
      accentColor: 'blue',
      targetMastery: 85,
    },
    {
      name: 'Machine Learning Foundations',
      code: 'ML-301',
      description: 'Supervised models, gradient descent, regularization, and evaluation metrics.',
      accentColor: 'violet',
      targetMastery: 80,
    },
    {
      name: 'Modern Web Engineering',
      code: 'WEB-210',
      description: 'JavaScript async model, React state patterns, and REST architecture.',
      accentColor: 'indigo',
      targetMastery: 85,
    },
  ];

  // Commit subjects first so ownsSubject() succeeds on subsequent topic creates
  const subjectBatch = writeBatch(db);
  const createdSubjects: Subject[] = [];
  for (const s of subjDefs) {
    const id = makeId('subj');
    subjectBatch.set(doc(db, 'subjects', id), {
      id,
      ownerId: uid,
      ...s,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createdSubjects.push({ id, ownerId: uid, ...s });
  }
  await subjectBatch.commit();

  const topicSpecs = [
    { subjIdx: 0, title: 'Dynamic Programming Memoization', difficulty: 'hard' as DifficultyLevel, daysAgo: 7, minutes: 55, revCount: 1, notes: 'Top-down vs bottom-up overlapping subproblems and state transitions.' },
    { subjIdx: 0, title: 'Binary Search Tree Balancing', difficulty: 'medium' as DifficultyLevel, daysAgo: 3, minutes: 40, revCount: 2, notes: 'AVL rotations, height balance factor, and O(log n) worst-case bounds.' },
    { subjIdx: 1, title: 'Gradient Descent & Learning Rates', difficulty: 'hard' as DifficultyLevel, daysAgo: 6, minutes: 50, revCount: 1, notes: 'Batch, stochastic, and mini-batch updates; vanishing/exploding gradients.' },
    { subjIdx: 1, title: 'Precision, Recall & F1 Evaluation', difficulty: 'easy' as DifficultyLevel, daysAgo: 1, minutes: 30, revCount: 3, notes: 'Confusion matrix tradeoffs on imbalanced classification datasets.' },
    { subjIdx: 2, title: 'JavaScript Event Loop & Promises', difficulty: 'medium' as DifficultyLevel, daysAgo: 5, minutes: 45, revCount: 1, notes: 'Call stack, microtask queue, macrotask queue, and async/await flow.' },
  ];

  // Commit topics second so ownsTopic() succeeds on revision task creates
  const topicBatch = writeBatch(db);
  const createdTopics: Topic[] = [];
  for (const spec of topicSpecs) {
    const subject = createdSubjects[spec.subjIdx];
    const id = makeId('top');
    const dateKey = toPastDateKey(spec.daysAgo);
    const est = calculateRetentionEstimate({
      difficulty: spec.difficulty,
      lastStudiedAt: dateKey,
      lastRevisedAt: dateKey,
      studyDurationMinutes: spec.minutes,
      revisionCount: spec.revCount,
      quizAttemptsCount: 0,
      targetRetentionPercent,
    });
    const topicObj = {
      id,
      ownerId: uid,
      subjectId: subject.id,
      subjectName: subject.name,
      title: spec.title,
      notes: spec.notes,
      difficulty: spec.difficulty,
      status: deriveTopicStatus(est.retentionEstimate, spec.revCount),
      lastStudiedAt: dateKey,
      lastRevisedAt: dateKey,
      studyDurationMinutes: spec.minutes,
      revisionCount: spec.revCount,
      quizAttemptsCount: 0,
      retentionEstimate: est.retentionEstimate,
      riskCategory: est.riskCategory,
      stabilityDays: est.stabilityDays,
      nextRevisionDueAt: est.nextRevisionDueAt,
      retentionReason: clip(est.retentionReason, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    topicBatch.set(doc(db, 'topics', id), topicObj);
    createdTopics.push({ ...topicObj, createdAt: undefined, updatedAt: undefined });
  }
  await topicBatch.commit();

  // Create 2 priority revision tasks (total = 10 docs)
  const taskBatch = writeBatch(db);
  for (const topic of createdTopics.filter((t) => t.riskCategory !== 'Low').slice(0, 2)) {
    const id = makeId('rev');
    taskBatch.set(doc(db, 'revisionTasks', id), {
      id,
      ownerId: uid,
      subjectId: topic.subjectId,
      topicId: topic.id,
      subjectName: topic.subjectName,
      topicTitle: topic.title,
      dueDate: topic.nextRevisionDueAt,
      priority: topic.riskCategory,
      reason: clip(topic.retentionReason, BLUEPRINT_LIMITS.taskReason),
      estimatedMinutes: 25,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await taskBatch.commit();
}
