import type { OfficeTourObject } from '../scene/office-scene';

export type OfficeTourTarget =
  | { kind: 'none' }
  | { kind: 'element'; selector: string }
  | { kind: 'object'; object: OfficeTourObject };

/** One stop of the guided tour; its copy lives under `office.tour.steps.<id>`. */
export interface OfficeTourStep {
  id: string;
  target: OfficeTourTarget;
  shortcut: string | null;
}

const element = (id: string, shortcut: string | null = null): OfficeTourStep => ({
  id,
  target: { kind: 'element', selector: `[data-tour="${id}"]` },
  shortcut
});

const object = (id: string, target: OfficeTourObject, shortcut: string | null = 'E'): OfficeTourStep => ({
  id,
  target: { kind: 'object', object: target },
  shortcut
});

export const OFFICE_TOUR_STEPS: OfficeTourStep[] = [
  { id: 'welcome', target: { kind: 'none' }, shortcut: null },
  element('profile'),
  element('coin'),
  element('streak'),
  element('my_desk', 'H'),
  element('today', 'J'),
  element('leaderboard', 'L'),
  element('travel', 'M'),
  element('shop', 'B'),
  element('decorate', 'T'),
  element('people', 'P'),
  element('viewpoint', 'V'),
  element('minimap'),
  element('chat', 'Enter'),
  element('help', '?'),
  element('settings'),
  element('classic'),
  object('monitor', 'monitor'),
  object('headset', 'headset'),
  object('pinboard', 'pinboard'),
  object('bookshelf', 'bookshelf'),
  object('trophy_shelf', 'trophyShelf'),
  object('buddy', 'buddy'),
  object('drawer', 'drawer'),
  object('activity', 'activity'),
  object('honor', 'leaderboard', 'L')
];

/** The steps shown the first time someone opens the office; the help button shows every step. */
export const OFFICE_TOUR_FIRST_RUN_IDS: readonly string[] = [
  'welcome',
  'profile',
  'coin',
  'streak',
  'today',
  'monitor',
  'shop',
  'decorate',
  'help'
];

/** The first element on the page a tour step points at that is actually laid out, if any. */
export function tourElement(selector: string): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(selector);
  for (const candidate of candidates) {
    const bounds = candidate.getBoundingClientRect();
    if (bounds.width > 0 && bounds.height > 0) return candidate;
  }

  return null;
}
