import { PUBLIC_API_DOCUMENT_MIME_TYPES, PUBLIC_API_SLIDE_MIME_TYPES } from '@cio/utils/validation/public-api';

import { getAssetById, updateAsset } from '@cio/db/queries/assets';
import { headDocumentObject } from '@cio/core/utils/s3';
import { UPLOADED_SLIDE_PLATFORM, type UploadedSlide } from '@cio/utils/functions/slide-embed';
import { AppError, ErrorCodes } from '@api/utils/errors';

/** Shape persisted on `lesson.documents`; the link is signed from `key` whenever the lesson is read. */
export interface ResolvedLessonDocument {
  type: string;
  name: string;
  link: string;
  key: string;
  size: number;
  assetId: string;
}

interface UploadedFile {
  assetId: string;
  key: string;
  name: string;
  size: number;
  fileType: string;
}

function fileTypeFor(mimeType: string | null, allowed: Record<string, string>): string | null {
  const match = Object.entries(allowed).find(([, allowedMimeType]) => allowedMimeType === mimeType);

  return match ? match[0] : null;
}

/**
 * Confirms an asset reserved by `POST /assets` belongs to the organization, suits the slot and has its bytes in
 * storage, then marks it active. Attaching is what completes a document upload, as it does for a video.
 */
async function completeUploadedFile(
  orgId: string,
  assetId: string,
  allowed: Record<string, string>,
  label: string
): Promise<UploadedFile> {
  const asset = await getAssetById(assetId, orgId);
  if (!asset) {
    throw new AppError('Asset not found', ErrorCodes.NOT_FOUND, 404);
  }

  const fileType = fileTypeFor(asset.mimeType, allowed);
  if (asset.kind !== 'document' || asset.provider !== 'upload' || !asset.storageKey || !fileType) {
    throw new AppError(`Asset ${assetId} is not an uploaded ${label}`, ErrorCodes.VALIDATION_ERROR, 400);
  }

  const head = await headDocumentObject(asset.storageKey);
  if (!head.exists || head.byteSize === 0) {
    throw new AppError(
      'No uploaded file found for this asset. Send the bytes to its uploadUrl before attaching it.',
      ErrorCodes.VALIDATION_ERROR,
      409
    );
  }

  if (asset.status !== 'active') {
    await updateAsset(assetId, orgId, { status: 'active', byteSize: head.byteSize });
  }

  return {
    assetId,
    key: asset.storageKey,
    name: asset.title ?? fileType,
    size: head.byteSize,
    fileType
  };
}

export async function resolveLessonDocuments(
  orgId: string,
  documents: { assetId: string }[]
): Promise<ResolvedLessonDocument[]> {
  const resolved: ResolvedLessonDocument[] = [];

  for (const document of documents) {
    const file = await completeUploadedFile(orgId, document.assetId, PUBLIC_API_DOCUMENT_MIME_TYPES, 'document');
    resolved.push({
      type: file.fileType,
      name: file.name,
      link: '',
      key: file.key,
      size: file.size,
      assetId: file.assetId
    });
  }

  return resolved;
}

export async function resolveLessonSlideFiles(
  orgId: string,
  slideFiles: { assetId: string }[]
): Promise<UploadedSlide[]> {
  const resolved: UploadedSlide[] = [];

  for (const slideFile of slideFiles) {
    const file = await completeUploadedFile(orgId, slideFile.assetId, PUBLIC_API_SLIDE_MIME_TYPES, 'slide file');
    resolved.push({
      id: crypto.randomUUID(),
      src: '',
      platform: UPLOADED_SLIDE_PLATFORM,
      key: file.key,
      name: file.name,
      size: file.size,
      fileType: file.fileType as UploadedSlide['fileType'],
      assetId: file.assetId
    });
  }

  return resolved;
}
