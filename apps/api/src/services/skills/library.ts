import { generateObject } from 'ai';
import {
  getSkill,
  getSkillsByIds,
  insertSkill,
  isSkillNameTaken,
  listSkills,
  updateSkill
} from '@cio/db/queries/skills';
import {
  ZSkillDraft,
  type TSkillCreate,
  type TSkillDraft,
  type TSkillDraftRequest,
  type TSkillUpdate
} from '@cio/utils/validation/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { getPracticeAiSettings } from '@api/services/practice/ai-settings';
import {
  createPracticeModel,
  isPracticeModelConfigured,
  PROVIDER_OPTIONS
} from '@api/services/practice/customer-agent';

function nameTaken(): never {
  throw new AppError('A skill with this name already exists', ErrorCodes.SKILL_NAME_TAKEN, 409, 'name');
}

export async function listOrganizationSkills(orgId: string, includeArchived: boolean) {
  return listSkills(orgId, includeArchived);
}

export async function createOrganizationSkill(orgId: string, actorId: string, data: TSkillCreate) {
  if (await isSkillNameTaken(orgId, data.name)) nameTaken();

  return insertSkill(orgId, actorId, data);
}

export async function updateOrganizationSkill(orgId: string, skillId: string, data: TSkillUpdate) {
  if (data.name && (await isSkillNameTaken(orgId, data.name, skillId))) nameTaken();

  if (data.status === 'ACTIVE') {
    const current = await getOrganizationSkill(orgId, skillId);
    const descriptors = data.levelDescriptors ?? current.levelDescriptors;
    if (current.status === 'DRAFT' && (descriptors.length !== 4 || descriptors.some((text) => !text.trim()))) {
      throw new AppError('Describe all four skill levels before publishing', ErrorCodes.VALIDATION_ERROR, 400, 'levelDescriptors');
    }
  }

  const skill = await updateSkill(orgId, skillId, data);
  if (!skill) throw new AppError('Skill not found', ErrorCodes.SKILL_NOT_FOUND, 404);

  return skill;
}

export async function getOrganizationSkill(orgId: string, skillId: string) {
  const skill = await getSkill(orgId, skillId);
  if (!skill) throw new AppError('Skill not found', ErrorCodes.SKILL_NOT_FOUND, 404);

  return skill;
}

/** Throws 400 unless every id is an active skill of `orgId`. Returns the skills in the order given. */
export async function requireActiveSkills(orgId: string, skillIds: string[], field = 'skillIds') {
  const unique = [...new Set(skillIds)];
  const skills = await getSkillsByIds(orgId, unique);
  const active = new Map(skills.filter((skill) => skill.status === 'ACTIVE').map((skill) => [skill.id, skill]));

  if (active.size !== unique.length) {
    throw new AppError('Unknown or archived skill', ErrorCodes.VALIDATION_ERROR, 400, field);
  }

  return unique.map((id) => active.get(id)!);
}

const DRAFT_SYSTEM_PROMPT = `Bạn giúp chuyên viên đào tạo (L&D) viết KHUNG NĂNG LỰC cho nhân viên một doanh nghiệp Việt Nam.

Với một kỹ năng, hãy viết:
- description: 1–2 câu nói kỹ năng này là gì và vì sao quan trọng trong công việc.
- levelDescriptors: đúng 4 câu, theo thứ tự mức 1 Đang học, 2 Cơ bản, 3 Thành thạo, 4 Xuất sắc.

Quy tắc cho câu mô tả mức:
- Mô tả HÀNH VI QUAN SÁT ĐƯỢC khi người đó làm việc (nói gì, làm gì, kết quả ra sao), không dùng tính từ chung chung như "khá", "giỏi", "tốt".
- Mỗi mức khác mức liền kề ở điều cụ thể, người chấm phân biệt được khi nghe một cuộc gọi hay xem một sản phẩm công việc.
- Mức 3 Thành thạo là chuẩn của một nhân viên chính thức làm tốt việc. Mức 4 Xuất sắc là người đủ giỏi để kèm người khác.
- Mỗi câu tối đa khoảng 40 từ, tiếng Việt tự nhiên, không markdown.`;

/** Drafts a skill description and four behavioral level descriptors with AI, for L&D to edit. */
export async function draftSkillDescriptors(orgId: string, request: TSkillDraftRequest): Promise<TSkillDraft> {
  const { adminAssistantModel, voiceCallModel } = await getPracticeAiSettings(orgId);
  const modelId =
    !isPracticeModelConfigured(adminAssistantModel) && isPracticeModelConfigured(voiceCallModel)
      ? voiceCallModel
      : adminAssistantModel;
  const prompt = [
    `Kỹ năng: ${request.name}`,
    request.category ? `Nhóm: ${request.category}` : '',
    request.description ? `Mô tả hiện có: ${request.description}` : '',
    request.jobContext ? `Bối cảnh công việc: ${request.jobContext}` : ''
  ]
    .filter(Boolean)
    .join('\n');

  const model = createPracticeModel(modelId);

  try {
    const { object } = await generateObject({
      model,
      schema: ZSkillDraft,
      system: DRAFT_SYSTEM_PROMPT,
      prompt,
      maxRetries: 1,
      providerOptions: PROVIDER_OPTIONS
    });

    return object;
  } catch (error) {
    console.error('skill draft failed:', error);
    throw new AppError('AI could not draft this skill', ErrorCodes.SKILL_DRAFT_FAILED, 502);
  }
}
