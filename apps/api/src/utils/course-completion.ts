import { getDashboardBaseUrl } from '@cio/core/config/dashboard-url';
import {
  getCourseProgress as getCourseProgressQuery,
  type TCourseCertificationRow
} from '@cio/db/queries/course/course';
import { setMemberCertificateEarned, setMemberCertificationEmailSent } from '@cio/db/queries/course/people';
import { getProfileById } from '@cio/db/queries/auth';
import { buildEmailFromName, buildEmailBranding } from '@cio/email';
import { enqueueTransactionalEmail } from '@api/services/jobs';
import { notify } from '@api/services/notification/in-app';

export function calcCourseProgressPercent(params: {
  lessonsCompleted: number;
  totalLessons: number;
  exercisesCompleted: number;
  exercisesCount: number;
}): number {
  const totalItems = params.totalLessons + params.exercisesCount;

  if (totalItems === 0) return 0;

  const completedItems = params.lessonsCompleted + params.exercisesCompleted;

  return Math.round((completedItems / totalItems) * 100);
}

/**
 * Persists certificate earned time, then sends the completion email and records
 * {@link setMemberCertificationEmailSent}, without blocking the HTTP handler.
 * Re-fetches progress so concurrent jobs can skip work already done.
 */
export function scheduleCertificationCompletionWork(params: {
  courseId: string;
  profileId: string;
  groupMemberId: string;
  courseRow: TCourseCertificationRow;
  earnedAt: string;
}): void {
  const { courseId, profileId, groupMemberId, courseRow, earnedAt } = params;

  void (async () => {
    try {
      let latest = await getCourseProgressQuery(courseId, profileId);

      if (!latest.certificateEarnedAt) {
        await setMemberCertificateEarned(groupMemberId, earnedAt);
        latest = await getCourseProgressQuery(courseId, profileId);
      }

      await notify([
        {
          organizationId: courseRow.orgId,
          profileId,
          type: 'COURSE_COMPLETED',
          courseId,
          data: { certificate: Boolean(courseRow.certificate?.isDownloadable) },
          dedupeKey: `course-completed:${groupMemberId}`
        }
      ]);

      if (latest.certificationEmailSentAt) {
        return;
      }

      const profile = await getProfileById(profileId);
      const studentEmail = profile?.email;

      if (!studentEmail) {
        return;
      }

      const base = getDashboardBaseUrl({
        siteName: courseRow.orgSiteName,
        customDomain: courseRow.orgCustomDomain,
        isCustomDomainVerified: courseRow.orgIsCustomDomainVerified
      });
      const certificateUrl = `${base}/courses/${courseId}/certificates`;

      const enqueueResult = await enqueueTransactionalEmail('studentCourseCompletion', {
        to: studentEmail,
        fields: {
          orgName: courseRow.orgName,
          courseName: courseRow.title,
          studentName: profile?.fullname || studentEmail,
          certificateUrl,
          customMessage: courseRow.certificate?.emailMessage ?? null,
          branding: buildEmailBranding({
            name: courseRow.orgName,
            avatarUrl: courseRow.orgAvatarUrl,
            theme: courseRow.orgTheme
          })
        },
        from: buildEmailFromName(courseRow.orgName),
        idempotencyKey: `course-completion:${groupMemberId}`,
        preference: { organizationId: courseRow.orgId, recipientProfileId: profileId }
      });

      if (enqueueResult.jobIds.length === 0) {
        return;
      }

      await setMemberCertificationEmailSent(groupMemberId, new Date().toISOString());
    } catch (error) {
      console.error('scheduleCertificationCompletionWork: failed:', error);
    }
  })();
}
