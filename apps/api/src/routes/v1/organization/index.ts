import { Hono } from '@api/utils/hono';
import { v1EmailTemplatesRouter } from './email-templates';
import { v1PracticeScenariosRouter, v1SkillsRouter } from './practice';

export const v1OrganizationRouter = new Hono()
  .route('/email-templates', v1EmailTemplatesRouter)
  .route('/practice-scenarios', v1PracticeScenariosRouter)
  .route('/skills', v1SkillsRouter);
