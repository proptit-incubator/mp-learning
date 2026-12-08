import { Hono } from '@api/utils/hono';
import { v1EmailTemplatesRouter } from './email-templates';
import { v1EmployeesRouter, v1LearningPathsRouter, v1OfficeRouter } from './learning-paths';
import { v1PracticeScenariosRouter, v1SkillsRouter } from './practice';

export const v1OrganizationRouter = new Hono()
  .route('/email-templates', v1EmailTemplatesRouter)
  .route('/practice-scenarios', v1PracticeScenariosRouter)
  .route('/skills', v1SkillsRouter)
  .route('/learning-paths', v1LearningPathsRouter)
  .route('/employees', v1EmployeesRouter)
  .route('/office', v1OfficeRouter);
