import { expect, it } from 'vitest';
import { getQuickReferenceChanges } from './quick-reference-changes';

const published = { title: 'Tiếp nhận yêu cầu', steps: ['Xác minh', 'Ghi nhận', 'Chuyển yêu cầu'] };

it('ignores trimmed whitespace and an omitted optional context', () => {
  expect(
    getQuickReferenceChanges(
      published,
      { title: ` ${published.title} `, context: '  ', steps: published.steps.map((step) => ` ${step} `) },
      null,
      null
    )
  ).toBeNull();
});

it('reports fields once, a same-position text change, and changed matching text order', () => {
  const draft = { title: 'Yêu cầu hỗ trợ', context: 'Khi cần hỗ trợ', steps: ['Ghi nhận', 'Xác minh', 'Chuyển trưởng nhóm'] };
  expect(getQuickReferenceChanges(published, draft, null, '2099-12-31')).toEqual({
    fields: [
      { field: 'title', before: published.title, after: draft.title },
      { field: 'context', before: '', after: draft.context },
      { field: 'review-date', before: '', after: '2099-12-31' }
    ],
    steps: [
      {
        kind: 'changed',
        before: { text: 'Chuyển yêu cầu', numbers: [3] },
        after: { text: 'Chuyển trưởng nhóm', numbers: [3] },
        count: 1
      }
    ],
    reordered: [
      { text: 'Xác minh', before: [1], after: [2] },
      { text: 'Ghi nhận', before: [2], after: [1] }
    ]
  });
});

it('does not report a reorder when inserting or removing occurrences preserves shared order', () => {
  const before = { ...published, steps: ['Xác minh', 'Ghi nhận', 'Xác minh'] };
  const after = { ...published, steps: ['Chuẩn bị', 'Ghi nhận', 'Xác minh'] };
  expect(getQuickReferenceChanges(before, after, null, null)).toEqual({
    fields: [],
    steps: [
      {
        kind: 'removed',
        before: { text: 'Xác minh', numbers: [1, 3] },
        after: { text: 'Xác minh', numbers: [3] },
        count: 1
      },
      {
        kind: 'added',
        before: { text: '', numbers: [] },
        after: { text: 'Chuẩn bị', numbers: [1] },
        count: 1
      }
    ],
    reordered: []
  });
});

it('groups duplicate text positions when the matching text order changes', () => {
  const before = { ...published, steps: ['Xác minh', 'Ghi nhận', 'Xác minh'] };
  const after = { ...published, steps: ['Xác minh', 'Xác minh', 'Ghi nhận'] };
  expect(getQuickReferenceChanges(before, after, '2099-12-31', null)).toEqual({
    fields: [{ field: 'review-date', before: '2099-12-31', after: '' }],
    steps: [],
    reordered: [
      { text: 'Xác minh', before: [1, 3], after: [1, 2] },
      { text: 'Ghi nhận', before: [2], after: [3] }
    ]
  });
});
