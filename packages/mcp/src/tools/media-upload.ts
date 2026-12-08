import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname } from 'node:path';

import type { ClassroomIoApiClient } from '../api-client';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ZodRawShapeCompat } from '@modelcontextprotocol/sdk/server/zod-compat.js';
import {
  PUBLIC_API_DOCUMENT_MIME_TYPES,
  PUBLIC_API_SLIDE_MIME_TYPES,
  ZPublicApiVideoTranscript,
  type TPublicApiAssetKind,
  type TPublicApiCreateAsset,
  type TPublicApiVideoTranscript
} from '@cio/utils/validation/public-api';
import * as z from 'zod';

type AssetMimeType = TPublicApiCreateAsset['mimeType'];

const MIME_TYPE_BY_EXTENSION: Record<TPublicApiAssetKind, Record<string, AssetMimeType>> = {
  video: {
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
    '.mkv': 'video/x-matroska'
  },
  document: {
    '.pdf': PUBLIC_API_DOCUMENT_MIME_TYPES.pdf,
    '.docx': PUBLIC_API_DOCUMENT_MIME_TYPES.docx,
    '.doc': PUBLIC_API_DOCUMENT_MIME_TYPES.doc
  },
  slide: {
    '.pdf': PUBLIC_API_SLIDE_MIME_TYPES.pdf,
    '.pptx': PUBLIC_API_SLIDE_MIME_TYPES.pptx
  }
};

function resolveMimeType(filePath: string, kind: TPublicApiAssetKind): AssetMimeType {
  const extension = extname(filePath).toLowerCase();
  const supported = MIME_TYPE_BY_EXTENSION[kind];
  const mimeType = supported[extension];

  if (!mimeType) {
    throw new Error(
      `Unsupported ${kind} extension "${extension || '(none)'}". Supported: ${Object.keys(supported).join(', ')}`
    );
  }

  return mimeType;
}

function fileNameFromPath(filePath: string): string {
  return filePath.split(/[\\/]/).pop() ?? filePath;
}

export const ZUploadVideoToolInput = z.object({
  filePath: z.string().min(1).describe('Absolute local path to the video file to upload.'),
  transcript: ZPublicApiVideoTranscript.optional().describe(
    'The known narration as { "script": "..." } or captions as { "vtt": "..." }, so the transcript shows those exact words; send it whenever the video was voiced from a script.'
  )
});

const ZUploadFileToolInput = z.object({
  filePath: z.string().min(1).describe('Absolute local path to the file to upload.')
});

const uploadVideoShape = ZUploadVideoToolInput.shape as unknown as ZodRawShapeCompat;
const uploadFileShape = ZUploadFileToolInput.shape as unknown as ZodRawShapeCompat;

async function uploadFile(
  apiClient: ClassroomIoApiClient,
  filePath: string,
  kind: TPublicApiAssetKind,
  transcript?: TPublicApiVideoTranscript
) {
  const mimeType = resolveMimeType(filePath, kind);
  const fileName = fileNameFromPath(filePath);

  // Reserve before reading: the API validates the declared size against the
  // organization's limit, so an oversized file is refused before it is
  // pulled into this process.
  const byteSize = (await stat(filePath)).size;
  const { assetId, uploadUrl } = await apiClient.createAssetUpload({
    kind,
    fileName,
    mimeType,
    byteSize,
    transcript
  });

  // Streamed rather than read into a Buffer: a large video would otherwise
  // sit in this process in full, and concurrent uploads would multiply that.
  await apiClient.putToPresignedUrl(uploadUrl, createReadStream(filePath), mimeType, byteSize);

  return jsonContent({ assetId, fileName, mimeType, byteSize });
}

export function registerMediaUploadTools(server: McpServer, apiClient: ClassroomIoApiClient) {
  server.tool(
    'upload_video',
    'Upload a local video file (mp4, mov, avi, mkv) to ClassroomIO and return its assetId. Always attach it with create_lesson or update_lesson as { "type": "upload", "assetId": "..." } in videos[], which starts thumbnailing and adaptive-bitrate encoding, plus transcription when the server has it configured.',
    uploadVideoShape,
    async (args) => {
      const { filePath, transcript } = ZUploadVideoToolInput.parse(args);

      return uploadFile(apiClient, filePath, 'video', transcript);
    }
  );

  server.tool(
    'upload_document',
    'Upload a local document (pdf, docx, doc) and return its assetId. Attach it with update_lesson as { "assetId": "..." } in documents[]; learners download it from the lesson.',
    uploadFileShape,
    async (args) => {
      const { filePath } = ZUploadFileToolInput.parse(args);

      return uploadFile(apiClient, filePath, 'document');
    }
  );

  server.tool(
    'upload_slide',
    'Upload a local slide file (pdf, pptx) and return its assetId. Attach it with update_lesson as { "assetId": "..." } in slideFiles[]; learners see it in the lesson slide viewer. For Google Slides, Canva or similar links use slideUrls instead.',
    uploadFileShape,
    async (args) => {
      const { filePath } = ZUploadFileToolInput.parse(args);

      return uploadFile(apiClient, filePath, 'slide');
    }
  );
}

function jsonContent(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data)
      }
    ]
  };
}
