import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';
import type {
  CommunityQuestionSuccess,
  CommunityQuestionsSuccess,
  CreateCommentData,
  CreateCommentRequest,
  CreateCommunityQuestionRequest,
  UpdateQuestionRequest,
  UpvotePostRequest,
  VerifyCommunityAnswerRequest
} from '../utils/types';
import {
  ZCommunityComment,
  ZCommunityQuestionUpdate,
  ZCreateCommunityQuestion,
  ZVerifyCommunityAnswer
} from '@cio/utils/validation/community';
import { basePath, isStudentExperience } from '$lib/utils/store/app';

import type { TCreateCommunityQuestion } from '@cio/utils/validation/community';
import { coursesApi } from '$features/course/api/courses.svelte';
import { currentCommunityQuestion } from '../utils/store';
import { currentOrg as currentOrgStore } from '$lib/utils/store/org';
import { generateSlug } from '@cio/utils/functions';
import { get } from 'svelte/store';
import { goto } from '$app/navigation';
import { mapZodErrorsToTranslations } from '$lib/utils/validation';
import { profile as profileStore } from '$lib/utils/store/user';
import { resolve } from '$app/paths';
import { snackbar } from '$features/ui/snackbar/store';

type EditContent = {
  title: string;
  body: string;
  courseId: string;
};
type DeleteCommentState = {
  shouldDelete: boolean;
  commentId: string;
};

/**
 * API class for Organization Community
 */
class CommunityApi extends BaseApiWithErrors {
  questions: CommunityQuestionsSuccess['data'] = $state([]);
  question: CommunityQuestionSuccess['data'] | null = $state(null);
  questionContext = $state('');
  questionUnavailable = $state(false);
  verificationPending = $state(false);
  private questionLoadVersion = 0;
  private questionContextVersion = 0;
  courses = $state<{ title: string; id: string }[]>([]);
  isEditMode = $state(false);
  isEditing = $state(false);
  isCommenting = $state(false);
  editContent = $state<EditContent>({
    title: '',
    body: '',
    courseId: ''
  });

  comment = $state('');
  deleteCommentState = $state<DeleteCommentState>({
    shouldDelete: false,
    commentId: ''
  });
  answer = $state<CreateCommentData>({
    authorId: 0,
    body: '',
    courseId: '',
    courseTitle: '',
    createdAt: '',
    id: 0,
    slug: '',
    title: '',
    votes: 0
  });

  /**
   * Fetches community questions for an organization
   * Handles API call, success/error handling, and navigation
   * @param orgId Organization ID
   */
  async fetchCommunityQuestions({ orgId }: { orgId: string }) {
    await this.execute<typeof classroomio.community.$get>({
      requestFn: () => classroomio.community.$get({ query: { orgId } }),
      logContext: 'fetching community questions',
      onSuccess: (response) => {
        this.questions = response.data;
      },
      onError: (result) => {
        console.error('Error loading community questions:', result);
        goto(resolve(`${get(basePath)}/community`, {}));
      }
    });
  }

  matchesQuestionContext(slug: string, organizationId: string, profileId: string) {
    return this.questionContext === JSON.stringify([organizationId, profileId, slug]);
  }

  openQuestion(
    slug: string,
    organizationId: string,
    profileId: string,
    initial?: CommunityQuestionSuccess['data'] | null
  ) {
    this.questionContextVersion++;
    this.questionContext = JSON.stringify([organizationId, profileId, slug]);
    this.questionUnavailable = false;
    this.verificationPending = false;
    this.isCommenting = false;
    this.isEditing = false;
    this.exitEditMode();
    this.deleteCommentState.shouldDelete = false;
    this.deleteCommentState.commentId = '';
    this.comment = '';
    this.question =
      initial?.organizationId === organizationId && initial.viewerProfileId === profileId && initial.slug === slug
        ? initial
        : null;
    currentCommunityQuestion.set({ title: this.question?.title ?? '' });
    void this.fetchCommunityQuestion({ slug });
  }

  closeQuestion(slug: string, organizationId: string, profileId: string) {
    if (!this.matchesQuestionContext(slug, organizationId, profileId)) return;

    this.questionLoadVersion++;
    this.questionContextVersion++;
    this.questionContext = '';
    this.question = null;
    this.verificationPending = false;
    currentCommunityQuestion.set({ title: '' });
  }

