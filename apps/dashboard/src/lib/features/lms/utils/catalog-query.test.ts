import { describe, expect, it } from 'vitest';
import {
  CATALOG_PAGE_SIZE,
  CATALOG_SEARCH_MAX_LENGTH,
  catalogSearchSuffix,
  changeCatalogQuery,
  clearCatalogFilters,
  hasCatalogFilters,
  lastCatalogPage,
  mergeCatalogSearchParams,
  parseCatalogQuery
} from './catalog-query';

const skillId = '9fa2e123-4cde-4aab-8c21-123456789abc';
const defaults = { search: '', skill: '', sort: 'date_created', page: 1, saved: false };

describe('catalog URL state', () => {
  it('restores a committed deep link including a Vietnamese search and page', () => {
    const params = new URLSearchParams({
      search: ' chăm sóc khách hàng ',
      skill: skillId.toUpperCase(),
      sort: 'lessons',
      page: '3'
    });
    const query = parseCatalogQuery(params);
    expect(query).toEqual({ search: 'chăm sóc khách hàng', skill: skillId, sort: 'lessons', page: 3, saved: false });
    expect(parseCatalogQuery(mergeCatalogSearchParams(params, query))).toEqual(query);
  });

  it('keeps existing Saved and skill deep links and ignores unsupported Saved sort', () => {
    const params = new URLSearchParams(`saved=1&skill=${skillId}&sort=last_updated_at&page=2`);
    const query = parseCatalogQuery(params);
    expect(query).toEqual({ ...defaults, saved: true, skill: skillId, page: 2 });
    expect(mergeCatalogSearchParams(params, query).toString()).toBe(`saved=1&skill=${skillId}&page=2`);
  });

  it.each(['0', '-3', '2.4', '1e3', '0x10', 'Infinity', 'NaN', '9007199254740992', '9007199254740991'])(
    'rejects invalid or unsafe page %s',
    (page) => {
      expect(parseCatalogQuery(new URLSearchParams({ page })).page).toBe(1);
    }
  );

  it('accepts positive decimal pages with safe offsets', () => {
    const page = Math.floor(Number.MAX_SAFE_INTEGER / CATALOG_PAGE_SIZE) + 1;
    expect(parseCatalogQuery(new URLSearchParams({ page: String(page) })).page).toBe(page);
    expect(parseCatalogQuery(new URLSearchParams('page=003')).page).toBe(3);
  });

  it('normalizes unsupported values and bounds search to the API limit', () => {
    const params = new URLSearchParams({
      skill: 'not-a-uuid',
      saved: 'true',
      sort: 'random',
      search: '  ' + 'a'.repeat(220) + '  '
    });
    const query = parseCatalogQuery(params);
    expect(query).toEqual({ ...defaults, search: 'a'.repeat(CATALOG_SEARCH_MAX_LENGTH) });
    expect(parseCatalogQuery(new URLSearchParams({ search: 'a'.repeat(199) + '😀' })).search).toBe('a'.repeat(199));
  });

  it('omits defaults and preserves unrelated parameters, including repeated values', () => {
    const params = new URLSearchParams(
      'utm=campaign&source=a&source=b&search=%20&skill=bad&sort=date_created&page=1&saved=0'
    );
    const query = parseCatalogQuery(params);
    expect(query).toEqual(defaults);
    expect(mergeCatalogSearchParams(params, query).toString()).toBe('utm=campaign&source=a&source=b');
    expect(mergeCatalogSearchParams(new URLSearchParams(), query).toString()).toBe('');
  });

  it('canonicalizes repeated owned parameters without changing unrelated ones', () => {
    const params = new URLSearchParams('page=2&page=3&source=a&source=b&search=hello&search=other');
    expect(mergeCatalogSearchParams(params, parseCatalogQuery(params)).toString()).toBe(
      'page=2&source=a&source=b&search=hello'
    );
  });

  it('produces the same normalized query suffix for a card and its back link', () => {
    const params = new URLSearchParams(`source=practice&saved=1&skill=${skillId}&page=3&sort=lessons`);
    const suffix = catalogSearchSuffix(params);
    expect(suffix).toBe(`?source=practice&saved=1&skill=${skillId}&page=3`);
    expect(catalogSearchSuffix(new URLSearchParams(suffix))).toBe(suffix);
    expect(catalogSearchSuffix(new URLSearchParams('page=1&search=%20'))).toBe('');
  });

  it('resets page for real filter changes and retains neighboring state', () => {
    const current = parseCatalogQuery(new URLSearchParams(`search=old&skill=${skillId}&sort=lessons&page=4`));
    expect(changeCatalogQuery(current, { search: 'new', sort: 'last_updated_at', page: 5 })).toEqual({
      ...current,
      search: 'new',
      sort: 'last_updated_at',
      page: 1
    });
    expect(changeCatalogQuery(current, { saved: true, search: 'new' })).toEqual({
      ...current,
      saved: true,
      search: 'new',
      sort: 'date_created',
      page: 1
    });
    expect(changeCatalogQuery(current, { search: ' old ', skill: skillId.toUpperCase() })).toEqual(current);
    expect(changeCatalogQuery(current, { page: 5 })).toEqual({ ...current, page: 5 });
  });

  it('clears search, skill, sort and page without changing the active tab', () => {
    const all = parseCatalogQuery(new URLSearchParams(`search=old&skill=${skillId}&sort=lessons&page=4`));
    const saved = changeCatalogQuery(all, { saved: true });
    expect(hasCatalogFilters(all)).toBe(true);
    expect(hasCatalogFilters(saved)).toBe(true);
    expect(clearCatalogFilters(all)).toEqual(defaults);
    expect(clearCatalogFilters(saved)).toEqual({ ...defaults, saved: true });
    expect(hasCatalogFilters(clearCatalogFilters(saved))).toBe(false);
    expect(
      mergeCatalogSearchParams(
        new URLSearchParams('ref=practice&saved=1&search=old'),
        clearCatalogFilters(saved)
      ).toString()
    ).toBe('ref=practice&saved=1');
  });

  it('corrects pages against the response, including when the final saved item is removed', () => {
    expect(lastCatalogPage(3, 2)).toBe(2);
    expect(lastCatalogPage(2, 0)).toBe(1);
    expect(lastCatalogPage(2, 4)).toBe(2);
  });
});
