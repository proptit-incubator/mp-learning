import { generateObject } from 'ai';
import * as z from 'zod';
import type { TSkill, TSkillExercise } from '@cio/db/types';
import type {
  TSkillExerciseAnswers,
  TSkillExerciseDraftRequest,
  TSkillExerciseFeedback,
  TSkillExerciseQuestion
} from '@cio/utils/validation/skills';

import { getPracticeAiSettings } from '@api/services/practice/ai-settings';
import {
  createPracticeModel,
  isPracticeModelConfigured,
  PROVIDER_OPTIONS
} from '@api/services/practice/customer-agent';

const ESSAY_GRADER_SYSTEM_PROMPT = `Bạn là người chấm bài tự luận của một bài tập kỹ năng dành cho nhân viên doanh nghiệp Việt Nam.

Với mỗi câu, bạn nhận đề bài, tiêu chí chấm (rubric) và bài làm. Hãy:
- Chấm score từ 0 đến 100: phần trăm yêu cầu của rubric mà bài làm thực sự đáp ứng. Bài lạc đề hoặc bỏ trống được 0.
- Viết comment 1–3 câu tiếng Việt, xưng "bạn", nói bài làm đã làm tốt điều gì và còn thiếu điều gì so với rubric.
- Chỉ căn cứ vào điều bài làm đã viết, không suy đoán. Không dùng markdown.`;

const DRAFT_SYSTEM_PROMPT = `Bạn giúp chuyên viên đào tạo (L&D) soạn BÀI TẬP KỸ NĂNG cho nhân viên một doanh nghiệp Việt Nam.

Mỗi câu hỏi kiểm tra đúng hành vi mô tả ở mức kỹ năng được yêu cầu, đặt trong tình huống công việc cụ thể.
- SINGLE: câu trắc nghiệm một đáp án đúng, 3–4 phương án, đúng 1 chỉ số trong correctOptionIndexes.
- MULTIPLE: câu trắc nghiệm nhiều đáp án đúng, 4–5 phương án, 2 chỉ số trở lên trong correctOptionIndexes.
- ESSAY: câu tự luận ngắn; rubric nêu 2–4 ý bài làm cần có để đạt điểm tối đa. options để trống.
- Phương án sai phải hợp lý, là lỗi người mới hay mắc, không lố bịch.
- correctOptionIndexes đếm từ 0. Tiếng Việt tự nhiên, không markdown.`;

const ZDraftQuestions = z.object({
  questions: z.array(
    z.object({
      type: z.enum(['SINGLE', 'MULTIPLE', 'ESSAY']),
      prompt: z.string(),
      options: z.array(z.string()),
      correctOptionIndexes: z.array(z.number().int()),
      rubric: z.string()
    })
  )
});

