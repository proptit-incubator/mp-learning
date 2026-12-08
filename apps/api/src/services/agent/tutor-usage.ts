import { STUDENT_TUTOR_APPROACHING_THRESHOLD, type AiTutorSettings } from '@cio/ai-assistant/tutor-config';
import {
  getCapStatusSummary,
  getLearnerCapEvents,
  getLearnerCourseBreakdown,
  getLearnerDailyUsage,
  getLearnerLeaderboard,
  getMonthlyTutorCount,
  getTutorCountInRange,
  incrementMonthlyTutorCount,
  markMonthlyTutorCapHit,
  recordCapEvent
} from '@cio/db/queries/agent';

import { AppError } from '@api/utils/errors';
import { getEffectiveAiTutorSettings } from './tutor-config';
import { enforceTokenBalance, getAiPolicy } from '@cio/core/services/agent/usage';

type TutorPeriod = 'current' | 'previous' | 'last90';
type CapStatus = 'under' | 'approaching' | 'at_cap';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The organization's monthly tutor message allowance for each learner. Zero turns the tutor off for learners. */
async function getLearnerCap(orgId: string): Promise<number> {
  return (await getAiPolicy(orgId)).learnerMonthlyMessages;
}

function startOfMonthUtc(now: Date, monthOffset = 0): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, 1, 0, 0, 0, 0));
}

/** Resolves a reporting period to `[start, end)`; `end` is absent for periods that run up to now. */
export function resolveTutorPeriod(period: TutorPeriod, now: Date = new Date()): { start: Date; end?: Date } {
  if (period === 'previous') {
    return { start: startOfMonthUtc(now, -1), end: startOfMonthUtc(now) };
  }

  if (period === 'last90') {
    return { start: new Date(now.getTime() - 90 * DAY_MS) };
  }

  return { start: startOfMonthUtc(now) };
}

function toCapStatus(monthCount: number, cap: number): { capPct: number; status: CapStatus } {
  const capPct = cap > 0 ? monthCount / cap : 1;

  if (monthCount >= cap) return { capPct, status: 'at_cap' };

  if (capPct >= STUDENT_TUTOR_APPROACHING_THRESHOLD) return { capPct, status: 'approaching' };

  return { capPct, status: 'under' };
}

export interface TutorPolicyResult {
  settings: AiTutorSettings;
  messageCount: number;
  capRemaining: number;
}

/**
 * Lets a learner message the tutor or throws why not, in PRD order: tutor switched off (workspace, course, or a
 * zero cap), org pool spent, learner monthly cap reached. Logs one cap event per blocked cause.
 */
export async function enforceStudentTutorPolicy(
  orgId: string,
  courseId: string,
  userId: string
): Promise<TutorPolicyResult> {
  const [settings, cap] = await Promise.all([getEffectiveAiTutorSettings(orgId, courseId), getLearnerCap(orgId)]);

  if (cap <= 0) {
    throw new AppError('AI tutor is turned off for learners', 'AI_TUTOR_DISABLED', 403);
  }

  if (!settings.enabled) {
    await recordCapEvent({ orgId, userId, courseId, eventType: 'tutor_disabled' });
    throw new AppError('AI tutor is disabled for this workspace', 'AI_TUTOR_DISABLED', 403);
  }

  try {
    await enforceTokenBalance(orgId);
  } catch (error) {
    if (error instanceof AppError && error.code === 'TOKEN_LIMIT_REACHED') {
      await recordCapEvent({ orgId, userId, courseId, eventType: 'pool_exhausted' });
      throw new AppError('AI tutor is taking a break', 'POOL_EXHAUSTED', 429);
    }
    throw error;
  }

  const periodStart = startOfMonthUtc(new Date());
  const monthly = await getMonthlyTutorCount(orgId, userId, periodStart);

  if (monthly.messageCount >= cap) {
    const isFirstHit = await markMonthlyTutorCapHit(orgId, userId, periodStart);

    if (isFirstHit) {
      await recordCapEvent({ orgId, userId, courseId, eventType: 'cap_reached' });
    }
    throw new AppError('AI tutor is taking a break', 'LEARNER_CAP_REACHED', 429);
  }

  return {
    settings,
    messageCount: monthly.messageCount,
    capRemaining: Math.max(0, cap - monthly.messageCount)
  };
}

export async function incrementStudentTutorCount(
  orgId: string,
  userId: string,
  courseId: string
): Promise<{ messageCount: number; capHit: boolean }> {
  const cap = await getLearnerCap(orgId);
  const result = await incrementMonthlyTutorCount({
    orgId,
    userId,
    periodStart: startOfMonthUtc(new Date()),
    cap
  });

  if (result.messageCount === cap) {
    await recordCapEvent({ orgId, userId, courseId, eventType: 'cap_reached' });
  }

  return result;
}

