import * as z from 'zod';

import { ALLOWED_CONTENT_TYPES } from '../constants';

/**
 * Public request and response shapes for the asset upload resource. Defined
 * independently of the internal asset schemas: `assetId` is the only identifier
 * that crosses this boundary, so the storage layout stays free to change.
 */
export const PUBLIC_API_TRANSCRIPT_DEFAULT_LANGUAGE = 'vi';

/**
 * The known words of an uploaded video, so its transcript shows them exactly
 * instead of what speech recognition heard.
 */
export const ZPublicApiVideoTranscript = z
  .object({
    script: z
      .string()
      .trim()
      .min(1)
      .max(200_000)
      .optional()
      .describe(
        'Plain-text narration script. Its words become the transcript and only their timing comes from speech recognition; lines that are only a bracketed marker such as [Slide 2] are skipped.'
      ),
    vtt: z
      .string()
      .min(1)
      .max(2_000_000)
      .optional()
      .describe('A WEBVTT caption file, stored cue for cue as the transcript without speech recognition.'),
    language: z
      .string()
      .regex(/^[a-z]{2,3}$/)
      .optional()
      .describe(
        `ISO 639-1 language of the transcript, defaulting to "${PUBLIC_API_TRANSCRIPT_DEFAULT_LANGUAGE}"; with a script, the language speech recognition detects replaces it once the script is timed.`
      )
  })
  .refine((transcript) => Boolean(transcript.script) !== Boolean(transcript.vtt), {
    message: 'Send exactly one of script or vtt'
  })
  .describe(
    'Exactly one of script or vtt. A supplied transcript replaces any existing one and is never overwritten by a later re-transcription.'
  );
export type TPublicApiVideoTranscript = z.infer<typeof ZPublicApiVideoTranscript>;

export const PUBLIC_API_DOCUMENT_MIME_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword'
} as const;

export const PUBLIC_API_SLIDE_MIME_TYPES = {
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
} as const;

export const PUBLIC_API_ASSET_KINDS = ['video', 'document', 'slide'] as const;
export type TPublicApiAssetKind = (typeof PUBLIC_API_ASSET_KINDS)[number];

const MIME_TYPES_BY_KIND: Record<TPublicApiAssetKind, readonly string[]> = {
  video: ALLOWED_CONTENT_TYPES,
  document: Object.values(PUBLIC_API_DOCUMENT_MIME_TYPES),
  slide: Object.values(PUBLIC_API_SLIDE_MIME_TYPES)
};

const ALL_ASSET_MIME_TYPES = [
  ...ALLOWED_CONTENT_TYPES,
  PUBLIC_API_DOCUMENT_MIME_TYPES.pdf,
  PUBLIC_API_DOCUMENT_MIME_TYPES.docx,
  PUBLIC_API_DOCUMENT_MIME_TYPES.doc,
  PUBLIC_API_SLIDE_MIME_TYPES.pptx
] as const;

export const ZPublicApiCreateAsset = z
  .object({
    kind: z
      .enum(PUBLIC_API_ASSET_KINDS)
      .describe(
        'video (mp4, mov, avi, mkv) for lesson videos, document (pdf, docx, doc) for lesson documents, slide (pdf, pptx) for lesson slide files.'
      ),
    fileName: z.string().min(1).max(255).describe('Original file name with its extension, used as the asset title.'),
    mimeType: z.enum(ALL_ASSET_MIME_TYPES).describe('Content type the upload will be sent with; must suit the kind.'),
    byteSize: z
      .number()
      .int()
      .positive()
      .describe('Size of the file in bytes. Checked against the organization upload limit.'),
    transcript: ZPublicApiVideoTranscript.optional().describe('Videos only.')
  })
  .refine((asset) => MIME_TYPES_BY_KIND[asset.kind].includes(asset.mimeType), {
    message: 'mimeType does not suit kind',
    path: ['mimeType']
  })
  .refine((asset) => asset.kind === 'video' || !asset.transcript, {
    message: 'Only a video takes a transcript',
    path: ['transcript']
  });
export type TPublicApiCreateAsset = z.infer<typeof ZPublicApiCreateAsset>;

export const ZPublicApiAssetUploadResponse = z.object({
  assetId: z.string().uuid().describe('Reference this when attaching the asset to a lesson.'),
  uploadUrl: z
    .string()
    .describe(
      'Send the file bytes here with a single PUT and no authorization header, with a Content-Type that matches mimeType.'
    ),
  expiresAt: z.string().describe('ISO timestamp after which uploadUrl stops working.')
});
export type TPublicApiAssetUploadResponse = z.infer<typeof ZPublicApiAssetUploadResponse>;
