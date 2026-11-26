import { error } from '@sveltejs/kit';
import { ZQuickReferenceReviewQuery } from '@cio/utils/validation/course';
import type { QuickReferenceReviewQueueSuccess } from '$features/course/utils/types';
import { classroomio, getApiHeaders } from '$lib/utils/services/api';
import { safeServerApi } from '$lib/utils/services/api/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, locals, cookies, url, setHeaders }) => {
  setHeaders({ 'cache-control': 'private, no-store' });
  const { orgId } = await parent();
  if (!locals.user?.id) error(401);
  if (!orgId) error(403);

  const parsed = ZQuickReferenceReviewQuery.safeParse({
    filter: url.searchParams.get('filter') ?? undefined,
    page: url.searchParams.get('page') ?? undefined
  });
  if (!parsed.success) error(400);

  const { filter, page } = parsed.data;
  const headers = getApiHeaders(cookies, orgId);
  const query = { filter, page: String(page) };
  const result = await safeServerApi<QuickReferenceReviewQueueSuccess>(() =>
    classroomio.organization['quick-reference']['review-queue'].$get({ query }, headers)
  );
  if (!result.ok && (result.status === 401 || result.status === 403)) error(result.status);

  return { filter, page, queue: result.ok ? result.body.data : null };
};
