import { zValidator } from '@hono/zod-validator';
import { bodyLimit } from 'hono/body-limit';
import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import { getCoachStudio, saveCoachStudio, sendCoachTurn, ZCoachTurn } from '@api/services/coach';
import { ZCoachStudioSave } from '@cio/utils/validation/practice';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import { transcribeCoachVoice, voiceCoachReply, ZCoachVoice } from '@api/services/coach-voice';

export const coachRouter = new Hono()
  .use('*', authMiddleware, orgMemberMiddleware)
  .get('/studio', async (context) => {
    try {
      const data = await getCoachStudio(context.req.header('cio-org-id')!, context.get('user')!.id);
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to load Coach Studio');
    }
  })
  .put('/studio', bodyLimit({ maxSize: 300_000 }), zValidator('json', ZCoachStudioSave), async (context) => {
    try {
      const data = await saveCoachStudio(
        context.req.header('cio-org-id')!,
        context.get('user')!.id,
        context.req.valid('json')
      );
      return context.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to save Coach Studio');
    }
  })
  .post('/turn', bodyLimit({ maxSize: 140_000 }), zValidator('json', ZCoachTurn), async (context) => {
    try {
      const orgId = context.req.header('cio-org-id')!;
      const input = context.req.valid('json');
      const result = await sendCoachTurn(orgId, context.get('user')!.id, input);
      const audio = input.voice && input.locale === 'vi' ? await voiceCoachReply(orgId, result.text) : null;
      return context.json({ success: true, data: { ...result, audio } }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to generate coaching feedback');
    }
  })
  .post('/transcribe', bodyLimit({ maxSize: 350_000 }), zValidator('json', ZCoachVoice), async (context) => {
    try {
      const orgId = context.req.header('cio-org-id')!;
      const text = await transcribeCoachVoice(orgId, context.get('user')!.id, context.req.valid('json').audio);
      return context.json({ success: true, data: { text } }, 200);
    } catch (error) {
      return handleError(context, error, 'Failed to transcribe coaching message');
    }
  });
