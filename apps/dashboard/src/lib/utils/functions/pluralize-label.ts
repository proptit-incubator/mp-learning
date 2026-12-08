import pluralize from 'pluralize';
import { getIntlLocale } from './intl-locale';

/**
 * Returns `"{count} {label}"`, pluralizing `label` with English rules only while the active locale is English.
 */
export function pluralizeLabel(label: string, count: number): string {
  if (getIntlLocale() !== 'en') return `${count} ${label}`;

  return pluralize(label, count, true);
}
