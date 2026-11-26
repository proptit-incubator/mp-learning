import * as z from 'zod';
import { defineEmail } from '../send';
import { ZEmailBranding } from '../core/branding';
import {
  getStudentEmailCopy,
  getLocalizedDueStatus,
  renderStudentEmail,
  renderStudentEmailSubject
} from '../core/student-email';

const id = 'learningPathDueReminder';

export const learningPathDueReminderEmail = defineEmail({
  id,
  subject: (fields, context) =>
    renderStudentEmailSubject(id, { path_name: fields.pathName, org_name: fields.orgName }, context),
  schema: z.object({
    orgName: z.string().min(1),
    pathName: z.string().min(1),
    dueDate: z.string().min(1),
    daysUntilDue: z.number().int(),
    myLearningUrl: z.url(),
    branding: ZEmailBranding
  }),
  render: (fields, context) => {
    const { locale } = getStudentEmailCopy(id, context);
    return renderStudentEmail({
      id,
      values: {
        org_name: fields.orgName,
        path_name: fields.pathName,
        due_date: fields.dueDate,
        due_status: getLocalizedDueStatus(fields.daysUntilDue, locale)
      },
      actionUrl: fields.myLearningUrl,
      branding: fields.branding,
      context
    });
  }
});
