import { registerHooks } from 'node:module';

const database = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid/not_e2e');
if (
  process.env.MP_E2E_VOICE_SMOKE !== '1' ||
  process.env.NODE_ENV !== 'test' ||
  !['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
  !database.pathname.endsWith('_e2e')
) {
  throw new Error('The synthetic voice provider requires a local, isolated E2E API and database.');
}
if (process.env.SONIOX_API_KEY || process.env.TTS_TOKEN || process.env.TTS_URL) {
  throw new Error('Do not load the synthetic fixture with configured speech providers.');
}
process.env.SONIOX_API_KEY = 'synthetic-e2e';
process.env.TTS_TOKEN = 'synthetic-e2e';
process.env.TTS_URL = 'http://127.0.0.1:1';

const fixtureModules = {
  customer: `
    export const isPracticeModelConfigured = () => true;
    export async function* streamCustomerReply() {
      yield 'Tôi ưu tiên ngân sách và muốn so sánh hai gói.';
    }
    export async function evaluatePracticeCall(_scenario, transcript, _model, skills) {
      const retakePassed = transcript.some(({speaker, text}) => speaker === 'agent' && text === 'Em sẽ xác nhận lại ngân sách và tóm tắt lựa chọn phù hợp.');
      return {
        score: retakePassed ? 96 : 88, passed: skills.length === 0 || retakePassed, summary: 'Phản hồi tổng hợp cho kiểm thử.',
        strengths: [], improvements: [], criteria: [],
        skills: skills.map(({id}) => ({ skillId: id, level: retakePassed ? 3 : 2, evidence: 'Đã hỏi về ngân sách.', comment: '' }))
      };
    }
  `,
  stt: `
    export class SonioxStream {
      frames = 0;
      constructor(callbacks) { this.callbacks = callbacks; }
      start() {}
      sendAudio(frame) {
        if (!frame.byteLength || ++this.frames !== 2) return;
        this.callbacks.onPartial('Chị ưu tiên');
        this.callbacks.onUtterance('Chị ưu tiên ngân sách hay tính năng ạ?');
      }
      finish() {}
      close() {}
    }
  `,
  tts: `
    export const TTS_VOICES = ['vannt'];
    export class SilentSynthesizer { async speak() {} close() {} }
    export class TtsStream extends SilentSynthesizer {
      async speak(_text, onAudio, cancelled) {
        if (!cancelled()) onAudio({ sampleRate: 16000, pcm: Buffer.alloc(6400) });
      }
    }
  `,
  recordings: `
    export const PRACTICE_RECORDING_CONTENT_TYPE = 'audio/wav';
    const recordings = new Map();
    function keyFor(call) { return '__mp_e2e_voice_recordings/' + call.id + '.wav'; }
    export async function storePracticeRecording(call, wav) {
      if (!Buffer.isBuffer(wav) || wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
        throw new Error('Expected the finished synthetic call WAV');
      }
      const key = keyFor(call);
      const duration = Math.max(1, Math.ceil(wav.readUInt32LE(40) / wav.readUInt32LE(28)));
      recordings.set(key, duration);
      return key;
    }
    export async function getPracticeRecordingUrl(call) {
      if (call.recordingDeletedAt || call.recordingKey !== keyFor(call)) return null;
      const duration = recordings.get(call.recordingKey);
      return duration === undefined ? null : '/' + call.recordingKey + '?seconds=' + duration;
    }
  `,
  recordingJobs: `
    export async function enqueueCompressPracticeRecording({ callId, sourceKey }) {
      if (sourceKey !== '__mp_e2e_voice_recordings/' + callId + '.wav') throw new Error('Unexpected synthetic recording key');
      return 'synthetic-e2e-' + callId;
    }
  `
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL ?? '';
    const result = nextResolve(specifier, context);
    if (!parent.includes('/apps/api/dist/services/practice/')) return result;
    const basename = parent.split('/').at(-1);
    const path = new URL(result.url).pathname;
    let match;
    if (['call.js', 'call-session.js'].includes(basename) && path.endsWith('/practice/customer-agent.js'))
      match = 'customer';
    if (basename === 'call-session.js' && path.endsWith('/practice/voice/soniox-stream.js')) match = 'stt';
    if (basename === 'call-session.js' && path.endsWith('/practice/voice/tts-stream.js')) match = 'tts';
    if (basename === 'call.js' && path.endsWith('/practice/recording.js')) match = 'recordings';
    if (basename === 'call.js' && (specifier === '@cio/jobs' || path.endsWith('/jobs/dist/index.js')))
      match = 'recordingJobs';
    if (!match) return result;
    return { url: 'data:text/javascript,' + encodeURIComponent(fixtureModules[match]), shortCircuit: true };
  }
});
