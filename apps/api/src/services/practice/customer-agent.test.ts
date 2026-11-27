import { describe, expect, it } from 'vitest';
import { getModelProvider, VOICE_CALL_MODEL_IDS } from '@cio/utils/agent-models';
import { findPracticeEvidenceTurn } from './customer-agent';

describe('findPracticeEvidenceTurn', () => {
  const transcript = [
    { speaker: 'customer' as const, text: 'Tôi muốn được hoàn tiền.', at: '' },
    { speaker: 'agent' as const, text: 'Dạ, em sẽ kiểm tra lại hóa đơn cho anh.', at: '' }
  ];

  it('matches a punctuation-tolerant quote to the learner’s turn', () => {
    expect(findPracticeEvidenceTurn('Em sẽ kiểm tra lại hóa đơn', transcript)).toBe(1);
  });

  it('rejects customer speech, invented evidence and partial words', () => {
    expect(findPracticeEvidenceTurn('Tôi muốn được hoàn tiền', transcript)).toBe(-1);
    expect(findPracticeEvidenceTurn('Em sẽ hoàn tiền', transcript)).toBe(-1);
    expect(findPracticeEvidenceTurn('kiểm tr', transcript)).toBe(-1);
  });
});

describe('getModelProvider', () => {
  it('maps every voice-call model to its provider', () => {
    expect(getModelProvider('gemini-3.5-flash-lite')).toBe('google');
    expect(getModelProvider('gpt-6-luna')).toBe('openai');
    expect(getModelProvider('claude-haiku-5-5')).toBe('anthropic');
    expect(VOICE_CALL_MODEL_IDS.every((modelId) => Boolean(getModelProvider(modelId)))).toBe(true);
  });
});