function skillContext(skill: Pick<TSkill, 'name' | 'description' | 'levelDescriptors'>, level: number): string {
  const descriptor = skill.levelDescriptors[level - 1]?.trim();

  return [
    `Kỹ năng: ${skill.name}`,
    skill.description ? `Mô tả kỹ năng: ${skill.description}` : '',
    descriptor ? `Mức ${level} cần đạt: ${descriptor}` : ''
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Grades the ESSAY questions of an exercise against their rubrics with AI. Blank answers score 0 without a model
 * call. Throws when the model is unavailable or answers out of shape.
 */
export async function gradeEssayAnswers(
  skill: Pick<TSkill, 'organizationId' | 'name' | 'description' | 'levelDescriptors'>,
  exercise: Pick<TSkillExercise, 'level' | 'questions'>,
  answers: TSkillExerciseAnswers
): Promise<TSkillExerciseFeedback> {
  const feedback: TSkillExerciseFeedback = {};
  const essays: { question: TSkillExerciseQuestion; text: string }[] = [];

  for (const question of exercise.questions) {
    if (question.type !== 'ESSAY') continue;

    const answer = answers[question.id];
    const text = typeof answer === 'string' ? answer.trim() : '';
    if (text) essays.push({ question, text });
    else feedback[question.id] = { score: 0, comment: '' };
  }
  if (!essays.length) return feedback;

  const questionIds = essays.map(({ question }) => question.id) as [string, ...string[]];
  const schema = z.object({
    grades: z.array(
      z.object({
        questionId: z.enum(questionIds),
        score: z.number().int().min(0).max(100),
        comment: z.string()
      })
    )
  });
  const essaySections = essays
    .map(
      ({ question, text }) =>
        `## Câu ${question.id}\nĐề bài: ${question.prompt}\nTiêu chí chấm: ${question.rubric}\nBài làm:\n${text}`
    )
    .join('\n\n');
  const prompt = `${skillContext(skill, exercise.level)}\n\n${essaySections}`;
  const { voiceCallModel } = await getPracticeAiSettings(skill.organizationId);
  const model = createPracticeModel(voiceCallModel);

  const { object } = await generateObject({
    model,
    schema,
    system: ESSAY_GRADER_SYSTEM_PROMPT,
    prompt,
    maxRetries: 1,
    providerOptions: PROVIDER_OPTIONS
  });

  const gradeById = new Map(object.grades.map((grade) => [grade.questionId, grade]));
  for (const { question } of essays) {
    const grade = gradeById.get(question.id);
    if (!grade) throw new Error(`AI skipped essay question ${question.id}`);

    feedback[question.id] = { score: grade.score / 100, comment: grade.comment };
  }

  return feedback;
}

function toQuestion(draft: z.infer<typeof ZDraftQuestions>['questions'][number]): TSkillExerciseQuestion | null {
  const prompt = draft.prompt.trim();
  if (!prompt) return null;

  if (draft.type === 'ESSAY') {
    const rubric = draft.rubric.trim();

    return rubric
      ? { id: crypto.randomUUID(), type: 'ESSAY', prompt, points: 1, options: [], correctOptionIds: [], rubric }
      : null;
  }

  const options = draft.options
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ id: crypto.randomUUID(), text }));
  const correctOptionIds = [...new Set(draft.correctOptionIndexes)]
    .filter((index) => index >= 0 && index < options.length)
    .map((index) => options[index].id);
  const keptCorrect = draft.type === 'SINGLE' ? correctOptionIds.slice(0, 1) : correctOptionIds;
  if (options.length < 2 || !keptCorrect.length) return null;

  return {
    id: crypto.randomUUID(),
    type: draft.type,
    prompt,
    points: 1,
    options,
    correctOptionIds: keptCorrect,
    rubric: ''
  };
}

/** Drafts exercise questions for one level of a skill with AI, for L&D to edit. Drops malformed questions. */
export async function draftExerciseQuestions(
  skill: Pick<TSkill, 'organizationId' | 'name' | 'description' | 'levelDescriptors'>,
  request: TSkillExerciseDraftRequest
): Promise<TSkillExerciseQuestion[]> {
  const { adminAssistantModel, voiceCallModel } = await getPracticeAiSettings(skill.organizationId);
  const modelId =
    !isPracticeModelConfigured(adminAssistantModel) && isPracticeModelConfigured(voiceCallModel)
      ? voiceCallModel
      : adminAssistantModel;
  const prompt = [
    skillContext(skill, request.level),
    request.focus ? `Trọng tâm: ${request.focus}` : '',
    `Soạn đúng ${request.questionCount} câu, trộn trắc nghiệm và tự luận.`
  ]
    .filter(Boolean)
    .join('\n');
  const model = createPracticeModel(modelId);

  const { object } = await generateObject({
    model,
    schema: ZDraftQuestions,
    system: DRAFT_SYSTEM_PROMPT,
    prompt,
    maxRetries: 1,
    providerOptions: PROVIDER_OPTIONS
  });

  return object.questions.flatMap((draft) => toQuestion(draft) ?? []);
}
