import { db } from '@cio/db/drizzle';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { calcCourseProgressPercent, scheduleCertificationCompletionWork } from '@api/utils/course-completion';
import { REQUIRED_COURSE_COMPLETION_PERCENT } from '@cio/utils/functions/course-progression';
import {
  getCourseById,
  getCourseCertificationRow,
  getCourseProgress as getCourseProgressQuery,
  type TCourseCertificationRow
} from '@cio/db/queries/course/course';
import { claimMemberCertificateEarned, claimMemberCompleted } from '@cio/db/queries/course/people';
import { recordCourseCompletion } from '@cio/db/queries/course/enrollment';
import { getLatestRecertificationCycle } from '@cio/db/queries/course/recertification';
import { captureServerEvent } from '@cio/core/services/posthog';
import { getCourseOrganizationId } from '@cio/db/queries/tag';
import { emitWebhookEvent } from '@cio/core/services/webhook/emit';
import { invalidateOrgStats } from '@cio/core/utils/redis/org-stats-cache';
import { trackServerEvent, SERVER_EVENTS } from '@cio/analytics';
import { assertCertificatesEnabled, orgHasCertificatesEnabled } from '@api/services/course/certificate-plan';
import { formatCertificateId, issueCourseCertificate } from '@api/services/course/certificate';
import { resolveCertificateDesign } from '@api/utils/certificate';
import type { TWebhookEventInput } from '@cio/utils/validation/webhook';

export type CertificationBlocker = {
  code: 'CERT_PROGRESS' | 'CERT_NO_CONTENT';
  params?: Record<string, string | number>;
};

export type CourseCompletionEvaluation = {
  progressPercent: number;
  hasCompletedAllContent: boolean;
  eligibleForCertificate: boolean;
  certificateEarnedAt: string | null;
  blockers: CertificationBlocker[];
};

async function buildCertificationEvaluation(
  courseId: string,
  profileId: string,
  courseRow: TCourseCertificationRow,
  progressArg?: Awaited<ReturnType<typeof getCourseProgressQuery>>
): Promise<CourseCompletionEvaluation> {
  const progress = progressArg ?? (await getCourseProgressQuery(courseId, profileId));
  const certificate = courseRow.certificate ?? {};

  const progressPercent = calcCourseProgressPercent({
    lessonsCompleted: progress.lessonsCompleted,
    totalLessons: progress.lessonsCount,
    exercisesCompleted: progress.exercisesCompleted,
    exercisesCount: progress.exercisesCount
  });

  const totalContentCount = progress.lessonsCount + progress.exercisesCount;
  const completedContentCount = progress.lessonsCompleted + progress.exercisesCompleted;
  const hasContent = totalContentCount > 0;
  const hasCompletedAllContent = hasContent && completedContentCount >= totalContentCount;

  const blockers: CertificationBlocker[] = [];

  if (!hasCompletedAllContent) {
    blockers.push({
      code: 'CERT_PROGRESS',
      params: { current: progressPercent, required: REQUIRED_COURSE_COMPLETION_PERCENT }
    });
  }
  if (!hasContent) {
    blockers.push({ code: 'CERT_NO_CONTENT' });
  }

  const eligibleForCertificate = !!progress.groupMemberId && hasCompletedAllContent;

  return {
    progressPercent,
    hasCompletedAllContent,
    eligibleForCertificate,
    certificateEarnedAt: progress.certificateEarnedAt,
    blockers
  };
}

/**
 * Builds the `certificate` of a `course.certificate.issued` event. The printed id is the one the PDF shows, built
 * from the stored verification code.
 */
export function buildCertificateWebhookInput(params: {
  courseRow: TCourseCertificationRow;
  issuedAt: string;
  stored: { id: string; code: string; cycleNumber: number; expiresAt: string | null; status: string };
}): TWebhookEventInput<'course.certificate.issued'>['certificate'] {
  const { courseRow, issuedAt, stored } = params;
  const design = resolveCertificateDesign(courseRow.certificate);
  const displayId = formatCertificateId(design.idFormat, stored.code, new Date(issuedAt));

  return {
    id: stored.id,
    displayId,
    issuedAt,
    expiresAt: stored.expiresAt,
    cycleNumber: stored.cycleNumber,
    status: stored.status
  };
}

/**
 * Evaluates certification eligibility. On first eligibility, persists
 * `certificateEarnedAt` and fires the completion email (non-blocking).
 */
