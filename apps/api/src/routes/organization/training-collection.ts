import { authMiddleware } from '@api/middlewares/auth';
import { orgMemberMiddleware } from '@api/middlewares/org-member';
import {
  changeTrainingCollection,
  createTrainingCollection,
  getAuthorCollections,
  getCollectionCoursePicker,
  getPublishedCollections,
  setLearnerCollectionSaved
} from '@api/services/course/training-collection';
import { handleError } from '@api/utils/errors';
import { Hono } from '@api/utils/hono';
import {
  ZTrainingCollection,
  ZTrainingCollectionParam,
  ZTrainingCollectionPicker,
  ZTrainingCollectionSaved,
  ZTrainingCollectionUpdate
} from '@cio/utils/validation/course';
import { zValidator } from '@hono/zod-validator';

export const trainingCollectionRouter = new Hono()
  .use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    await next();
  })
  .use('*', authMiddleware, orgMemberMiddleware)
  .get('/', async (c) => {
    try {
      const data = await getPublishedCollections(c.get('orgId')!, c.get('user')!.id);
      return c.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list published training collections');
    }
  })
  .get('/author', async (c) => {
    try {
      const data = await getAuthorCollections(c.get('orgId')!, c.get('user')!.id);
      return c.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to list training collections');
    }
  })
  .put('/:collectionId/saved', zValidator('param', ZTrainingCollectionParam), zValidator('json', ZTrainingCollectionSaved), async (c) => {
    try {
      const { collectionId } = c.req.valid('param');
      const { saved } = c.req.valid('json');
      const data = await setLearnerCollectionSaved(c.get('orgId')!, c.get('user')!.id, collectionId, saved);
      return c.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to change saved training collection');
    }
  })
  .get('/courses', zValidator('query', ZTrainingCollectionPicker), async (c) => {
    try {
      const { search, page } = c.req.valid('query');
      const data = await getCollectionCoursePicker(c.get('orgId')!, c.get('user')!.id, search, page);
      return c.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to search collection courses');
    }
  })
  .post('/author', zValidator('json', ZTrainingCollection), async (c) => {
    try {
      const data = await createTrainingCollection(c.get('orgId')!, c.get('user')!.id, c.req.valid('json'));
      return c.json({ success: true, data }, 201);
    } catch (error) {
      return handleError(c, error, 'Failed to create training collection');
    }
  })
  .put('/author/:collectionId', zValidator('param', ZTrainingCollectionParam), zValidator('json', ZTrainingCollectionUpdate), async (c) => {
    try {
      const { collectionId } = c.req.valid('param');
      const data = await changeTrainingCollection(c.get('orgId')!, c.get('user')!.id, collectionId, c.req.valid('json'));
      return c.json({ success: true, data }, 200);
    } catch (error) {
      return handleError(c, error, 'Failed to update training collection');
    }
  });
