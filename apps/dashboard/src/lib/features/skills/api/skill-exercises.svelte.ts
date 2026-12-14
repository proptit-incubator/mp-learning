import { BaseApiWithErrors, classroomio, type InferResponseType } from '$lib/utils/services/api';
import {
  ZSkillExerciseCreate,
  type TSkillExerciseAnswers,
  type TSkillExerciseDraftRequest,
  type TSkillExerciseQuestion,
  type TSkillExerciseStatus
} from '@cio/utils/validation/skills';
import { mapZodErrorsToTranslations } from '$lib/utils/validation';
import { snackbar } from '$features/ui/snackbar/store';

type GetSkillDetailRequest = (typeof classroomio.skills)[':skillId']['detail']['$get'];
type ListSkillExercisesRequest = (typeof classroomio.skills)[':skillId']['exercises']['$get'];
type CreateSkillExerciseRequest = (typeof classroomio.skills)[':skillId']['exercises']['$post'];
type DraftSkillExerciseRequest = (typeof classroomio.skills)[':skillId']['exercises']['draft']['$post'];
type UpdateSkillExerciseRequest = (typeof classroomio.skills.exercises)[':exerciseId']['$put'];
type DeleteSkillExerciseRequest = (typeof classroomio.skills.exercises)[':exerciseId']['$delete'];
type GetMyAttemptsRequest = (typeof classroomio.skills.exercises)[':exerciseId']['attempts']['me']['$get'];
type SubmitAttemptRequest = (typeof classroomio.skills.exercises)[':exerciseId']['attempts']['$post'];

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type SkillDetail = SuccessData<GetSkillDetailRequest>;
export type SkillDetailScenario = SkillDetail['scenarios'][number];
export type SkillDetailExercise = SkillDetail['exercises'][number];
export type SkillDetailCourse = SkillDetail['courses'][number];
export type SkillDetailHistoryItem = SkillDetail['history'][number];
export type ManagedSkillExercise = SuccessData<ListSkillExercisesRequest>[number];
export type MySkillExerciseAttempts = SuccessData<GetMyAttemptsRequest>;
export type LearnerSkillExercise = MySkillExerciseAttempts['exercise'];
export type LearnerSkillExerciseQuestion = LearnerSkillExercise['questions'][number];
export type SkillExerciseAttempt = SuccessData<SubmitAttemptRequest>;

export interface SkillExerciseDraft {
  title: string;
  description: string;
  level: number;
  passPercent: number;
  status: TSkillExerciseStatus;
  questions: TSkillExerciseQuestion[];
}

function errorCode(result: unknown): string | null {
  if (typeof result === 'object' && result !== null && 'code' in result) {
    return String(result.code);
  }

  return null;
}

class SkillExercisesApi extends BaseApiWithErrors {
  exercises = $state<ManagedSkillExercise[] | null>(null);
  isSaving = $state(false);
  isDrafting = $state(false);
  isSubmitting = $state(false);

  async getDetail(skillId: string): Promise<SkillDetail | null> {
    const result = await this.execute<GetSkillDetailRequest>({
      requestFn: () => classroomio.skills[':skillId'].detail.$get({ param: { skillId } }),
      logContext: 'fetching skill detail',
      onError: (error) => {
        if (errorCode(error) !== 'SKILL_NOT_FOUND') snackbar.error('skill_exercises.errors.load_failed');
      }
    });

    return result?.data ?? null;
  }

  async listExercises(skillId: string) {
    await this.execute<ListSkillExercisesRequest>({
      requestFn: () => classroomio.skills[':skillId'].exercises.$get({ param: { skillId } }),
      logContext: 'fetching skill exercises',
      onSuccess: (response) => {
        this.exercises = response.data;
      },
      onError: () => {
        this.exercises = [];
        snackbar.error('skill_exercises.errors.load_failed');
      }
    });
  }

  private reportSaveError(result: unknown) {
    if (errorCode(result) === 'SKILL_EXERCISE_EMPTY') {
      this.errors = { questions: 'skill_exercises.validation.empty' };

      return;
    }

    snackbar.error('skill_exercises.errors.save_failed');
  }