export async function evaluateCourseCertification(
  courseId: string,
  profileId: string
): Promise<CourseCompletionEvaluation & { isNewCompletion: boolean }> {
  const [progress, courseRow] = await Promise.all([
    getCourseProgressQuery(courseId, profileId),
    getCourseCertificationRow(courseId)
  ]);

  if (!courseRow) {
    throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);
  }

  const initialEvaluation = await buildCertificationEvaluation(courseId, profileId, courseRow, progress);
  if (!initialEvaluation.hasCompletedAllContent || !progress.groupMemberId) {
    return { ...initialEvaluation, isNewCompletion: false };
  }

  const completedAt = new Date().toISOString();
  const { evaluation, groupMemberId, newCycle } = await db.transaction(async (transaction) => {
    const latest = courseRow.recertificationMonths
      ? await getLatestRecertificationCycle(courseId, profileId, transaction, true)
      : null;
    const currentProgress = latest?.reopened
      ? await getCourseProgressQuery(courseId, profileId, transaction)
      : progress;
    const evaluation = latest?.reopened
      ? await buildCertificationEvaluation(courseId, profileId, courseRow, currentProgress)
      : initialEvaluation;
    const groupMemberId = currentProgress.groupMemberId;
    if (!evaluation.hasCompletedAllContent || !groupMemberId) return { evaluation, groupMemberId, newCycle: null };

    const cycleInput = {
      courseId,
      groupMemberId,
      profileId,
      completedAt,
      recertificationMonths: courseRow.recertificationMonths
    };
    const recorded = await recordCourseCompletion(cycleInput, transaction);
    if (recorded) await claimMemberCompleted(groupMemberId, completedAt, transaction);

    return { evaluation, groupMemberId, newCycle: recorded };
  });

  if (!evaluation.hasCompletedAllContent || !groupMemberId) return { ...evaluation, isNewCompletion: false };

  let certificateEarnedAt = evaluation.certificateEarnedAt;
  let isNewCompletion = false;
  const completionEventData = { profileId, memberId: groupMemberId };

  if (newCycle) {
    await invalidateOrgStats(courseRow.orgId);
    await emitWebhookEvent(courseRow.orgId, 'course.completed', { courseId, ...completionEventData, completedAt });

    trackServerEvent({
      eventType: SERVER_EVENTS.COURSE_COMPLETED,
      userId: profileId,
      courseId,
      props: { path: 'standard', earnedAt: completedAt }
    });
  }

  const canIssueCertificate = evaluation.eligibleForCertificate && !certificateEarnedAt;

  if (!canIssueCertificate) {
    return { ...evaluation, certificateEarnedAt, isNewCompletion };
  }

  const certificatesEnabled = await orgHasCertificatesEnabled(courseRow.orgId);

  if (!certificatesEnabled) {
    return { ...evaluation, certificateEarnedAt, isNewCompletion };
  }

  const earnedAt = new Date().toISOString();
  const didClaimCertificate = await claimMemberCertificateEarned(groupMemberId, earnedAt);
  certificateEarnedAt = earnedAt;

  if (didClaimCertificate) {
    isNewCompletion = true;

    captureServerEvent({
      event: 'course_completed',
      distinctId: profileId,
      orgId: courseRow.orgId,
      properties: { course_id: courseId }
    });

    const issued = await issueCourseCertificate(courseId, profileId, earnedAt);
    if (issued) {
      const certificate = buildCertificateWebhookInput({ courseRow, issuedAt: issued.issuedAt, stored: issued });
      await emitWebhookEvent(courseRow.orgId, 'course.certificate.issued', {
        courseId,
        ...completionEventData,
        completedAt: earnedAt,
        certificate
      });
    }

    scheduleCertificationCompletionWork({
      courseId,
      profileId,
      groupMemberId,
      courseRow,
      earnedAt
    });

    if (courseRow.certificate?.isDownloadable) {
      trackServerEvent({
        eventType: SERVER_EVENTS.CERTIFICATE_ISSUED,
        userId: profileId,
        courseId,
        props: { path: 'standard', earnedAt }
      });
    }
  }

  return { ...evaluation, certificateEarnedAt, isNewCompletion };
}

/**
 * Server-side guard for PDF certificate download (must match dashboard eligibility).
 * Throws 403 UPGRADE_REQUIRED when the org plan does not include certificates.
 */
export async function assertCertificateDownloadAllowed(courseId: string, profileId: string): Promise<void> {
  const evaluation = await evaluateCourseCertification(courseId, profileId);

  const [courseRow] = await getCourseById(courseId);

  if (!courseRow?.certificate?.isDownloadable) {
    throw new AppError('Certificate download is not enabled for this course', ErrorCodes.VALIDATION_ERROR, 403);
  }

  const orgId = await getCourseOrganizationId(courseId);
  if (!orgId) {
    throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);
  }

  await assertCertificatesEnabled(orgId);

  const hasEarnedPreviously = evaluation.certificateEarnedAt != null;
  const canDownload = hasEarnedPreviously || evaluation.eligibleForCertificate;

  if (!canDownload) {
    throw new AppError('Course completion requirements not met', ErrorCodes.VALIDATION_ERROR, 403);
  }
}