  async fetchCommunityQuestion({ slug }: { slug: string }) {
    const organizationId = get(currentOrgStore).id;
    const profileId = get(profileStore).id;
    if (!organizationId || !profileId || !this.matchesQuestionContext(slug, organizationId, profileId)) return;

    const version = ++this.questionLoadVersion;
    this.questionUnavailable = false;
    const response = await this.execute<(typeof classroomio.community)[':slug']['$get']>({
      requestFn: () => classroomio.community[':slug'].$get({ param: { slug } }),
      logContext: 'fetching community question'
    });
    if (
      version !== this.questionLoadVersion ||
      !this.matchesQuestionContext(slug, get(currentOrgStore).id, get(profileStore).id ?? '')
    ) {
      return;
    }

    const data = response?.data;
    if (!data || data.organizationId !== organizationId || data.viewerProfileId !== profileId || data.slug !== slug) {
      this.question = null;
      this.questionUnavailable = true;
      currentCommunityQuestion.set({ title: '' });
      return;
    }

    this.question = data;
    currentCommunityQuestion.set({ title: data.title });
  }

  async verifyAnswer(answerId: string | null) {
    const question = this.question;
    const organizationId = get(currentOrgStore).id;
    const profileId = get(profileStore).id;
    if (
      !question?.canVerifyAnswer ||
      !question.slug ||
      !profileId ||
      !this.matchesQuestionContext(question.slug, organizationId, profileId) ||
      this.verificationPending
    ) {
      return;
    }

    const result = ZVerifyCommunityAnswer.safeParse({ answerId });
    if (!result.success) {
      snackbar.error('community.verification.failed');
      return;
    }

    const contextVersion = this.questionContextVersion;
    this.verificationPending = true;
    const response = await this.execute<VerifyCommunityAnswerRequest>({
      requestFn: () =>
        classroomio.community[':id']['verified-answer'].$put({
          param: { id: String(question.id) },
          json: result.data
        }),
      logContext: 'verifying community answer'
    });
    if (
      contextVersion !== this.questionContextVersion ||
      !this.matchesQuestionContext(question.slug, get(currentOrgStore).id, get(profileStore).id ?? '')
    ) {
      return;
    }

    this.verificationPending = false;
    if (!response?.data) {
      snackbar.error('community.verification.failed');
      void this.fetchCommunityQuestion({ slug: question.slug });
      return;
    }

    if (this.question?.id === question.id) {
      this.question.acceptedAnswerId = response.data.acceptedAnswerId;
      snackbar.success(response.data.acceptedAnswerId ? 'community.verification.saved' : 'community.verification.cleared');
      void this.fetchCommunityQuestion({ slug: question.slug });
    }
  }

  /**
   * Creates a new community question
   * Handles validation, API call, success/error handling, and navigation
   * @param fields User-provided fields (title, body, courseId)
   */
  async createQuestion(fields: TCreateCommunityQuestion) {
    const result = ZCreateCommunityQuestion.safeParse(fields);
    if (!result.success) {
      this.errors = mapZodErrorsToTranslations(result.error, 'community');
      return;
    }

    const slug = generateSlug(fields.title, { appendTimestamp: true });
    const currentOrg = get(currentOrgStore);
    const profile = get(profileStore);

    if (!currentOrg?.id || !profile?.id) {
      snackbar.error('snackbar.community.error.missing_context');
      return;
    }

    await this.execute<CreateCommunityQuestionRequest>({
      requestFn: () =>
        classroomio.community.$post({
          json: {
            title: result.data.title,
            body: result.data.body,
            courseId: result.data.courseId || '',
            organizationId: currentOrg.id,
            authorProfileId: profile.id,
            votes: 0,
            slug
          }
        }),
      logContext: 'creating community question',
      onSuccess: (response) => {
        const questionData = Array.isArray(response.data) ? response.data[0] : response.data;
        const questionSlug = questionData?.slug || slug;

        // Show success message
        snackbar.success('snackbar.community.success.question_submitted');

        // Navigate to the question based on context
        const path = get(basePath);
        goto(resolve(`${path}/community/${questionSlug}`, {}));

        // Mark as successful
        this.success = true;
        this.errors = {};
      },
      onError: (result) => {
        console.error('Error creating question:', result);
        snackbar.error('snackbar.community.error.try_again');
        if (typeof result !== 'string' && 'error' in result) {
          this.handleValidationError(result);
        }
      }
    });
  }

