import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZPublicApiCreateAsset } from '@cio/utils/validation/public-api';

const mocks = vi.hoisted(() => ({
  getAssetById: vi.fn(),
  updateAsset: vi.fn(),
  headDocumentObject: vi.fn()
}));

vi.mock('@cio/db/queries/assets', () => ({
  getAssetById: mocks.getAssetById,
  updateAsset: mocks.updateAsset
}));
vi.mock('@cio/core/utils/s3', () => ({ headDocumentObject: mocks.headDocumentObject }));

import { resolveLessonDocuments, resolveLessonSlideFiles } from '@api/services/v1/lessons/files';
import { getPublicApiRouteScope } from '@api/middlewares/public-api-scopes';

const ORG_ID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
const ASSET_ID = '414807ff-909b-47a3-ad82-48233a501fc3';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

function documentAsset(mimeType: string, overrides: Record<string, unknown> = {}) {
  return {
    id: ASSET_ID,
    kind: 'document',
    provider: 'upload',
    storageKey: `${ORG_ID}/abc-handbook`,
    mimeType,
    title: 'Handbook',
    status: 'processing',
    ...overrides
  };
}

describe('public API asset uploads accept documents and slides', () => {
  it('requires a kind and refuses a document type for a video', () => {
    expect(ZPublicApiCreateAsset.safeParse({ fileName: 'a.mp4', mimeType: 'video/mp4', byteSize: 10 }).success).toBe(
      false
    );
    expect(
      ZPublicApiCreateAsset.safeParse({ kind: 'video', fileName: 'a.pdf', mimeType: 'application/pdf', byteSize: 10 })
        .success
    ).toBe(false);
  });

  it('takes a pptx slide and a docx document but not a pptx document', () => {
    expect(
      ZPublicApiCreateAsset.safeParse({ kind: 'slide', fileName: 's.pptx', mimeType: PPTX, byteSize: 10 }).success
    ).toBe(true);
    expect(
      ZPublicApiCreateAsset.safeParse({ kind: 'document', fileName: 'd.docx', mimeType: DOCX, byteSize: 10 }).success
    ).toBe(true);
    expect(
      ZPublicApiCreateAsset.safeParse({ kind: 'document', fileName: 'd.pptx', mimeType: PPTX, byteSize: 10 }).success
    ).toBe(false);
  });

  it('refuses a transcript on a document', () => {
    const result = ZPublicApiCreateAsset.safeParse({
      kind: 'document',
      fileName: 'd.pdf',
      mimeType: 'application/pdf',
      byteSize: 10,
      transcript: { script: 'Hello' }
    });

    expect(result.success).toBe(false);
  });
});

describe('attaching uploaded documents and slide files to a lesson', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.headDocumentObject.mockResolvedValue({ exists: true, byteSize: 2048 });
    mocks.updateAsset.mockResolvedValue({});
  });

  it('stores a document by key and marks the asset active', async () => {
    mocks.getAssetById.mockResolvedValue(documentAsset(DOCX));

    const documents = await resolveLessonDocuments(ORG_ID, [{ assetId: ASSET_ID }]);

    expect(documents).toEqual([
      { type: 'docx', name: 'Handbook', link: '', key: `${ORG_ID}/abc-handbook`, size: 2048, assetId: ASSET_ID }
    ]);
    expect(mocks.updateAsset).toHaveBeenCalledWith(ASSET_ID, ORG_ID, { status: 'active', byteSize: 2048 });
  });

  it('stores a slide file as an uploaded slide', async () => {
    mocks.getAssetById.mockResolvedValue(documentAsset(PPTX, { status: 'active' }));

    const [slide] = await resolveLessonSlideFiles(ORG_ID, [{ assetId: ASSET_ID }]);

    expect(slide).toMatchObject({
      platform: 'upload',
      fileType: 'pptx',
      key: `${ORG_ID}/abc-handbook`,
      assetId: ASSET_ID
    });
    expect(mocks.updateAsset).not.toHaveBeenCalled();
  });

  it('refuses a pptx as a document and a video asset as a slide', async () => {
    mocks.getAssetById.mockResolvedValue(documentAsset(PPTX));
    await expect(resolveLessonDocuments(ORG_ID, [{ assetId: ASSET_ID }])).rejects.toMatchObject({ statusCode: 400 });

    mocks.getAssetById.mockResolvedValue(documentAsset('video/mp4', { kind: 'video' }));
    await expect(resolveLessonSlideFiles(ORG_ID, [{ assetId: ASSET_ID }])).rejects.toMatchObject({ statusCode: 400 });
  });

  it('refuses a file whose bytes were never uploaded', async () => {
    mocks.getAssetById.mockResolvedValue(documentAsset('application/pdf'));
    mocks.headDocumentObject.mockResolvedValue({ exists: false, byteSize: 0 });

    await expect(resolveLessonDocuments(ORG_ID, [{ assetId: ASSET_ID }])).rejects.toMatchObject({ statusCode: 409 });
  });

  it('answers 404 for an asset of another organization', async () => {
    mocks.getAssetById.mockResolvedValue(null);

    await expect(resolveLessonDocuments(ORG_ID, [{ assetId: ASSET_ID }])).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('learning path, employee and Office routes use organization scopes', () => {
  it.each([
    ['GET', '/public-api/v1/organization/learning-paths', 'organization:read'],
    ['PUT', '/public-api/v1/organization/learning-paths/x/structure', 'organization:write'],
    ['POST', '/public-api/v1/organization/learning-paths/x/members', 'organization:write'],
    ['GET', '/public-api/v1/organization/employees', 'organization:read'],
    ['PUT', '/public-api/v1/organization/office/settings', 'organization:write'],
    ['GET', '/public-api/v1/organization/office/report', 'organization:read']
  ])('%s %s needs %s', (method, path, scope) => {
    expect(getPublicApiRouteScope(method, path)).toBe(scope);
  });
});
