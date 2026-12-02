import { generateObject } from 'ai';
import * as z from 'zod';

import { claimOfficeReviewAiSet, finishOfficeReviewAiSet, listOfficeLessonsForAiReview } from '@cio/db/queries/office';
import {
  OFFICE_REVIEW_AI_MIN_CONTENT,
  OFFICE_REVIEW_AI_OPTIONS,
  OFFICE_REVIEW_AI_QUESTIONS_PER_LESSON,
  officeLessonPlainText
} from '@cio/utils/functions/office-review';

import { getPracticeAiSettings } from '@api/services/practice/ai-settings';
import {
  createPracticeModel,
  isPracticeModelConfigured,
  PROVIDER_OPTIONS
} from '@api/services/practice/customer-agent';

/** Lessons whose questions are written per request; the rest wait for the next open, so no request waits long. */
const LESSONS_PER_RUN = 2;

const SYSTEM_PROMPT = `Bạn soạn câu hỏi ÔN TẬP NHANH cho nhân viên vừa học xong một bài học nội bộ.

Viết đúng ${OFFICE_REVIEW_AI_QUESTIONS_PER_LESSON} câu hỏi trắc nghiệm, mỗi câu ${OFFICE_REVIEW_AI_OPTIONS} lựa chọn và chỉ MỘT đáp án đúng.
- Chỉ hỏi điều có trong nội dung bài học được cung cấp. Không hỏi kiến thức ngoài bài, không bịa số liệu, chính sách hay quy trình.
- Hỏi ý quan trọng giúp làm việc tốt hơn (khái niệm, bước làm, lưu ý, tình huống áp dụng), không hỏi chi tiết vụn vặt như tên tác giả hay số trang.
- Câu hỏi ngắn, rõ, tự đứng được khi không có bài học bên cạnh.
- Các lựa chọn sai phải hợp lý, cùng kiểu và độ dài gần bằng đáp án đúng; không dùng "Tất cả các ý trên" hay "Không có ý nào".
- Viết bằng đúng ngôn ngữ của bài học. Không dùng markdown.
- correctIndex là vị trí (bắt đầu từ 0) của đáp án đúng trong options; đặt đáp án đúng ở vị trí ngẫu nhiên.`;

const ZGeneratedQuestions = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().trim().min(5).max(400),
        options: z.array(z.string().trim().min(1).max(200)).length(OFFICE_REVIEW_AI_OPTIONS),
        correctIndex: z
          .number()
          .int()
          .min(0)
          .max(OFFICE_REVIEW_AI_OPTIONS - 1)
      })
    )
    .min(1)
    .max(OFFICE_REVIEW_AI_QUESTIONS_PER_LESSON)
});

/** People whose lessons are being written for right now, so one person's opens never start a second run. */
const running = new Set<string>();

/**
 * Has AI write review questions for up to two lessons the person completed that have none yet. Each lesson's
 * questions are written once for the whole organization and used as they are. Runs in the background: failures are
 * recorded and retried a day later, and nothing happens while the organization has no AI model configured.
 */
export async function writeOfficeReviewAiQuestions(organizationId: string, profileId: string): Promise<number> {
  const runKey = `${organizationId}:${profileId}`;
  if (running.has(runKey)) return 0;

  running.add(runKey);
  try {
    const { adminAssistantModel } = await getPracticeAiSettings(organizationId);
    if (!isPracticeModelConfigured(adminAssistantModel)) return 0;

    const lessons = await listOfficeLessonsForAiReview(organizationId, profileId, LESSONS_PER_RUN);
    let written = 0;
    for (const lesson of lessons) {
      const setId = await claimOfficeReviewAiSet(organizationId, lesson.lessonId);
      if (!setId) continue;

      const text = officeLessonPlainText(lesson.content);
      if (text.length < OFFICE_REVIEW_AI_MIN_CONTENT) {
        await finishOfficeReviewAiSet(setId, { status: 'EMPTY', questions: [], model: null });
        continue;
      }

      try {
        const { object } = await generateObject({
          model: createPracticeModel(adminAssistantModel),
          schema: ZGeneratedQuestions,
          system: SYSTEM_PROMPT,
          prompt: `# ${lesson.title}\n\n${text}`,
          maxRetries: 1,
          providerOptions: PROVIDER_OPTIONS
        });
        const questions = object.questions.filter(
          (question) => new Set(question.options.map((option) => option.toLowerCase())).size === question.options.length
        );
        await finishOfficeReviewAiSet(setId, {
          status: questions.length ? 'READY' : 'EMPTY',
          questions,
          model: adminAssistantModel
        });
        written += questions.length;
      } catch (error) {
        console.error('office review AI questions failed:', error);
        await finishOfficeReviewAiSet(setId, { status: 'FAILED', questions: [], model: adminAssistantModel });
      }
    }

    return written;
  } catch (error) {
    console.error('office review AI questions failed:', error);

    return 0;
  } finally {
    running.delete(runKey);
  }
}
