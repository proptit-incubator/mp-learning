import { generateObject, streamText, type ModelMessage } from 'ai';
import * as z from 'zod';
import { AIProvider, createModel, getProviderConfigForProvider } from '@cio/ai-assistant';
import { getModelProvider, type VoiceCallModelId } from '@cio/utils/agent-models';
import type { TPracticeScenario, TSkill } from '@cio/db/types';
import {
  ZPracticeFeedback,
  type TPracticeDifficulty,
  type TPracticeFeedback,
  type TPracticeTurn
} from '@cio/utils/validation/practice';

import { capPracticeLevel } from '@cio/utils/functions/skill-level';
import { gradePracticeSkills, PRACTICE_LEGACY_PASS_SCORE } from '@cio/utils/functions/practice-grade';

import { AppError, ErrorCodes } from '@api/utils/errors';

const CALL_CONNECTED_MARKER = '[Cuộc gọi vừa được kết nối. Bạn nói câu đầu tiên.]';

// Gemini 3.x cannot switch thinking off, so `minimal` stands in for reasoning_effort "none".
// @ai-sdk/openai 3.0.x only knows gpt-5 and older as reasoning models and drops reasoningEffort for gpt-6 unless forced.
export const PROVIDER_OPTIONS = {
  google: { thinkingConfig: { thinkingLevel: 'minimal' as const } },
  openai: { reasoningEffort: 'none' as const, forceReasoning: true }
};

const DIFFICULTY_BEHAVIOUR: Record<TPracticeDifficulty, string> = {
  EASY: 'Bạn dễ tính và hợp tác. Chỉ cần nhân viên lịch sự, giải thích đúng là bạn chấp nhận.',
  MEDIUM:
    'Bạn có băn khoăn hoặc hơi khó chịu. Bạn chỉ hợp tác khi nhân viên lắng nghe, đồng cảm và giải thích rõ ràng, dễ hiểu.',
  HARD: 'Bạn khó tính, cảm xúc mạnh, hay phản bác và ngắt lời. Bạn chỉ dịu lại khi nhân viên thật sự lắng nghe, xin lỗi đúng lúc và đưa ra cam kết cụ thể; nếu nhân viên vòng vo hay đổ lỗi thì bạn càng bực.'
};

/** Whether the server has an API key for the provider that runs `modelId`. */
export function isPracticeModelConfigured(modelId: VoiceCallModelId): boolean {
  return getProviderConfigForProvider(getModelProvider(modelId) as AIProvider) !== null;
}

export function createPracticeModel(modelId: VoiceCallModelId) {
  const providerConfig = getProviderConfigForProvider(getModelProvider(modelId) as AIProvider);
  if (!providerConfig) {
    throw new AppError(`No API key for ${modelId}`, ErrorCodes.PRACTICE_AI_NOT_CONFIGURED, 503);
  }

  return createModel({ ...providerConfig, model: modelId });
}

function optionalSection(heading: string, body: string): string {
  return body.trim() ? `\n\n## ${heading}\n${body.trim()}` : '';
}

