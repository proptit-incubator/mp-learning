import { describe, expect, it } from 'vitest';

import {
  alignScriptToWords,
  normalizeAlignmentToken,
  type TranscriptWordTiming
} from '../src/functions/transcript-alignment';
import { parseWebVtt, segmentsToWebVtt } from '../src/functions/transcript-vtt';

function timedWords(text: string, secondsPerWord = 0.5, startAt = 0): TranscriptWordTiming[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => ({
      word,
      start: startAt + index * secondsPerWord,
      end: startAt + index * secondsPerWord + secondsPerWord * 0.8
    }));
}

describe('normalizeAlignmentToken', () => {
  it('lowercases, strips punctuation and keeps Vietnamese letters', () => {
    expect(normalizeAlignmentToken('Zalo,')).toBe('zalo');
    expect(normalizeAlignmentToken('“Khách')).toBe('khách');
    expect(normalizeAlignmentToken('–')).toBe('');
  });

  it('compares decomposed and precomposed Vietnamese the same', () => {
    expect(normalizeAlignmentToken('Việt')).toBe(normalizeAlignmentToken('Việt'));
  });
});

describe('alignScriptToWords', () => {
  it('shows the script words even where the recogniser misheard them', () => {
    const script = 'Chào mừng bạn đến với MPT. Hãy nhắn tin qua Zalo nhé.';
    const words = timedWords('chào mừng bạn đến với MVT hãy nhắn tin qua Zolo nhé');

    const result = alignScriptToWords(script, words);

    expect(result.segments.map((segment) => segment.text)).toEqual([
      'Chào mừng bạn đến với MPT.',
      'Hãy nhắn tin qua Zalo nhé.'
    ]);
    expect(result.referenceTokenCount).toBe(12);
    expect(result.matchedTokenCount).toBe(10);
  });

  it('times cues from the matched words with a lead-in and tail', () => {
    const result = alignScriptToWords('Một hai ba. Bốn năm sáu.', timedWords('một hai ba bốn năm sáu', 1, 10));

    expect(result.segments).toEqual([
      { start: 9.85, end: 12.85, text: 'Một hai ba.' },
      { start: 12.85, end: 16.1, text: 'Bốn năm sáu.' }
    ]);
  });

  it('interpolates an unmatched word between its timed neighbours', () => {
    const words: TranscriptWordTiming[] = [
      { word: 'một', start: 0, end: 1 },
      { word: 'xxx', start: 1, end: 2 },
      { word: 'ba', start: 3, end: 4 }
    ];

    const result = alignScriptToWords('Một hai ba', words);

    expect(result.matchedTokenCount).toBe(2);
    expect(result.segments).toEqual([{ start: 0, end: 4.3, text: 'Một hai ba' }]);
  });

  it('keeps cues in order and never lets one end after the next starts', () => {
    const script = 'Câu một. Câu hai. Câu ba.';
    const words = timedWords('câu một câu hai câu ba', 0.1);

    const { segments } = alignScriptToWords(script, words);

    for (let index = 1; index < segments.length; index++) {
      expect(segments[index].start).toBeGreaterThan(segments[index - 1].start);
      expect(segments[index - 1].end).toBeLessThanOrEqual(segments[index].start);
    }
  });

  it('splits a long sentence at the comma closest to its middle', () => {
    const script =
      'Khi khách hàng gọi đến tổng đài, nhân viên chăm sóc khách hàng cần lắng nghe thật kỹ, sau đó xác nhận lại nhu cầu của khách một cách rõ ràng.';
    const words = timedWords(script.replace(/[,.]/g, ''));

    const { segments } = alignScriptToWords(script, words);

    expect(segments.map((segment) => segment.text)).toEqual([
      'Khi khách hàng gọi đến tổng đài, nhân viên chăm sóc khách hàng cần lắng nghe thật kỹ,',
      'sau đó xác nhận lại nhu cầu của khách một cách rõ ràng.'
    ]);
    expect(segments.every((segment) => segment.text.length <= 95)).toBe(true);
  });

  it('splits near the middle of a long sentence without punctuation', () => {
    const script = Array.from({ length: 40 }, (_, index) => `từ${index}`).join(' ');

    const { segments } = alignScriptToWords(script, timedWords(script), { maxCueChars: 60 });

    expect(segments.length).toBeGreaterThan(1);
    expect(segments.every((segment) => segment.text.length <= 60)).toBe(true);
    expect(segments.map((segment) => segment.text).join(' ')).toBe(script);
  });

  it('treats each line of the script as its own cue', () => {
    const result = alignScriptToWords('Tiêu đề bài học\nNội dung chính', timedWords('tiêu đề bài học nội dung chính'));

    expect(result.segments.map((segment) => segment.text)).toEqual(['Tiêu đề bài học', 'Nội dung chính']);
  });

  it('drops bracketed marker lines such as slide headings', () => {
    const result = alignScriptToWords('[Slide 1]\nXin chào.\n\n[Slide 2]\nTạm biệt.', timedWords('xin chào tạm biệt'));

    expect(result.segments.map((segment) => segment.text)).toEqual(['Xin chào.', 'Tạm biệt.']);
    expect(result.referenceTokenCount).toBe(4);
  });

  it('matches a script token against its spoken form', () => {
    const script = 'Đạt chuẩn ISO 9001 năm nay.';
    const words = timedWords('đạt chuẩn i sô chín không không một năm nay');

    const result = alignScriptToWords(script, words, { spokenForms: { '9001': ['chín', 'không', 'không', 'một'] } });

    expect(result.matchedTokenCount).toBe(8);
    expect(result.segments.map((segment) => segment.text)).toEqual(['Đạt chuẩn ISO 9001 năm nay.']);
  });

  it('returns no cues when there is nothing to time against', () => {
    expect(alignScriptToWords('Xin chào', []).segments).toEqual([]);
    expect(alignScriptToWords('   ', timedWords('xin chào')).segments).toEqual([]);
  });

  it('places script words before the first match at the first recognised word', () => {
    const words: TranscriptWordTiming[] = [
      { word: 'nhạc', start: 2, end: 3 },
      { word: 'ba', start: 5, end: 6 }
    ];

    const { segments } = alignScriptToWords('Một hai ba', words);

    expect(segments).toEqual([{ start: 1.85, end: 6.3, text: 'Một hai ba' }]);
  });
});

describe('parseWebVtt', () => {
  it('round-trips segments written by segmentsToWebVtt', () => {
    const segments = [
      { start: 0.12, end: 3.5, text: 'Xin chào các bạn.' },
      { start: 3.5, end: 3725.25, text: 'Hôm nay chúng ta học về Zalo OA.' }
    ];

    expect(parseWebVtt(segmentsToWebVtt(segments))).toEqual(segments);
  });

  it('accepts minute-only timestamps, cue settings, tags, CRLF and multi-line cues', () => {
    const vtt =
      '﻿WEBVTT\r\n\r\nNOTE ghi chú\r\n\r\nintro\r\n00:01.000 --> 00:04.250 align:start\r\n<v Người dẫn>Dòng một\r\ndòng hai</v>\r\n';

    expect(parseWebVtt(vtt)).toEqual([{ start: 1, end: 4.25, text: 'Dòng một dòng hai' }]);
  });

  it('skips cues with invalid timings or no text', () => {
    const vtt = 'WEBVTT\n\n00:00:01.000 --> nope\nmất\n\n00:00:02.000 --> 00:00:03.000\n\n';

    expect(parseWebVtt(vtt)).toEqual([]);
  });
});