  /**
   * Creates a comment for a community question
   * Handles validation, API call, and success/error handling
   * Uses this.comment state for the comment body
   * @param questionId Question ID
   * @param onSuccess Optional callback to execute on successful comment creation
   */
  async createComment(questionId: number, onSuccess?: () => void) {
    const contextVersion = this.questionContextVersion;
    const profile = get(profileStore);
    if (!profile?.id) {
      snackbar.error('snackbar.community.error.missing_context');
      return;
    }

    const result = ZCommunityComment.safeParse({
      body: this.comment,
      authorProfileId: profile.id,
      votes: 0
    });

    if (!result.success) {
      this.errors = mapZodErrorsToTranslations(result.error, 'community');
      return;
    }

    this.isCommenting = true;
    await this.execute<CreateCommentRequest>({
      requestFn: () =>
        classroomio.community[':id'].comment.$post({
          param: { id: String(questionId) },
          json: {
            body: result.data.body,
            authorProfileId: result.data.authorProfileId,
            votes: result.data.votes
          }
        }),
      logContext: 'submitting comment',
      onSuccess: (response) => {
        if (contextVersion !== this.questionContextVersion) return;

        if (response.data) {
          this.answer = response.data;

          // Show success message
          snackbar.success('snackbar.community.success.comment_submitted');

          // Refetch the question to get updated comments with proper structure
          if (this.question && this.question.slug) {
            this.fetchCommunityQuestion({ slug: this.question.slug });
          }

          // Call the onSuccess callback if provided
          onSuccess?.();
        }

        // Mark as successful
        this.success = true;
        this.errors = {};
        this.isCommenting = false;
      },
      onError: (result) => {
        if (contextVersion !== this.questionContextVersion) return;

        console.error('Error creating comment:', result);
        snackbar.error('snackbar.community.error.comment_failed');
        if (typeof result !== 'string' && 'error' in result) {
          this.handleValidationError(result);
        }
        this.isCommenting = false;
      }
    });
  }

  /**
   * Upvotes a post (question or comment)
   * Handles API call and updates local state with returned vote count
   * @param id Post ID
   * @param isQuestion Boolean indicating if it's a question
   */
  async upvotePost({ id, isQuestion }: { id: number | string; isQuestion: boolean }) {
    await this.execute<UpvotePostRequest>({
      requestFn: () =>
        classroomio.community[':id'].upvote.$post({
          param: { id: id.toString() },
          json: { isQuestion }
        }),
      logContext: 'upvoting post',
      onSuccess: (response) => {
        // Update local question state with the vote count returned from backend
        if (this.question && response.data) {
          const newVoteCount = response.data.votes;
          if (isQuestion && String(this.question.id) === String(id)) {
            this.question.votes = newVoteCount;
          } else if (!isQuestion) {
            // Update comment votes
            this.question.comments = this.question.comments.map((comment) => {
              if (String(comment.id) === String(id)) {
                return { ...comment, votes: newVoteCount };
              }
              return comment;
            });
          }
        }
      },
      onError: (result) => {
        console.error('Error upvoting post:', result);
        snackbar.error('snackbar.community.error.try_again');
      }
    });
  }

  /**
   * Updates a community question
   * Handles validation, API call, and success/error handling
   * @param questionId Question ID
   * @param fields User-provided fields (title, body, courseId)
   */
  async updateQuestion(questionId: number, fields: { title: string; body: string; courseId?: string }) {
    const contextVersion = this.questionContextVersion;
    const result = ZCommunityQuestionUpdate.safeParse({
      title: fields.title,
      body: fields.body,
      courseId: fields.courseId || ''
    });

    if (!result.success) {
      this.errors = mapZodErrorsToTranslations(result.error, 'community');
      return;
    }

    this.isEditing = true;
    await this.execute<UpdateQuestionRequest>({
      requestFn: () =>
        classroomio.community[':id'].$put({
          param: { id: String(questionId) },
          json: {
            title: result.data.title,
            body: result.data.body,
            courseId: result.data.courseId
          }
        }),
      logContext: 'updating community question',
      onSuccess: () => {
        if (contextVersion !== this.questionContextVersion) return;

        if (this.question) {
          this.question = { ...this.question, ...result.data };
        }

        console.log('this.question', this.question);

        // Show success message
        snackbar.success('snackbar.community.success.question_updated');

        // Exit edit mode on successful update
        this.exitEditMode();

        // Mark as successful
        this.success = true;
        this.errors = {};
        this.isEditing = false;
      },
      onError: (result) => {
        if (contextVersion !== this.questionContextVersion) return;

        console.error('Error updating question:', result);
        snackbar.error('snackbar.community.error.update_failed');
        if (typeof result !== 'string' && 'error' in result) {
          this.handleValidationError(result);
        }
        this.isEditing = false;
      }
    });
  }

