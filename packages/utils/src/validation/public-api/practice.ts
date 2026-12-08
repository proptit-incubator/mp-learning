import * as z from 'zod';

export const ZPublicApiPracticeScenarioResponse = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  topic: z.string(),
  difficulty: z.string().describe('EASY, MEDIUM or HARD'),
  skillIds: z.array(z.string())
});
export type TPublicApiPracticeScenarioResponse = z.infer<typeof ZPublicApiPracticeScenarioResponse>;

export const ZPublicApiSkillResponse = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  description: z.string(),
  levelDescriptors: z.array(z.string()).describe('What each level, from 1 upward, looks like')
});
export type TPublicApiSkillResponse = z.infer<typeof ZPublicApiSkillResponse>;
