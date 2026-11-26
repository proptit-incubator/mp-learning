import { randomUUID } from 'node:crypto';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

const collectionsPath = '/organization/training-collections';

test('employees privately save and unsave available training collections through the API', async () => {
  test.setTimeout(120_000);
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const clients: APIRequestContext[] = [];
  const sql = database();
  const headers = { 'cio-org-id': admin.organizationId };

  async function createLearner(prefix: string) {
    const code = `${prefix}-${suffix}`;
    const employee = await createEmployee(admin, {
      code,
      name: `Nhân viên kiểm thử ${code}`,
      email: `${code.toLowerCase()}@e2e.test`
    });
    const password = `${randomUUID()}Aa1!`;
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    const api = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
    clients.push(api);
    expect((await api.post('/api/auth/sign-in/email', { data: { email: code, password } })).ok()).toBe(true);
    const session = { api, organizationId: admin.organizationId };
    const updated = await apiCall<{ profile: { id: string; locale: string } }>(session, 'put', '/account/profile', {
      locale: 'vi'
    });
    expect(updated.profile.locale).toBe('vi');
    return { session, employeeId: employee.employeeId, profileId: updated.profile.id };
  }

  async function listCollections(api: APIRequestContext) {
    const response = await api.get(`/proxy${collectionsPath}`, { headers });
    expect(response.ok(), await response.text()).toBe(true);
    expect(response.headers()['cache-control']).toContain('private, no-store');
    const { data } = await response.json();
    return data as { id: string; title: string; saved: boolean; canSave: boolean }[];
  }

  try {
    const learner = await createLearner('COL-SAVE');
    const other = await createLearner('COL-OTHER');
    const courseTitle = `Giao tiếp với khách hàng ${suffix}`;
    const courseId = await createCourse(admin, courseTitle);
    const secondCourseId = await createCourse(admin, `Xử lý phản hồi ${suffix}`);
    for (const id of [courseId, secondCourseId]) {
      await apiCall(admin, 'put', `/course/${id}`, { metadata: { allowSelfEnrollment: true } });
    }

    const collection = {
      title: `Kỹ năng chăm sóc khách hàng ${suffix}`,
      description: 'Ôn lại cách lắng nghe và trao đổi với khách hàng.',
      courseIds: [courseId]
    };
    const second = {
      title: `Kỹ năng xử lý phản hồi và phối hợp giải quyết tình huống phức tạp khi chăm sóc khách hàng ${suffix}`,
      description: '',
      courseIds: [secondCourseId]
    };
    const draft = { title: `Bộ sưu tập nháp ${suffix}`, description: '', courseIds: [courseId] };

    async function createCollection(fields: typeof collection, published: boolean) {
      const { data } = await apiCall<{ data: { id: string } }>(admin, 'post', `${collectionsPath}/author`, fields);
      if (published) {
        await apiCall(admin, 'put', `${collectionsPath}/author/${data.id}`, {
          action: 'publish',
          revision: 1,
          collection: fields
        });
      }
      return data.id;
    }

    const collectionId = await createCollection(collection, true);
    const secondId = await createCollection(second, true);
    const draftId = await createCollection(draft, false);
    const [foreignOrg] = await sql<{ id: string }[]>`
      insert into organization (name) values (${`Ngoài phạm vi ${suffix}`}) returning id
    `;
    const [foreignGroup] = await sql<{ id: string }[]>`
      insert into "group" (name, organization_id) values (${courseTitle}, ${foreignOrg.id}) returning id
    `;
    const [foreignCourse] = await sql<{ id: string }[]>`
      insert into course (title, description, group_id, is_published, status, is_template, public_for_all)
      values (${courseTitle}, 'Khóa kiểm thử', ${foreignGroup.id}, true, 'ACTIVE', false, false) returning id
    `;
    const [foreignCollection] = await sql<{ id: string }[]>`
      insert into training_collection (organization_id, title, description, published)
      values (${foreignOrg.id}, ${`Bộ sưu tập ngoài phạm vi ${suffix}`}, '', true) returning id
    `;
    await sql`insert into training_collection_course (collection_id, course_id, position)
      values (${foreignCollection.id}, ${foreignCourse.id}, 1)`;

    const savedPath = (id: string) => `${collectionsPath}/${id}/saved`;
    async function savedIds(api: APIRequestContext) {
      const collections = await listCollections(api);
      return collections.filter(({ saved }) => saved).map(({ id }) => id);
    }

    async function expectNoLearningSideEffects() {
      for (const id of [courseId, secondCourseId]) {
        const result = await apiCall(learner.session, 'get', `/organization/courses/library/${id}`);
        expect(result.data).toMatchObject({ isEnrolled: false, canSelfEnroll: true, saved: false });
      }
      expect(await sql`select id from course_enrollment where employee_id = ${learner.employeeId}`).toHaveLength(0);
      expect(await sql`select id from course_completion_record where profile_id = ${learner.profileId}`).toHaveLength(0);
    }

    expect(await savedIds(learner.session.api)).toEqual([]);
    for (const id of [draftId, foreignCollection.id, randomUUID()]) {
      const denied = await learner.session.api.put(`/proxy${savedPath(id)}`, { headers, data: { saved: true } });
      expect(denied.status()).toBe(404);
      expect(await denied.json()).not.toHaveProperty('data');
    }
    const unauthorized = await learner.session.api.put(`/proxy${savedPath(collectionId)}`, {
      headers: { 'cio-org-id': foreignOrg.id },
      data: { saved: true }
    });
    expect(unauthorized.status()).toBe(404);
    expect(await unauthorized.json()).toHaveProperty('code', 'ORGANIZATION_NOT_FOUND');

    const initialCollections = await listCollections(learner.session.api);
    expect(initialCollections).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: collectionId, saved: false, canSave: true }),
        expect.objectContaining({ id: secondId, saved: false, canSave: true })
      ])
    );
    expect(initialCollections.map(({ id }) => id)).not.toContain(draftId);
    expect(initialCollections.map(({ id }) => id)).not.toContain(foreignCollection.id);

    await apiCall(learner.session, 'put', savedPath(collectionId), { saved: true });
    expect(await savedIds(learner.session.api)).toEqual([collectionId]);
    await expectNoLearningSideEffects();

    expect(await savedIds(other.session.api)).toEqual([]);
    await apiCall(other.session, 'put', savedPath(collectionId), { saved: false });
    expect(await savedIds(learner.session.api)).toEqual([collectionId]);
    await apiCall(other.session, 'put', savedPath(collectionId), { saved: true });
    await apiCall(learner.session, 'put', savedPath(collectionId), { saved: true });
    expect(await savedIds(other.session.api)).toEqual([collectionId]);
    expect(await sql`select employee_id from training_collection_save where collection_id = ${collectionId}`).toHaveLength(2);

    await apiCall(admin, 'put', `${collectionsPath}/author/${collectionId}`, { action: 'unpublish', revision: 2 });
    expect(await savedIds(learner.session.api)).toEqual([]);
    expect((await listCollections(learner.session.api)).map(({ id }) => id)).not.toContain(collectionId);
    expect((await listCollections(learner.session.api)).map(({ id }) => id)).toContain(secondId);
    await apiCall(admin, 'put', `${collectionsPath}/author/${collectionId}`, {
      action: 'publish',
      revision: 3,
      collection
    });
    expect(await savedIds(learner.session.api)).toEqual([collectionId]);

    await apiCall(admin, 'put', `/course/${courseId}`, { isPublished: false });
    expect(await savedIds(learner.session.api)).toEqual([]);
    const hidden = await learner.session.api.put(`/proxy${savedPath(collectionId)}`, { headers, data: { saved: true } });
    expect(hidden.status()).toBe(404);
    await apiCall(admin, 'put', `/course/${courseId}`, { isPublished: true });
    expect(await savedIds(learner.session.api)).toEqual([collectionId]);
    expect(await savedIds(other.session.api)).toEqual([collectionId]);
    expect(await sql`select employee_id from training_collection_save where collection_id = ${collectionId}`).toHaveLength(2);

    await apiCall(learner.session, 'put', savedPath(secondId), { saved: true });
    expect(await savedIds(learner.session.api)).toEqual(expect.arrayContaining([collectionId, secondId]));
    expect(await savedIds(other.session.api)).toEqual([collectionId]);
    await apiCall(learner.session, 'put', savedPath(secondId), { saved: false });
    expect(await savedIds(learner.session.api)).toEqual([collectionId]);

    await apiCall(learner.session, 'put', savedPath(collectionId), { saved: false });
    await apiCall(learner.session, 'put', savedPath(collectionId), { saved: false });
    expect(await savedIds(learner.session.api)).toEqual([]);
    expect(await savedIds(other.session.api)).toEqual([collectionId]);
    const remaining = await sql<{ employee_id: string }[]>`
      select employee_id from training_collection_save where collection_id = ${collectionId}
    `;
    expect(remaining.map(({ employee_id }) => employee_id)).toEqual([other.employeeId]);
    await expectNoLearningSideEffects();
    expect((await listCollections(learner.session.api)).find(({ id }) => id === secondId)?.saved).toBe(false);
  } finally {
    await sql.end();
    await Promise.all(clients.map((client) => client.dispose()));
    await admin.api.dispose();
  }
});
