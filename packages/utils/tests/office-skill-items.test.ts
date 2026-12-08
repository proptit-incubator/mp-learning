import { describe, expect, it } from 'vitest';

import { OFFICE_CATALOG_SEED } from '../src/constants/office-catalog';
import {
  OFFICE_SKILL_ITEM_KEYS,
  hasEarnedOfficeSkillItem,
  officeSkillItemFor,
  officeVerifiedSkillLevel
} from '../src/functions/office-skill-items';
import { SKILL_ICONS } from '../src/validation/skills';

describe('office skill items', () => {
  it('gives every skill icon a skill item that the catalogue grants and never sells', () => {
    for (const icon of SKILL_ICONS) {
      const item = OFFICE_CATALOG_SEED.find((seed) => seed.key === officeSkillItemFor(icon));

      expect(item?.rarity).toBe('SKILL');
      expect(item?.priceCoin).toBeNull();
      expect(item?.grantedAtLevel).toBeNull();
    }
  });

  it('falls back to the golden headset for a skill without a known icon', () => {
    expect(officeSkillItemFor('')).toBe('golden-headset');
    expect(officeSkillItemFor('unknown')).toBe('golden-headset');
  });

  it('has a catalogue entry for every skill item key', () => {
    const catalogueKeys = new Set(OFFICE_CATALOG_SEED.map((seed) => seed.key));

    expect(OFFICE_SKILL_ITEM_KEYS.every((key) => catalogueKeys.has(key))).toBe(true);
  });

  it('counts only practice grades and reviews as verified', () => {
    expect(officeVerifiedSkillLevel({ SELF: { level: 4 }, MANAGER: { level: 4 } })).toBeNull();
    expect(officeVerifiedSkillLevel({ PRACTICE: { level: 2 }, REVIEW: { level: 3 }, SELF: { level: 4 } })).toBe(3);
  });

  it('earns the item from level 3 on a verified source only', () => {
    expect(hasEarnedOfficeSkillItem({ PRACTICE: { level: 2 } })).toBe(false);
    expect(hasEarnedOfficeSkillItem({ MANAGER: { level: 4 }, SELF: { level: 4 } })).toBe(false);
    expect(hasEarnedOfficeSkillItem({ PRACTICE: { level: 3 } })).toBe(true);
    expect(hasEarnedOfficeSkillItem({ REVIEW: { level: 4 } })).toBe(true);
  });
});
