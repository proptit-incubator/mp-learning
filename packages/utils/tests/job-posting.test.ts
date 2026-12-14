import { describe, expect, it } from 'vitest';

import {
  canApplyToJobPosting,
  canWithdrawJobApplication,
  jobPostingPhase,
  jobPostingToday
} from '../src/functions/job-posting';

describe('jobPostingToday', () => {
  it('uses the Vietnam calendar day, not the UTC one', () => {
    expect(jobPostingToday(new Date('2026-12-07T18:30:00Z'))).toBe('2026-12-08');
    expect(jobPostingToday(new Date('2026-12-07T16:59:00Z'))).toBe('2026-12-07');
  });
});

describe('jobPostingPhase', () => {
  const today = '2026-12-07';

  it('keeps an open posting open through its closing date', () => {
    expect(jobPostingPhase({ status: 'OPEN', closesAt: '2026-12-07' }, today)).toBe('OPEN');
    expect(jobPostingPhase({ status: 'OPEN', closesAt: null }, today)).toBe('OPEN');
  });

  it('expires an open posting the day after it closes', () => {
    expect(jobPostingPhase({ status: 'OPEN', closesAt: '2026-12-06' }, today)).toBe('EXPIRED');
  });

  it('leaves drafts and closed postings as they are regardless of the date', () => {
    expect(jobPostingPhase({ status: 'DRAFT', closesAt: '2026-01-01' }, today)).toBe('DRAFT');
    expect(jobPostingPhase({ status: 'CLOSED', closesAt: '2027-01-01' }, today)).toBe('CLOSED');
  });
});

describe('canApplyToJobPosting', () => {
  it('allows a first application or a reapplication after withdrawing', () => {
    expect(canApplyToJobPosting('OPEN', null)).toBe(true);
    expect(canApplyToJobPosting('OPEN', 'WITHDRAWN')).toBe(true);
  });

  it('blocks a second live application', () => {
    expect(canApplyToJobPosting('OPEN', 'SUBMITTED')).toBe(false);
    expect(canApplyToJobPosting('OPEN', 'REJECTED')).toBe(false);
  });

  it('blocks postings that are not open', () => {
    expect(canApplyToJobPosting('EXPIRED', null)).toBe(false);
    expect(canApplyToJobPosting('CLOSED', null)).toBe(false);
    expect(canApplyToJobPosting('DRAFT', null)).toBe(false);
  });
});

describe('canWithdrawJobApplication', () => {
  it('allows withdrawing only before a decision', () => {
    expect(canWithdrawJobApplication('SUBMITTED')).toBe(true);
    expect(canWithdrawJobApplication('REVIEWING')).toBe(true);
    expect(canWithdrawJobApplication('ACCEPTED')).toBe(false);
    expect(canWithdrawJobApplication('REJECTED')).toBe(false);
    expect(canWithdrawJobApplication('WITHDRAWN')).toBe(false);
  });
});
