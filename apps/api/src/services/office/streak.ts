import { db } from '@cio/db/drizzle';
import { listRecentLearningDays } from '@cio/db/queries/learning-stats';
import {
  insertOfficeCoinTransaction,
  insertOfficeStreakProtections,
  listOfficeStreakProtections,
  lockOfficeProfile,
  updateOfficeProfile
} from '@cio/db/queries/office';
import {
  OFFICE_STREAK_FREEZE_MAX_OWNED,
  OFFICE_STREAK_FREEZE_PRICE,
  OFFICE_STREAK_HISTORY_DAYS,
  OFFICE_STREAK_MONTHLY_FREEZES,
  officeStreak,
  officeStreakGap,
  planOfficeStreakFreezes
} from '@cio/utils/functions/office-journey';
import { OFFICE_REWARD_RULE_VERSION, officeBusinessDay } from '@cio/utils/functions/office-rewards';
import type { TOfficeStreakFreezePurchase } from '@cio/utils/validation/office';

import { AppError, ErrorCodes } from '@api/utils/errors';

import { assertOfficeEnabled } from './settings';

const DAY_MS = 86_400_000;
/** How long after a freeze was used the person is told about it. */
const RECENT_PROTECTION_DAYS = 3;

function historyStart(today: string): string {
  return officeBusinessDay(new Date(Date.parse(`${today}T12:00:00Z`) - OFFICE_STREAK_HISTORY_DAYS * DAY_MS));
}

function monthlyUsage(protections: { businessDay: string; source: string }[]): Record<string, number> {
  const used: Record<string, number> = {};
  for (const protection of protections) {
    if (protection.source !== 'MONTHLY') continue;

    const month = protection.businessDay.slice(0, 7);
    used[month] = (used[month] ?? 0) + 1;
  }

  return used;
}

/**
 * Covers the working days the person missed since they last learned with streak freezes, when that keeps their
 * streak alive: this month's free freezes first, then bought ones. Nothing is used when the gap is longer than the
 * freezes left, so a streak that is lost anyway never costs a freeze. Only the latest gap is looked at, so streaks
 * broken earlier are never mended after the fact. Safe to call on every read.
 */
export async function protectOfficeStreak(organizationId: string, profileId: string, today: string) {
  const since = historyStart(today);
  const [learning, protections] = await Promise.all([
    listRecentLearningDays(organizationId, [profileId], since),
    listOfficeStreakProtections(organizationId, profileId, since)
  ]);
  const learningDays = learning.map((row) => row.day);
  const gap = officeStreakGap(
    learningDays,
    protections.map((protection) => protection.businessDay),
    today
  );
  if (!gap.length) return { learningDays, protections };

  await db.transaction(async (transaction) => {
    const profile = await lockOfficeProfile(organizationId, profileId, transaction);
    const current = await listOfficeStreakProtections(organizationId, profileId, since, transaction);
    const openGap = officeStreakGap(
      learningDays,
      current.map((protection) => protection.businessDay),
      today
    );
    const plan = planOfficeStreakFreezes(openGap, monthlyUsage(current), profile.streakFreezes);
    if (!plan?.length) return;

    await insertOfficeStreakProtections(
      plan.map((cover) => ({ organizationId, profileId, businessDay: cover.day, source: cover.source })),
      transaction
    );
    const bought = plan.filter((cover) => cover.source === 'PURCHASED').length;
    if (bought) {
      await updateOfficeProfile(profile.id, { streakFreezes: profile.streakFreezes - bought }, transaction);
    }
  });

  return { learningDays, protections: await listOfficeStreakProtections(organizationId, profileId, since) };
}

/**
 * The person's learning streak with freezes applied, and the state of their freezes: free ones left this month,
 * bought ones held, the price of one more, and the days a freeze covered recently, so the office can say so.
 */
export async function getOfficeStreakState(organizationId: string, profileId: string, streakFreezes: number) {
  const today = officeBusinessDay(new Date());
  const { learningDays, protections } = await protectOfficeStreak(organizationId, profileId, today);
  const protectedDays = protections.map((protection) => protection.businessDay);
  const usedThisMonth = monthlyUsage(protections)[today.slice(0, 7)] ?? 0;
  const recentSince = Date.now() - RECENT_PROTECTION_DAYS * DAY_MS;

  return {
    streak: officeStreak(learningDays, today, [0, 6], protectedDays),
    freezes: {
      monthlyLeft: Math.max(0, OFFICE_STREAK_MONTHLY_FREEZES - usedThisMonth),
      monthlyAllowance: OFFICE_STREAK_MONTHLY_FREEZES,
      owned: streakFreezes,
      maxOwned: OFFICE_STREAK_FREEZE_MAX_OWNED,
      price: OFFICE_STREAK_FREEZE_PRICE,
      recentlyProtected: protections
        .filter((protection) => Date.parse(protection.createdAt) >= recentSince)
        .map((protection) => protection.businessDay)
    }
  };
}

/**
 * Buys one streak freeze with Coin. The same `idempotencyKey` sent again buys nothing more. Refused when the person
 * already holds the most freezes allowed or cannot afford one.
 */
export async function buyOfficeStreakFreeze(
  organizationId: string,
  profileId: string,
  input: TOfficeStreakFreezePurchase
) {
  await assertOfficeEnabled(organizationId);

  return db.transaction(async (transaction) => {
    const profile = await lockOfficeProfile(organizationId, profileId, transaction);
    if (profile.streakFreezes >= OFFICE_STREAK_FREEZE_MAX_OWNED) {
      throw new AppError('You already hold the most streak freezes allowed', ErrorCodes.CONFLICT, 409);
    }
    if (profile.coinBalance < OFFICE_STREAK_FREEZE_PRICE) {
      throw new AppError('Not enough Coin for a streak freeze', ErrorCodes.OFFICE_INSUFFICIENT_COINS, 409);
    }

    const charge = await insertOfficeCoinTransaction(
      {
        organizationId,
        profileId,
        amount: -OFFICE_STREAK_FREEZE_PRICE,
        kind: 'STREAK_FREEZE',
        idempotencyKey: `freeze:${input.idempotencyKey}`,
        referenceType: 'streak_freeze',
        referenceId: input.idempotencyKey,
        ruleVersion: OFFICE_REWARD_RULE_VERSION
      },
      transaction
    );
    if (!charge) return { owned: profile.streakFreezes, coinBalance: profile.coinBalance, isReplay: true };

    const updated = await updateOfficeProfile(
      profile.id,
      {
        coinBalance: profile.coinBalance - OFFICE_STREAK_FREEZE_PRICE,
        streakFreezes: profile.streakFreezes + 1
      },
      transaction
    );

    return { owned: updated?.streakFreezes ?? 0, coinBalance: updated?.coinBalance ?? 0, isReplay: false };
  });
}
