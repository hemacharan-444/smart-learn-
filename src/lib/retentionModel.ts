export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type RiskCategory = 'High' | 'Medium' | 'Low';
export type TopicStatus = 'learning' | 'reviewing' | 'mastered';

export interface RetentionInput {
  difficulty: DifficultyLevel;
  lastRevisedAt: string;
  lastStudiedAt: string;
  studyDurationMinutes: number;
  revisionCount: number;
  lastQuizScore?: number;
  averageQuizScore?: number;
  quizAttemptsCount: number;
  targetRetentionPercent?: number;
}

export interface RetentionResult {
  retentionEstimate: number; // 0..100 integer estimate
  riskCategory: RiskCategory;
  stabilityDays: number;
  daysSinceLastReview: number;
  nextRevisionDueAt: string; // YYYY-MM-DD
  retentionReason: string;
  recommendedIntervalDays: number;
  recommendedDurationMinutes: number;
  confidenceFactor: number;
  curvePoints: Array<{
    day: number;
    label: string;
    currentEstimate: number;
    afterRevisionEstimate: number;
    targetThreshold: number;
  }>;
}

const BASE_STABILITY: Record<DifficultyLevel, number> = {
  easy: 5.5,
  medium: 3.2,
  hard: 1.9,
};

const BASE_DURATION_MINUTES: Record<DifficultyLevel, number> = {
  easy: 15,
  medium: 25,
  hard: 35,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(): string {
  return toDateKey(new Date());
}

export function parseDateSafe(dateStr: string): Date {
  if (!dateStr) return new Date();
  const normalized = dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function daysBetween(earlier: Date, later: Date): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.max(0, (later.getTime() - earlier.getTime()) / msPerDay);
}

/**
 * Estimates knowledge retention using a modified Ebbinghaus forgetting curve
 * combined with spaced-repetition stability scaling (SM-2 inspired).
 * Values are statistical estimates, not clinical memory measurements.
 */
export function calculateRetentionEstimate(
  input: RetentionInput,
  now: Date = new Date()
): RetentionResult {
  const targetThreshold = clamp(input.targetRetentionPercent ?? 75, 55, 95);
  const referenceDateStr = input.lastRevisedAt || input.lastStudiedAt || toDateKey(now);
  const referenceDate = parseDateSafe(referenceDateStr);
  const daysElapsed = daysBetween(referenceDate, now);

  const baseStability = BASE_STABILITY[input.difficulty] ?? 3.2;
  const revCount = Math.max(0, Math.min(input.revisionCount || 0, 20));
  const cappedRev = Math.min(revCount, 6);
  const revisionMultiplier = 1 + 0.65 * revCount + 0.12 * cappedRev * cappedRev;

  let quizMultiplier = 1.0;
  let scoreSignal: number | null = null;
  if (input.quizAttemptsCount > 0 && typeof input.averageQuizScore === 'number') {
    scoreSignal =
      typeof input.lastQuizScore === 'number'
        ? input.averageQuizScore * 0.6 + input.lastQuizScore * 0.4
        : input.averageQuizScore;
    quizMultiplier = 0.55 + 0.85 * clamp(scoreSignal / 100, 0, 1);
  }

  const durationMinutes = Math.max(0, input.studyDurationMinutes || 0);
  const durationMultiplier = clamp(0.88 + 0.004 * durationMinutes, 0.88, 1.35);

  const stabilityDays = Number(
    clamp(baseStability * revisionMultiplier * quizMultiplier * durationMultiplier, 0.6, 180).toFixed(2)
  );

  // R(t) = 100 * exp(-t / S)
  const rawRetention = 100 * Math.exp(-daysElapsed / stabilityDays);
  const retentionEstimate = Math.round(clamp(rawRetention, 5, 100));

  let riskCategory: RiskCategory = 'Low';
  if (retentionEstimate < 50) {
    riskCategory = 'High';
  } else if (retentionEstimate < 75) {
    riskCategory = 'Medium';
  }

  // Optimal interval until retention dips to targetThreshold
  const idealIntervalDays = Math.max(
    1,
    Math.min(90, Math.round(-stabilityDays * Math.log(targetThreshold / 100)))
  );

  let nextDueDate: Date;
  if (retentionEstimate < targetThreshold) {
    nextDueDate = new Date(now);
  } else {
    const remainingDays = Math.max(
      1,
      Math.round(idealIntervalDays - daysElapsed)
    );
    nextDueDate = new Date(now.getTime() + remainingDays * 24 * 60 * 60 * 1000);
  }

  const daysRounded = Math.round(daysElapsed);
  const reasonParts: string[] = [];

  if (riskCategory === 'High') {
    reasonParts.push(`Estimated below 50% after ${daysRounded} day${daysRounded === 1 ? '' : 's'} without review.`);
  } else if (riskCategory === 'Medium') {
    reasonParts.push(`Gradual decay detected (${daysRounded} day${daysRounded === 1 ? '' : 's'} since last session).`);
  } else {
    reasonParts.push(`Well reinforced with ${revCount} revision${revCount === 1 ? '' : 's'} completed.`);
  }

  if (input.difficulty === 'hard') {
    reasonParts.push('High difficulty accelerates decay rate.');
  } else if (input.difficulty === 'easy') {
    reasonParts.push('Lower difficulty slows forgetting curve.');
  }

  if (scoreSignal !== null) {
    const roundedScore = Math.round(scoreSignal);
    if (roundedScore < 65) {
      reasonParts.push(`Quiz average (${roundedScore}%) signals conceptual gaps.`);
    } else if (roundedScore >= 85) {
      reasonParts.push(`Strong quiz recall (${roundedScore}%) boosts memory stability.`);
    } else {
      reasonParts.push(`Quiz average (${roundedScore}%) supports moderate stability.`);
    }
  } else {
    reasonParts.push('Take a short quiz to calibrate this estimate.');
  }

  // Calculate projected stability after one more revision today
  const nextRevMultiplier = 1 + 0.65 * (revCount + 1) + 0.12 * Math.pow(Math.min(revCount + 1, 6), 2);
  const nextStabilityDays = clamp(
    baseStability * nextRevMultiplier * quizMultiplier * Math.min(1.35, durationMultiplier + 0.06),
    1.2,
    240
  );

  const sampleDays = [0, 1, 2, 3, 5, 7, 10, 14, 18, 21, 25, 30];
  const curvePoints = sampleDays.map((day) => ({
    day,
    label: day === 0 ? 'Today' : `Day ${day}`,
    currentEstimate: Math.round(clamp(100 * Math.exp(-(daysElapsed + day) / stabilityDays), 5, 100)),
    afterRevisionEstimate: Math.round(clamp(100 * Math.exp(-day / nextStabilityDays), 5, 100)),
    targetThreshold,
  }));

  const recommendedDurationMinutes =
    riskCategory === 'High'
      ? BASE_DURATION_MINUTES[input.difficulty] + 10
      : riskCategory === 'Medium'
      ? BASE_DURATION_MINUTES[input.difficulty]
      : Math.max(10, BASE_DURATION_MINUTES[input.difficulty] - 5);

  const confidenceFactor = clamp(
    Number((0.45 + Math.min(input.quizAttemptsCount, 4) * 0.1 + Math.min(revCount, 3) * 0.05).toFixed(2)),
    0.45,
    0.95
  );

  return {
    retentionEstimate,
    riskCategory,
    stabilityDays,
    daysSinceLastReview: Number(daysElapsed.toFixed(1)),
    nextRevisionDueAt: toDateKey(nextDueDate),
    retentionReason: reasonParts.join(' '),
    recommendedIntervalDays: idealIntervalDays,
    recommendedDurationMinutes,
    confidenceFactor,
    curvePoints,
  };
}

export function deriveTopicStatus(retentionEstimate: number, revisionCount: number): TopicStatus {
  if (retentionEstimate >= 82 && revisionCount >= 2) return 'mastered';
  if (revisionCount >= 1) return 'reviewing';
  return 'learning';
}

export function formatRelativeDueDate(dueDateStr: string): {
  label: string;
  isOverdue: boolean;
  isToday: boolean;
  daysDiff: number;
} {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = parseDateSafe(dueDateStr);
  due.setHours(0, 0, 0, 0);
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      label: `${Math.abs(diffDays)}d overdue`,
      isOverdue: true,
      isToday: false,
      daysDiff: diffDays,
    };
  }
  if (diffDays === 0) {
    return { label: 'Due today', isOverdue: false, isToday: true, daysDiff: 0 };
  }
  if (diffDays === 1) {
    return { label: 'Tomorrow', isOverdue: false, isToday: false, daysDiff: 1 };
  }
  return { label: `In ${diffDays} days`, isOverdue: false, isToday: false, daysDiff: diffDays };
}

export function getRiskLabel(risk: RiskCategory): {
  text: string;
  textColor: string;
  dotColor: string;
  bgSubtle: string;
} {
  switch (risk) {
    case 'High':
      return {
        text: 'High risk',
        textColor: 'text-rose-700',
        dotColor: 'bg-rose-600',
        bgSubtle: 'bg-rose-50 border-rose-200',
      };
    case 'Medium':
      return {
        text: 'Medium risk',
        textColor: 'text-amber-700',
        dotColor: 'bg-amber-600',
        bgSubtle: 'bg-amber-50 border-amber-200',
      };
    default:
      return {
        text: 'Low risk',
        textColor: 'text-emerald-700',
        dotColor: 'bg-emerald-600',
        bgSubtle: 'bg-emerald-50 border-emerald-200',
      };
  }
}
