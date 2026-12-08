import { SKILL_VERIFIED_SOURCES, type TSkillIcon, type TSkillRatingSource } from '../validation/skills';

export const OFFICE_SKILL_ITEM_KEYS = [
  'golden-headset',
  'empathy-crystal',
  'sales-compass',
  'negotiation-trophy',
  'knowledge-orb',
  'quality-shield'
] as const;
export type OfficeSkillItemKey = (typeof OFFICE_SKILL_ITEM_KEYS)[number];

/** The verified level a skill must reach before it earns its skill item. */
export const OFFICE_SKILL_ITEM_MIN_LEVEL = 3;

const ITEM_BY_ICON: Record<TSkillIcon, OfficeSkillItemKey> = {
  headset: 'golden-headset',
  phone: 'golden-headset',
  megaphone: 'golden-headset',
  'message-circle': 'golden-headset',
  zap: 'golden-headset',
  'users-round': 'golden-headset',
  smile: 'empathy-crystal',
  'heart-handshake': 'empathy-crystal',
  ear: 'empathy-crystal',
  target: 'sales-compass',
  search: 'sales-compass',
  lightbulb: 'sales-compass',
  handshake: 'negotiation-trophy',
  scale: 'negotiation-trophy',
  'badge-dollar-sign': 'negotiation-trophy',
  'door-open': 'negotiation-trophy',
  flame: 'negotiation-trophy',
  package: 'knowledge-orb',
  monitor: 'knowledge-orb',
  calculator: 'knowledge-orb',
  'graduation-cap': 'knowledge-orb',
  sparkles: 'knowledge-orb',
  'pen-line': 'knowledge-orb',
  'shield-check': 'quality-shield',
  'list-checks': 'quality-shield',
  clock: 'quality-shield'
};

export function isOfficeSkillItemKey(key: string): key is OfficeSkillItemKey {
  return (OFFICE_SKILL_ITEM_KEYS as readonly string[]).includes(key);
}

/** The skill item a skill earns, chosen by the skill's icon; a skill without a known icon earns the golden headset. */
export function officeSkillItemFor(icon: string): OfficeSkillItemKey {
  return ITEM_BY_ICON[icon as TSkillIcon] ?? 'golden-headset';
}

/** The highest current level among the verified sources of a skill, or null when no verified source has one. */
export function officeVerifiedSkillLevel(
  bySource: Partial<Record<TSkillRatingSource, { level: number }>>
): number | null {
  const levels = SKILL_VERIFIED_SOURCES.flatMap((source) => (bySource[source] ? [bySource[source]!.level] : []));

  return levels.length ? Math.max(...levels) : null;
}

/** Whether a skill has earned its item: a verified source currently rates it at the minimum level or above. */
export function hasEarnedOfficeSkillItem(bySource: Partial<Record<TSkillRatingSource, { level: number }>>): boolean {
  return (officeVerifiedSkillLevel(bySource) ?? 0) >= OFFICE_SKILL_ITEM_MIN_LEVEL;
}
