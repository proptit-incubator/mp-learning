import * as z from 'zod';

const id = z.uuid().transform((value) => value.toLowerCase());
const label = z.string().trim().min(1).max(300);
const option = z.strictObject({ id, text: label });
const question = z.strictObject({
  id,
  sectionId: id,
  text: label,
  options: z.array(option).min(2).max(6),
  correctOptionId: id
});

export const ZRenewalDiagnosticConfig = z
  .strictObject({ questions: z.array(question).min(1).max(12) })
  .superRefine((config, context) => {
    const questions = new Set<string>();
    const options = new Set<string>();
    for (const item of config.questions) {
      if (questions.has(item.id)) context.addIssue({ code: 'custom', message: 'Duplicate question ID' });
      questions.add(item.id);
      for (const choice of item.options) {
        if (options.has(choice.id)) context.addIssue({ code: 'custom', message: 'Duplicate option ID' });
        options.add(choice.id);
      }
      if (!item.options.some((choice) => choice.id === item.correctOptionId)) {
        context.addIssue({ code: 'custom', message: 'Correct option must belong to its question' });
      }
    }
  });

export const ZRenewalDiagnosticAuthor = z.strictObject({ config: ZRenewalDiagnosticConfig.nullable() });
export const ZRenewalDiagnosticSubmit = z.strictObject({
  revision: id,
  answers: z
    .array(z.strictObject({ questionId: id, optionId: id }))
    .min(1)
    .max(12)
});
export type RenewalDiagnosticConfig = z.infer<typeof ZRenewalDiagnosticConfig>;