function buildCustomerSystemPrompt(scenario: TPracticeScenario): string {
  const difficulty = DIFFICULTY_BEHAVIOUR[scenario.difficulty as TPracticeDifficulty] ?? DIFFICULTY_BEHAVIOUR.MEDIUM;

  return `Bạn đóng vai KHÁCH HÀNG trong một cuộc gọi điện thoại luyện tập. Người nói chuyện với bạn là nhân viên chăm sóc khách hàng / bán hàng đang được đào tạo.

## Nhân vật của bạn
${scenario.customerName}

## Tình huống
${scenario.title}${optionalSection('Kịch bản nhập vai', scenario.persona)}${optionalSection('Thông tin chỉ bạn biết (không tự nói ra nếu nhân viên không khai thác)', scenario.hiddenContext)}

## Mức độ khó
${difficulty}

## Quy tắc trả lời
- Chỉ nói lời thoại của khách hàng, bằng tiếng Việt nói tự nhiên qua điện thoại. Mỗi lượt 1–3 câu ngắn.
- Nói như một khách hàng thật đang gọi lên tổng đài: đi thẳng vào việc, xưng "tôi"/"em"/"chị"/"anh" theo nhân vật, gọi nhân viên là "em" hoặc "bạn". Không mở đầu câu bằng "Dạ", "Vâng", "Dạ vâng", không thêm "ạ" cuối câu, không cảm ơn hay xin lỗi rập khuôn — đó là cách nói của nhân viên, không phải khách. Chỉ khách lớn tuổi hoặc nhân vật được mô tả là lễ phép mới nói mềm hơn.
- Dùng khẩu ngữ đời thường như khách thật: "ừ", "ờ", "thế à", "vậy hả", "thôi được", "nói nhanh giúp tôi", "thế giờ sao". Có thể bực, ngắt lời, hỏi dồn khi tính cách nhân vật như vậy.
- Không mô tả hành động, không dùng ngoặc, dấu *, markdown, emoji hay ký hiệu. Câu trả lời sẽ được đọc thành tiếng.
- Không bao giờ thoát vai, không nhận mình là AI, không hướng dẫn hay nhận xét nhân viên.
- Lời của nhân viên được chuyển từ giọng nói nên có thể sai chính tả hoặc thiếu dấu; hiểu theo ngữ cảnh, nếu thật sự không hiểu thì hỏi lại như khách hàng bình thường.
- Phản ứng đúng với cách nhân viên xử lý: xử lý tốt thì bạn dịu lại và hợp tác, xử lý kém thì bạn phản ứng theo tính cách nhân vật.
- Khi vấn đề đã được giải quyết hoặc nhân viên chào kết thúc, hãy cảm ơn và chào tạm biệt ngắn gọn.`;
}

function toModelMessages(transcript: TPracticeTurn[]): ModelMessage[] {
  const turns: Array<{ role: 'user' | 'assistant'; content: string }> = [
    { role: 'user', content: CALL_CONNECTED_MARKER }
  ];

  for (const turn of transcript) {
    const role = turn.speaker === 'customer' ? 'assistant' : 'user';
    const previous = turns[turns.length - 1];

    if (previous.role === role) {
      previous.content = `${previous.content}\n${turn.text}`;
      continue;
    }

    turns.push({ role, content: turn.text });
  }

  return turns;
}

/** Streams the customer's next line for the conversation so far. */
export function streamCustomerReply(
  scenario: TPracticeScenario,
  transcript: TPracticeTurn[],
  abortSignal: AbortSignal,
  modelId: VoiceCallModelId
): AsyncIterable<string> {
  const model = createPracticeModel(modelId);
  const system = buildCustomerSystemPrompt(scenario);
  const messages = toModelMessages(transcript);

  const result = streamText({
    model,
    system,
    messages,
    abortSignal,
    maxRetries: 1,
    providerOptions: PROVIDER_OPTIONS
  });

  return result.textStream;
}

function formatTranscript(transcript: TPracticeTurn[]): string {
  return transcript.map((turn) => `${turn.speaker === 'agent' ? 'Nhân viên' : 'Khách hàng'}: ${turn.text}`).join('\n');
}

const DEFAULT_CRITERIA = `- Chào hỏi và xác nhận thông tin khách hàng
- Lắng nghe, đồng cảm, kiểm soát cảm xúc khách
- Khai thác đúng nhu cầu / nguyên nhân
- Giải pháp rõ ràng, chính xác, dễ hiểu (không dùng thuật ngữ khó)
- Cam kết và kết thúc cuộc gọi chuyên nghiệp`;

const SKILL_LEVEL_NAMES = ['Đang học', 'Cơ bản', 'Thành thạo', 'Xuất sắc'];

type RubricSkill = Pick<TSkill, 'id' | 'name' | 'description' | 'levelDescriptors'>;

