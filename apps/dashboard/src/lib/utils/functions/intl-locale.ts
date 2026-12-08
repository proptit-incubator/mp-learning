import { fromStore } from 'svelte/store';

import { locale } from './translations';

const activeLocale = fromStore(locale);

/**
 * Active UI locale as a BCP 47 tag for `Intl` formatters, defaulting to Vietnamese. Read inside markup or a
 * `$derived`, it re-runs when the language changes.
 */
export function getIntlLocale(): string {
  return activeLocale.current || 'vi';
}