  /**
   * Enters edit mode and initializes edit content with question data
   * @param question Question data to populate edit form
   */
  enterEditMode(question: { title: string | null; body: string | null; courseId?: string }) {
    this.isEditMode = true;
    this.editContent = {
      title: question.title || '',
      body: question.body || '',
      courseId: question.courseId || ''
    };
  }

  /**
   * Exits edit mode and resets edit content
   */
  exitEditMode() {
    this.isEditMode = false;
    this.editContent = {
      title: '',
      body: '',
      courseId: ''
    };
  }

  /**
   * Deletes a question by its ID (including all comments)
   * Handles API call, success/error handling, and navigation
   * @param questionId Question ID
   */
  async deleteQuestion(questionId: string) {
    await this.execute<(typeof classroomio.community)[':id']['$delete']>({
      requestFn: () => classroomio.community[':id'].$delete({ param: { id: questionId } }),
      logContext: 'deleting community question',
      onSuccess: () => {
        // Show success message
        snackbar.success('snackbar.community.success.success_delete');

        // Navigate back to community page based on context
        const path = get(basePath);
        goto(resolve(`${path}/community`, {}));

        // Mark as successful
        this.success = true;
      },
      onError: (result) => {
        console.error('Error deleting question:', result);
        snackbar.error('snackbar.community.error.delete_failed');
      }
    });
  }

  /**
   * Deletes a comment by its ID
   * Handles API call and success/error handling
   * Resets deleteComment state on success
   * @param commentId Comment ID
   */
  async deleteComment(commentId: string) {
    const contextVersion = this.questionContextVersion;
    await this.execute<(typeof classroomio.community)[':id']['comment']['$delete']>({
      requestFn: () =>
        classroomio.community[':id'].comment.$delete({
          param: { id: commentId }
        }),
      logContext: 'deleting community comment',
      onSuccess: () => {
        if (contextVersion !== this.questionContextVersion) return;

        // Remove comment from local state
        if (this.question) {
          this.question.comments = this.question.comments.filter((comment) => String(comment.id) !== commentId);
          if (this.question.acceptedAnswerId === commentId) this.question.acceptedAnswerId = null;
          if (this.question.slug) void this.fetchCommunityQuestion({ slug: this.question.slug });
        }

        // Reset delete comment state
        this.deleteCommentState.shouldDelete = false;
        this.deleteCommentState.commentId = '';

        // Show success message
        snackbar.success('snackbar.community.success.success_delete');

        // Mark as successful
        this.success = true;
      },
      onError: (result) => {
        console.error('Error deleting comment:', result);
        snackbar.error('snackbar.community.error.delete_failed');
      }
    });
  }

  /**
   * Fetches courses for the organization
   * Checks store first, then fetches if needed
   * @param userId User ID
   * @param orgId Organization ID
   */
  async fetchCoursesForOrg(userId: string | null, orgId: string) {
    if (this.courses.length || !userId || !orgId) return;

    const isStudent = get(isStudentExperience);

    if (isStudent) {
      const response = await coursesApi.getEnrolledCourses();

      if (response?.success && response?.data) {
        this.courses = response.data.map((course) => ({
          id: course.id,
          title: course.title
        }));
      }
    } else {
      const response = await coursesApi.getOrgCourses();

      if (response?.success && response?.data) {
        this.courses = response.data.map((course) => ({
          id: course.id,
          title: course.title
        }));
      }
    }
  }
}

export const communityApi = new CommunityApi();
