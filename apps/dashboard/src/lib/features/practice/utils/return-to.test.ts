import { describe, expect, it } from 'vitest';
import { getPracticeCallHref, sanitizeReturnTo } from './return-to';

describe('sanitizeReturnTo', () => {
  it('keeps same-origin paths, query included', () => {
    expect(sanitizeReturnTo('/courses/c1/lessons/l1')).toBe('/courses/c1/lessons/l1');
    expect(sanitizeReturnTo('/courses/c1/lessons/l1?tab=2')).toBe('/courses/c1/lessons/l1?tab=2');
  });

  it('drops anything that could leave the origin', () => {
    expect(sanitizeReturnTo('//evil.example')).toBeNull();
    expect(sanitizeReturnTo('/\\evil.example')).toBeNull();
    expect(sanitizeReturnTo('/\t/evil.example')).toBeNull();
    expect(sanitizeReturnTo('https://evil.example')).toBeNull();
    expect(sanitizeReturnTo('javascript:alert(1)')).toBeNull();
    expect(sanitizeReturnTo('courses/c1')).toBeNull();
  });

  it('treats a missing value as no return path', () => {
    expect(sanitizeReturnTo(null)).toBeNull();
    expect(sanitizeReturnTo(undefined)).toBeNull();
    expect(sanitizeReturnTo('')).toBeNull();
  });
});

describe('getPracticeCallHref', () => {
  it('encodes the return path so it survives the round trip', () => {
    const href = getPracticeCallHref('s1', '/courses/c1/lessons/l1?tab=2');
    const returnTo = new URL(href, 'https://app.example').searchParams.get('returnTo');

    expect(href.startsWith('/lms/practice/s1?')).toBe(true);
    expect(sanitizeReturnTo(returnTo)).toBe('/courses/c1/lessons/l1?tab=2');
  });
});