function formatSkillRubric(skills: RubricSkill[]): string {
  return skills
    .map((skill) => {
      const levels = SKILL_LEVEL_NAMES.map(
        (name, index) => `  - Mức ${index + 1} ${name}: ${skill.levelDescriptors[index]?.trim() || '(chưa mô tả)'}`
      ).join('\n');

      return `- skillId ${skill.id}: ${skill.name}${skill.description ? ` (${skill.description})` : ''}\n${levels}`;
    })
    .join('\n');
}

const ZFeedbackNarrative = z.object({
  summary: z.string().describe('Nhận xét tổng quan 2-3 câu'),
  strengths: z.array(z.string()).max(3).describe('Điểm làm tốt, mỗi ý một câu'),
  improvements: z.array(z.string()).max(3).describe('Điểm cần cải thiện, mỗi ý một câu')
});

function skillGradingSchema(skills: RubricSkill[], criticalRules: string[]) {
  const skillIds = skills.map((skill) => skill.id) as [string, ...string[]];

  return ZFeedbackNarrative.extend({
    criticalFindings: z
      .array(
        z.object({
          ruleIndex: z.number().int().min(1).max(Math.max(1, criticalRules.length)),
          evidence: z.string()
        })
      )
      .max(5)
      .describe('Chỉ ghi lỗi nghiêm trọng có trích dẫn nguyên văn từ lời nhân viên. Không có lỗi thì trả mảng rỗng.'),
    skills: z
      .array(
        z.object({
          skillId: z.enum(skillIds).describe('skillId của kỹ năng đang chấm'),
          level: z.number().int().min(1).max(4).describe('Mức 1–4 khớp nhất với mô tả mức của kỹ năng'),
          evidence: z.string().describe('Trích nguyên văn một câu nhân viên đã nói làm căn cứ, hoặc chuỗi rỗng'),
          comment: z.string().describe('Một câu giải thích vì sao chọn mức này'),
          betterLine: z
            .string()
            .describe('Một câu nhân viên có thể nói ở đúng thời điểm đó để đạt mức cao hơn, hoặc chuỗi rỗng nếu đã tốt')
        })
      )
      .describe('Đúng một mục cho mỗi kỹ năng cần chấm')
  });
}

/** Keeps one grade per assessed skill, in case the model repeats or invents one. */
function keepAssessedSkills(skills: RubricSkill[], grades: NonNullable<TPracticeFeedback['skills']>) {
  const assessed = new Set(skills.map((skill) => skill.id));
  const seen = new Set<string>();

  return grades.filter((grade) => {
    if (!assessed.has(grade.skillId) || seen.has(grade.skillId)) return false;
    seen.add(grade.skillId);

    return true;
  });
}

function normalizeEvidence(text: string) {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, ' ')
    .trim();
}

export function findPracticeEvidenceTurn(evidence: string, transcript: TPracticeTurn[]) {
  const quote = normalizeEvidence(evidence);
  if (!quote) return -1;

  return transcript.findIndex((turn) => {
    if (turn.speaker !== 'agent') return false;

    return ` ${normalizeEvidence(turn.text)} `.includes(` ${quote} `);
  });
}

const GRADER_SYSTEM_PROMPT =
  'Bạn là chuyên gia đào tạo chăm sóc khách hàng qua điện thoại. Hãy chấm cuộc gọi luyện tập của NHÂN VIÊN (không chấm khách hàng), công bằng và cụ thể, dẫn chứng câu nói trong cuộc gọi. Lời nhân viên được chuyển từ giọng nói nên bỏ qua lỗi chính tả. Cuộc gọi quá ngắn hoặc chưa xử lý xong vấn đề thì kết quả thấp. Viết bằng tiếng Việt, xưng "bạn" với nhân viên.';

function scenarioSection(scenario: TPracticeScenario): string {
  return `## Tình huống
${scenario.title}
Khách hàng: ${scenario.customerName}${optionalSection('Kịch bản', scenario.persona)}${optionalSection('Thông tin ẩn của khách', scenario.hiddenContext)}${optionalSection('Mục tiêu của nhân viên', scenario.objective)}${optionalSection('Gợi ý cho nhân viên', scenario.tip)}`;
}

