import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { checkRenewalDiagnosticPreview } from './renewal-diagnostic-preview';

describe('checkRenewalDiagnosticPreview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns true for a ready diagnostic and clears the timeout', async () => {
    const request = vi.fn(async (_signal: AbortSignal) => true);

    await expect(checkRenewalDiagnosticPreview(request, 10)).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(10);
    expect(request.mock.calls[0][0].aborted).toBe(false);
  });

  it('returns false for an unavailable diagnostic and clears the timeout', async () => {
    await expect(checkRenewalDiagnosticPreview(async () => false, 10)).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns false on rejection and clears the timeout', async () => {
    await expect(checkRenewalDiagnosticPreview(() => Promise.reject(new Error('offline')), 10)).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns false on a synchronous error and clears the timeout', async () => {
    await expect(
      checkRenewalDiagnosticPreview(() => {
        throw new Error('request failed');
      }, 10)
    ).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns false at the deadline and aborts a request that never settles', async () => {
    const request = vi.fn((_signal: AbortSignal) => new Promise<boolean>(() => {}));
    const preview = checkRenewalDiagnosticPreview(request, 10);
    const signal = request.mock.calls[0][0];

    await vi.advanceTimersByTimeAsync(9);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(preview).resolves.toBe(false);
    expect(signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores a late successful response', async () => {
    const preview = checkRenewalDiagnosticPreview(
      () => new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 20)),
      10
    );

    await vi.advanceTimersByTimeAsync(10);
    await expect(preview).resolves.toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await expect(preview).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('handles a rejection after the timeout without an unhandled rejection', async () => {
    const preview = checkRenewalDiagnosticPreview(
      () => new Promise<boolean>((_, reject) => setTimeout(() => reject(new Error('late failure')), 20)),
      10
    );

    await vi.advanceTimersByTimeAsync(10);
    await expect(preview).resolves.toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await expect(preview).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
