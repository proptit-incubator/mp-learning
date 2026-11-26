import { expect, it } from 'vitest';
import { learningPathDueReminderEmail } from '../src/emails/learning-path-due-reminder';

it('renders Vietnamese plan reminders with a learner link and no course-name token', () => {
  const fields = {
    orgName: 'MP Transformation',
    pathName: 'Telesales & CSKH',
    dueDate: '1 thg 12, 2026',
    daysUntilDue: 7,
    myLearningUrl: 'https://training.example.test/lms/mylearning',
    branding: {}
  };
  const { render, subject } = learningPathDueReminderEmail.template;
  const content = render(fields, { locale: 'vi' });
  expect(content).toContain('Telesales &amp; CSKH');
  expect(content).toContain(fields.myLearningUrl);
  expect(content).not.toContain('{{path_name}}');
  expect(typeof subject === 'function' && subject(fields, { locale: 'vi' })).toContain('Nhắc hạn lộ trình');
});