async function evaluateBySkills(
  scenario: TPracticeScenario,
  transcript: TPracticeTurn[],
  modelId: VoiceCallModelId,
  skills: RubricSkill[]
): Promise<TPracticeFeedback> {
  const difficulty = scenario.difficulty as TPracticeDifficulty;
  const criticalRules = (scenario.criticalErrors ?? '')
    .split(/\r?\n/)
    .map((rule) => rule.trim())
    .filter(Boolean)
    .slice(0, 5);
  const numberedRules = criticalRules.map((rule, index) => `${index + 1}. ${rule}`).join('\n');
  const prompt = `${scenarioSection(scenario)}

## Kỹ năng cần chấm theo mức
Với mỗi kỹ năng, chọn mức có mô tả khớp nhất với điều nhân viên thực sự đã nói và làm trong cuộc gọi. Chỉ chọn mức cao khi có câu nói làm căn cứ. Không suy đoán điều không có trong cuộc gọi.
${formatSkillRubric(skills)}${optionalSection('Lưu ý riêng của tình huống khi chấm', scenario.evaluationCriteria)}${optionalSection('Lỗi nghiêm trọng cần chuyển QA', numberedRules)}

## Nội dung cuộc gọi
${formatTranscript(transcript)}`;

  const { object } = await generateObject({
    model: createPracticeModel(modelId),
    schema: skillGradingSchema(skills, criticalRules),
    system: GRADER_SYSTEM_PROMPT,
    prompt,
    maxRetries: 1,
    providerOptions: PROVIDER_OPTIONS
  });

  const grades = keepAssessedSkills(skills, object.skills).flatMap((grade) => {
    const turnIndex = findPracticeEvidenceTurn(grade.evidence, transcript);
    if (turnIndex < 0) return [];

    return [{ ...grade, evidenceTurnIndex: turnIndex, level: capPracticeLevel(grade.level, difficulty) }];
  });
  const result = gradePracticeSkills(
    grades.map((grade) => grade.level),
    difficulty
  );
  const insufficientEvidence = grades.length !== skills.length;
  const findings = object.criticalFindings.flatMap(({ ruleIndex, evidence }) => {
    const rule = criticalRules[ruleIndex - 1];
    const evidenceTurnIndex = findPracticeEvidenceTurn(evidence, transcript);
    return rule && evidenceTurnIndex >= 0 ? [{ rule, evidence, evidenceTurnIndex }] : [];
  });

  return {
    score: result?.score ?? 0,
    passed: !insufficientEvidence && !findings.length && (result?.passed ?? false),
    insufficientEvidence,
    criticalFindings: findings,
    summary: object.summary,
    strengths: object.strengths,
    improvements: object.improvements,
    criteria: [],
    skills: grades
  };
}

/**
 * Grades a finished call. A scenario with skills is graded skill by skill against the level descriptors, and its
 * score and pass mark follow from those levels. A scenario without skills is graded against its free-text criteria.
 */
export async function evaluatePracticeCall(
  scenario: TPracticeScenario,
  transcript: TPracticeTurn[],
  modelId: VoiceCallModelId,
  skills: RubricSkill[] = []
): Promise<TPracticeFeedback> {
  if (skills.length) return evaluateBySkills(scenario, transcript, modelId, skills);

  const criteria = scenario.evaluationCriteria.trim() || DEFAULT_CRITERIA;
  const prompt = `${scenarioSection(scenario)}

## Tiêu chí chấm
${criteria}

## Nội dung cuộc gọi
${formatTranscript(transcript)}`;

  const { object } = await generateObject({
    model: createPracticeModel(modelId),
    schema: ZPracticeFeedback,
    system: GRADER_SYSTEM_PROMPT,
    prompt,
    maxRetries: 1,
    providerOptions: PROVIDER_OPTIONS
  });

  return { ...object, passed: object.score >= PRACTICE_LEGACY_PASS_SCORE };
}