  /** Creates or updates an exercise of `skillId`, then reloads the list. Resolves true when saved. */
  async saveExercise(skillId: string, exerciseId: string | null, draft: SkillExerciseDraft): Promise<boolean> {
    this.resetErrors();
    const parsed = ZSkillExerciseCreate.safeParse(draft);
    if (!parsed.success) {
      this.errors = mapZodErrorsToTranslations(parsed.error);

      return false;
    }
    if (parsed.data.status === 'PUBLISHED' && !parsed.data.questions.length) {
      this.errors = { questions: 'skill_exercises.validation.empty' };

      return false;
    }

    this.isSaving = true;
    const result = exerciseId
      ? await this.execute<UpdateSkillExerciseRequest>({
          requestFn: () =>
            classroomio.skills.exercises[':exerciseId'].$put({ param: { exerciseId }, json: parsed.data }),
          logContext: 'updating skill exercise',
          onError: (error) => this.reportSaveError(error)
        })
      : await this.execute<CreateSkillExerciseRequest>({
          requestFn: () => classroomio.skills[':skillId'].exercises.$post({ param: { skillId }, json: parsed.data }),
          logContext: 'creating skill exercise',
          onError: (error) => this.reportSaveError(error)
        });
    this.isSaving = false;

    if (!result) return false;

    snackbar.success('skill_exercises.admin.saved');
    await this.listExercises(skillId);

    return true;
  }

  async deleteExercise(skillId: string, exerciseId: string): Promise<boolean> {
    const result = await this.execute<DeleteSkillExerciseRequest>({
      requestFn: () => classroomio.skills.exercises[':exerciseId'].$delete({ param: { exerciseId } }),
      logContext: 'deleting skill exercise',
      onError: () => snackbar.error('skill_exercises.errors.save_failed')
    });
    if (!result) return false;

    snackbar.success('skill_exercises.admin.deleted');
    await this.listExercises(skillId);

    return true;
  }

  /** Asks AI for questions at one level of the skill. Resolves null after showing an error. */
  async draftQuestions(skillId: string, request: TSkillExerciseDraftRequest): Promise<TSkillExerciseQuestion[] | null> {
    this.isDrafting = true;
    const result = await this.execute<DraftSkillExerciseRequest>({
      requestFn: () => classroomio.skills[':skillId'].exercises.draft.$post({ param: { skillId }, json: request }),
      logContext: 'drafting skill exercise',
      onError: (error) =>
        snackbar.error(
          errorCode(error) === 'AI_DISABLED'
            ? 'skill_exercises.errors.ai_disabled'
            : 'skill_exercises.errors.draft_failed'
        )
    });
    this.isDrafting = false;

    return result?.data ?? null;
  }

  async getMyAttempts(exerciseId: string): Promise<MySkillExerciseAttempts | null> {
    const result = await this.execute<GetMyAttemptsRequest>({
      requestFn: () => classroomio.skills.exercises[':exerciseId'].attempts.me.$get({ param: { exerciseId } }),
      logContext: 'fetching skill exercise attempts',
      onError: (error) => {
        if (errorCode(error) !== 'SKILL_EXERCISE_NOT_FOUND') snackbar.error('skill_exercises.errors.load_failed');
      }
    });

    return result?.data ?? null;
  }

  async submit(exerciseId: string, answers: TSkillExerciseAnswers): Promise<SkillExerciseAttempt | null> {
    this.isSubmitting = true;
    const result = await this.execute<SubmitAttemptRequest>({
      requestFn: () =>
        classroomio.skills.exercises[':exerciseId'].attempts.$post({ param: { exerciseId }, json: { answers } }),
      logContext: 'submitting skill exercise',
      onError: (error) =>
        snackbar.error(
          errorCode(error) === 'AI_DISABLED'
            ? 'skill_exercises.errors.ai_disabled'
            : 'skill_exercises.errors.submit_failed'
        )
    });
    this.isSubmitting = false;

    return result?.data ?? null;
  }
}

export const skillExercisesApi = new SkillExercisesApi();
