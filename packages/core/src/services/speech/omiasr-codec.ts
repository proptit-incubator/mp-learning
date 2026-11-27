export interface OmiAsrReply {
  status: number;
  message: string;
  final: boolean;
  transcript: string;
  segmentStart: number;
  segmentLength: number;
}

const WIRE_VARINT = 0;
const WIRE_FIXED64 = 1;
const WIRE_LENGTH_DELIMITED = 2;
const WIRE_FIXED32 = 5;

const TWO_POW_31 = 2 ** 31;
const TWO_POW_32 = 2 ** 32;

interface ProtoField {
  field: number;
  wireType: number;
  varint: number;
  /** The varint's low 32 bits as a signed int32; exact even when `varint` exceeds 2^53. */
  int32: number;
  bytes: Buffer;
}

function encodeVarint(value: number): Buffer {
  const bytes: number[] = [];
  let remaining = value;
  while (remaining >= 0x80) {
    bytes.push(remaining % 0x80 | 0x80);
    remaining = Math.floor(remaining / 0x80);
  }
  bytes.push(remaining);

  return Buffer.from(bytes);
}

/** `VoiceRequest { bytes byte_buff = 1; }` */
export function encodeVoiceRequest(audio: Buffer): Buffer {
  return Buffer.concat([Buffer.from([(1 << 3) | WIRE_LENGTH_DELIMITED]), encodeVarint(audio.length), audio]);
}

function readVarint(buffer: Buffer, start: number): { value: number; int32: number; next: number } {
  let value = 0;
  let low32 = 0;
  let multiplier = 1;
  let offset = start;
  for (;;) {
    if (offset >= buffer.length) throw new Error('Truncated protobuf varint');

    const byte = buffer[offset++];
    value += (byte & 0x7f) * multiplier;
    if (multiplier < TWO_POW_32) {
      low32 = (low32 + (byte & 0x7f) * multiplier) % TWO_POW_32;
    }
    if (byte < 0x80) break;

    multiplier *= 0x80;
  }

  const int32 = low32 >= TWO_POW_31 ? low32 - TWO_POW_32 : low32;

  return { value, int32, next: offset };
}

function readFields(buffer: Buffer): ProtoField[] {
  const fields: ProtoField[] = [];
  let offset = 0;

  while (offset < buffer.length) {
    const key = readVarint(buffer, offset);
    offset = key.next;
    const field = Math.floor(key.value / 8);
    const wireType = key.value % 8;

    if (wireType === WIRE_VARINT) {
      const varint = readVarint(buffer, offset);
      offset = varint.next;
      fields.push({ field, wireType, varint: varint.value, int32: varint.int32, bytes: Buffer.alloc(0) });
    } else if (wireType === WIRE_LENGTH_DELIMITED) {
      const length = readVarint(buffer, offset);
      const end = length.next + length.value;
      if (end > buffer.length) throw new Error('Truncated protobuf field');

      fields.push({ field, wireType, varint: 0, int32: 0, bytes: buffer.subarray(length.next, end) });
      offset = end;
    } else if (wireType === WIRE_FIXED32 || wireType === WIRE_FIXED64) {
      const size = wireType === WIRE_FIXED32 ? 4 : 8;
      if (offset + size > buffer.length) throw new Error('Truncated protobuf field');

      fields.push({ field, wireType, varint: 0, int32: 0, bytes: buffer.subarray(offset, offset + size) });
      offset += size;
    } else {
      throw new Error(`Unsupported protobuf wire type ${wireType}`);
    }
  }

  return fields;
}

function readFloat(field: ProtoField): number {
  return field.wireType === WIRE_FIXED32 ? field.bytes.readFloatLE(0) : 0;
}

function decodeResult(buffer: Buffer): { final: boolean; transcript: string } {
  let final = false;
  let transcript: string | null = null;

  for (const field of readFields(buffer)) {
    if (field.field === 2 && field.wireType === WIRE_VARINT) {
      final = field.varint !== 0;
    } else if (field.field === 1 && field.wireType === WIRE_LENGTH_DELIMITED && transcript === null) {
      const hypothesis = readFields(field.bytes).find((entry) => entry.field === 1);
      transcript = hypothesis ? hypothesis.bytes.toString('utf8') : '';
    }
  }

  return { final, transcript: transcript ?? '' };
}

/** `TextReply`: status/msg, the first hypothesis of `result`, and the segment timing. */
export function decodeTextReply(buffer: Buffer): OmiAsrReply {
  const reply: OmiAsrReply = {
    status: 0,
    message: '',
    final: false,
    transcript: '',
    segmentStart: 0,
    segmentLength: 0
  };

  for (const field of readFields(buffer)) {
    switch (field.field) {
      case 1:
        reply.status = field.int32;
        break;
      case 8:
        reply.message = field.bytes.toString('utf8');
        break;
      case 4: {
        const result = decodeResult(field.bytes);
        reply.final = result.final;
        reply.transcript = result.transcript;
        break;
      }
      case 5:
        reply.segmentStart = readFloat(field);
        break;
      case 6:
        reply.segmentLength = readFloat(field);
        break;
    }
  }

  return reply;
}
