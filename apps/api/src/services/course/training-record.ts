import { db } from '@cio/db/drizzle';
import { listOwnTrainingEvidence } from '@cio/db/queries/course/training-record';
import { getEmployeeAccess } from '@cio/db/queries/organization';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { orgHasCertificatesEnabled } from './certificate-plan';

const TRAINING_RECORD_LIMIT = 1000;

export async function getOwnTrainingRecord(organizationId: string, profileId: string) {
  return db.transaction(
    async (client) => {
      const access = await getEmployeeAccess(organizationId, profileId, client);
      if (!access) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

      const evidence = await listOwnTrainingEvidence(organizationId, profileId, TRAINING_RECORD_LIMIT + 1, client);
      const shown = evidence.slice(0, TRAINING_RECORD_LIMIT);
      const certificatesEnabled = shown.some((row) => row.status === 'issued' && row.courseId)
        ? await orgHasCertificatesEnabled(organizationId, client)
        : false;
      const items = shown.map(({ courseId, date, ...row }) => {
        const canOpen = courseId && row.history === null && (row.status !== 'issued' || certificatesEnabled);
        const evidenceDate = date ? new Date(date).toISOString() : null;
        const href = canOpen
          ? `/courses/${courseId}/${row.category === 'certificate' ? 'certificates' : 'lessons?next=true'}`
          : null;
        return {
          ...row,
          date: evidenceDate,
          href
        };
      });
      return { items, limit: TRAINING_RECORD_LIMIT, truncated: evidence.length > TRAINING_RECORD_LIMIT };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' }
  );
}
