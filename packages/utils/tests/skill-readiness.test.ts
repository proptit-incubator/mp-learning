import { describe, expect, it } from 'vitest';

import { requiredForRole, roleReadiness, type SkillRequirement } from '../src/functions/skill-readiness';

function requirement(overrides: Partial<SkillRequirement> = {}): SkillRequirement {
  return { targetLevel: 3, isCore: true, level: 3, source: 'PRACTICE', ...overrides };
}

describe('roleReadiness', () => {
  it('returns null for a role without skills', () => {
    expect(roleReadiness([])).toBeNull();
  });

  it('is ready when every core skill is at target from a call-based source', () => {
    expect(roleReadiness([requirement(), requirement({ level: 4, source: 'REVIEW' })])).toBe('READY');
  });

  it('is not ready when a core skill is below target or unrated', () => {
    expect(roleReadiness([requirement(), requirement({ level: 2 })])).toBe('NOT_READY');
    expect(roleReadiness([requirement({ level: null, source: null })])).toBe('NOT_READY');
  });

  it('is unverified when a core skill reaches target only by manager or self rating', () => {
    expect(roleReadiness([requirement(), requirement({ source: 'MANAGER' })])).toBe('UNVERIFIED');
    expect(roleReadiness([requirement({ source: 'SELF' })])).toBe('UNVERIFIED');
  });

  it('ignores skills that are not core', () => {
    expect(roleReadiness([requirement(), requirement({ isCore: false, level: 1 })])).toBe('READY');
  });

  it('judges every skill when the role marks none as core', () => {
    expect(roleReadiness([requirement({ isCore: false }), requirement({ isCore: false, level: 1 })])).toBe('NOT_READY');
  });
});

describe('requiredForRole', () => {
  it('keeps the core skills, or every skill when none is core', () => {
    const core = { id: 'core', isCore: true };
    const extra = { id: 'extra', isCore: false };

    expect(requiredForRole([core, extra])).toEqual([core]);
    expect(requiredForRole([extra])).toEqual([extra]);
  });
});