/** The learner-facing tutor state. A zero cap reports the tutor as off. */
export async function getStudentTutorStatus(
  orgId: string,
  courseId: string,
  userId: string
): Promise<{ enabled: boolean; cap: number; capRemaining: number; enforced: boolean }> {
  const [settings, monthly, cap] = await Promise.all([
    getEffectiveAiTutorSettings(orgId, courseId),
    getMonthlyTutorCount(orgId, userId, startOfMonthUtc(new Date())),
    getLearnerCap(orgId)
  ]);

  return {
    enabled: settings.enabled && cap > 0,
    cap,
    capRemaining: Math.max(0, cap - monthly.messageCount),
    enforced: true
  };
}

export interface AdminLeaderboardEntry {
  userId: string;
  fullname: string | null;
  email: string | null;
  avatarUrl: string | null;
  messageCount: number;
  tokens: number;
  capRemaining: number;
  capPct: number;
  status: CapStatus;
  capHitAt: string | null;
  lastMessageAt: string | null;
}

/**
 * Learners ranked by tutor use over the period. `messageCount` totals the period; cap status and `capPct` use the
 * learner's busiest month, since the cap is monthly.
 */
export async function getTutorLearnerLeaderboard(
  orgId: string,
  params: {
    period: TutorPeriod;
    search?: string;
    sort?: 'messages' | 'tokens' | 'capPct';
    page?: number;
    limit?: number;
  }
): Promise<{ entries: AdminLeaderboardEntry[]; total: number; cap: number; periodStart: string }> {
  const { start, end } = resolveTutorPeriod(params.period);
  const cap = await getLearnerCap(orgId);
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  const { rows, total } = await getLearnerLeaderboard(orgId, {
    periodStart: start,
    periodEnd: end,
    search: params.search,
    sort: params.sort,
    limit,
    offset: (page - 1) * limit
  });

  const entries: AdminLeaderboardEntry[] = rows.map((row) => {
    const { capPct, status } = toCapStatus(row.peakMonthCount, cap);

    return {
      userId: row.userId,
      fullname: row.fullname,
      email: row.email,
      avatarUrl: row.avatarUrl,
      messageCount: row.messageCount,
      tokens: row.tokens,
      capRemaining: Math.max(0, cap - row.peakMonthCount),
      capPct,
      status,
      capHitAt: row.capHitAt,
      lastMessageAt: row.lastMessageAt
    };
  });

  return { entries, total, cap, periodStart: start.toISOString() };
}

export async function getTutorCapStatusSummary(
  orgId: string,
  period: TutorPeriod = 'current'
): Promise<{ atCap: number; approaching: number; totalActive: number; cap: number; periodStart: string }> {
  const { start, end } = resolveTutorPeriod(period);
  const cap = await getLearnerCap(orgId);
  const summary = await getCapStatusSummary(
    orgId,
    { periodStart: start, periodEnd: end },
    cap,
    STUDENT_TUTOR_APPROACHING_THRESHOLD
  );

  return { ...summary, cap, periodStart: start.toISOString() };
}

export interface AdminLearnerDetail {
  userId: string;
  cap: number;
  messageCount: number;
  capRemaining: number;
  status: CapStatus;
  dailyUsage: { date: string; messages: number; tokens: number }[];
  courseBreakdown: { courseId: string | null; courseTitle: string | null; tokens: number; messages: number }[];
  capEvents: { id: number; eventType: string; occurredAt: string; courseId: string | null }[];
  periodStart: string;
}

export async function getTutorLearnerDetail(
  orgId: string,
  userId: string,
  period: TutorPeriod = 'current'
): Promise<AdminLearnerDetail> {
  const { start, end } = resolveTutorPeriod(period);
  const [counts, cap] = await Promise.all([
    getTutorCountInRange(orgId, userId, { periodStart: start, periodEnd: end }),
    getLearnerCap(orgId)
  ]);
  const [dailyUsage, courseBreakdown, capEvents] = await Promise.all([
    getLearnerDailyUsage(orgId, userId, start, end),
    getLearnerCourseBreakdown(orgId, userId, start, end),
    getLearnerCapEvents(orgId, userId, start, end)
  ]);
  const { status } = toCapStatus(counts.peakMonthCount, cap);

  return {
    userId,
    cap,
    messageCount: counts.messageCount,
    capRemaining: Math.max(0, cap - counts.peakMonthCount),
    status,
    dailyUsage,
    courseBreakdown,
    capEvents,
    periodStart: start.toISOString()
  };
}
