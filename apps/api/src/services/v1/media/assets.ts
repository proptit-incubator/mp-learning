import type { TPublicApiAssetUploadResponse, TPublicApiCreateAsset } from '@cio/utils/validation/public-api';

import { createAsset, createHlsAssetPlaceholder, deleteAsset } from '@cio/db/queries/assets';
import { getStorageConfig } from '@cio/core/config/storage';
import { generateDocumentUploadPresignedUrl, generateVideoUploadPresignedUrl } from '@cio/core/utils/s3';
import { generateFileKey } from '@cio/core/utils/upload';
import { MAX_DOCUMENT_SIZE, MAX_FILE_SIZE } from '@api/constants/upload';
import { assertAutomationActor } from '@api/services/v1/shared';
import { prepareSuppliedTranscript, saveSuppliedTranscript } from '@api/services/v1/media/transcript';
import { AppError, ErrorCodes } from '@api/utils/errors';

const VIDEO_EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/x-msvideo': 'avi',
  'video/x-matroska': 'mkv'
};

function assertWithinLimit(byteSize: number, limit: number) {
  if (byteSize > limit) {
    throw new AppError(
      `File size exceeds the maximum of ${Math.round(limit / 1024 / 1024)}MB`,
      ErrorCodes.VALIDATION_ERROR,
      413
    );
  }
}

function uploadExpiresAt(): string {
  return new Date(Date.now() + getStorageConfig().presignUploadExpiresSeconds * 1000).toISOString();
}

/**
 * Reserves an asset and returns a presigned URL to send its bytes to.
 *
 * A video's object key is derived from the asset id rather than issued separately, so
 * `assetId` is the only identifier the caller ever holds and ownership is a row
 * lookup instead of a parse. The row is created in `processing` and is promoted
 * when the upload is attached, which is also what lets the media pipeline and
 * the HLS encoder find it — a bare storage key could never be tracked that way.
 */
export async function createPublicApiAssetUploadService(
  orgId: string,
  actorId: string | null,
  payload: TPublicApiCreateAsset
): Promise<TPublicApiAssetUploadResponse> {
  assertAutomationActor(actorId);

  if (payload.kind !== 'video') {
    return createDocumentUpload(orgId, actorId, payload);
  }

  assertWithinLimit(payload.byteSize, MAX_FILE_SIZE);

  const suppliedTranscript = payload.transcript ? prepareSuppliedTranscript(payload.transcript) : null;

  const asset = await createHlsAssetPlaceholder({
    organizationId: orgId,
    createdByProfileId: actorId,
    title: payload.fileName,
    byteSize: payload.byteSize,
    mimeType: payload.mimeType
  });

  const storageKey = `${asset.id}/source.${VIDEO_EXTENSION_BY_MIME_TYPE[payload.mimeType]}`;
  const uploadUrl = await presignOrDiscardPlaceholder(asset.id, orgId, () =>
    generateVideoUploadPresignedUrl(storageKey, payload.mimeType, payload.byteSize)
  );

  if (suppliedTranscript) {
    await saveSuppliedTranscript(orgId, asset.id, suppliedTranscript);
  }

  return { assetId: asset.id, uploadUrl, expiresAt: uploadExpiresAt() };
}

/**
 * Documents and slide files live in the documents bucket under an organization-scoped key, which is
 * what the download presigner checks ownership against; the lesson stores that key and re-signs it on read.
 */
async function createDocumentUpload(
  orgId: string,
  actorId: string,
  payload: TPublicApiCreateAsset
): Promise<TPublicApiAssetUploadResponse> {
  assertWithinLimit(payload.byteSize, MAX_DOCUMENT_SIZE);

  let storageKey: string;
  try {
    storageKey = generateFileKey(payload.fileName, orgId);
  } catch {
    throw new AppError('fileName needs an extension', ErrorCodes.VALIDATION_ERROR, 400, 'fileName');
  }

  const asset = await createAsset({
    organizationId: orgId,
    kind: 'document',
    provider: 'upload',
    storageProvider: 's3',
    storageKey,
    mimeType: payload.mimeType,
    byteSize: payload.byteSize,
    title: payload.fileName,
    isExternal: false,
    status: 'processing',
    createdByProfileId: actorId,
    metadata: { fileName: payload.fileName, publicApiKind: payload.kind, createdAt: new Date().toISOString() }
  });

  const uploadUrl = await presignOrDiscardPlaceholder(asset.id, orgId, () =>
    generateDocumentUploadPresignedUrl(storageKey, payload.mimeType, payload.byteSize)
  );

  return { assetId: asset.id, uploadUrl, expiresAt: uploadExpiresAt() };
}

/**
 * Sign the upload, dropping the reserved row if signing fails. Without this the
 * caller keeps an asset it was never given a URL for, and nothing else cleans it
 * up: the abort endpoint is caller-triggered and the caller has no id yet.
 *
 * `byteSize` is signed into the URL, so the bytes uploaded must match the size
 * checked against the limit above.
 */
async function presignOrDiscardPlaceholder(
  assetId: string,
  orgId: string,
  sign: () => Promise<string>
): Promise<string> {
  try {
    return await sign();
  } catch (error) {
    await deleteAsset(assetId, orgId).catch((cleanupError) => {
      console.error('Failed to discard asset placeholder after signing failure', { assetId, cleanupError });
    });

    throw error;
  }
}
