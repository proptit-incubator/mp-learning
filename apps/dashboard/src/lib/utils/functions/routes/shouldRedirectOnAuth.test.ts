import { describe, expect, it } from 'vitest';
import shouldRedirectOnAuth from './shouldRedirectOnAuth';

describe('shouldRedirectOnAuth', () => {
  it.each(['/', '/login', '/signup', '/onboarding', '/login/'])('redirects from %s', (path) => {
    expect(shouldRedirectOnAuth(path)).toBe(true);
  });

  it.each(['/onboarding-paths', '/lms/onboarding-paths/abc', '/courses/login-basics'])('keeps %s', (path) => {
    expect(shouldRedirectOnAuth(path)).toBe(false);
  });
});
