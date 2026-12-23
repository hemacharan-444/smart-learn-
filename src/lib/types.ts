import type { Timestamp } from 'firebase/firestore';
import type { DifficultyLevel, RiskCategory, TopicStatus } from './retentionModel';

export type AcademicLevel =
  | 'High School'
  | 'Undergraduate'
  | 'Postgraduate'
  | 'Self-Learner'
  | 'Professional';

export type AccentColor = 'blue' | 'violet' | 'indigo' | 'cyan' | 'slate';
export type SessionType = 'study' | 'revision' | 'quiz';
export type RevisionStatus = 'pending' | 'completed' | 'skipped';
export type RecommendationAction = 'revise' | 'quiz' | 'practice' | 'schedule';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  academicLevel: AcademicLevel;
  studyGoalMinutesPerDay: number;
  targetRetentionPercent: number;
  examDate?: string;
  bio?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface Subject {
  id: string;
  ownerId: string;
  name: string;
  code?: string;
  description?: string;
  accentColor: AccentColor;
  targetMastery: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Topic {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  title: string;
  notes?: string;
  difficulty: DifficultyLevel;
  status: TopicStatus;
  lastStudiedAt: string;
  lastRevisedAt: string;
  studyDurationMinutes: number;
  revisionCount: number;
  lastQuizScore?: number;
  averageQuizScore?: number;
  quizAttemptsCount: number;
  retentionEstimate: number;
  riskCategory: RiskCategory;
  stabilityDays: number;
  nextRevisionDueAt: string;
  retentionReason: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudySession {
  id: string;
  ownerId: string;
  subjectId: string;
  topicId: string;
  subjectName: string;
  topicTitle: string;
  sessionType: SessionType;
  durationMinutes: number;
  confidenceRating: number;
  notes?: string;
  sessionDate: string;
  createdAt?: Timestamp;
}

export interface RevisionTask {
  id: string;
  ownerId: string;
  subjectId: string;
  topicId: string;
  subjectName: string;
  topicTitle: string;
  dueDate: string;
  priority: RiskCategory;
  reason: string;
  estimatedMinutes: number;
  status: RevisionStatus;
  completedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  ownerId: string;
  subjectId: string;
  topicId: string;
  subjectName: string;
  topicTitle: string;
  difficulty: DifficultyLevel;
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  questions: QuizQuestion[];
  userAnswers: number[];
  createdAt?: Timestamp;
}

export interface StudyRecommendation {
  id: string;
  ownerId: string;
  title: string;
  rationale: string;
  actionType: RecommendationAction;
  priority: RiskCategory;
  targetTopicId?: string;
  targetTopicTitle?: string;
  dismissed: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RetentionSnapshot {
  id: string;
  ownerId: string;
  dateKey: string;
  avgRetention: number;
  topicsReviewed: number;
  quizAvg: number;
  studyMinutes: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const BLUEPRINT_LIMITS = {
  displayName: 120,
  email: 200,
  bio: 400,
  subjectName: 100,
  subjectCode: 24,
  subjectDescription: 400,
  topicTitle: 160,
  topicNotes: 1200,
  sessionNotes: 600,
  taskReason: 360,
  recTitle: 140,
  recRationale: 500,
} as const;
