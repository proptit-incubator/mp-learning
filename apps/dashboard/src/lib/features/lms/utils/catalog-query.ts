import { DEFAULT_COURSE_SORT, parseCourseSortValue, type CourseSortBy } from '$features/course/utils/constants';

export const CATALOG_PAGE_SIZE = 12;
export const CATALOG_SEARCH_MAX_LENGTH = 200;

export interface CatalogQuery {
  search: string;
  sort: CourseSortBy;
  page: number;
  saved: boolean;
}

const DEFAULT_QUERY: CatalogQuery = {
  search: '',
  sort: DEFAULT_COURSE_SORT,
  page: 1,
  saved: false
};

function normalizeCatalogSearch(value: string): string {
  return value
    .trim()
    .slice(0, CATALOG_SEARCH_MAX_LENGTH)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd();
}

function normalizePage(value: number): number {
  return Number.isSafeInteger(value) && value >= 1 && Number.isSafeInteger((value - 1) * CATALOG_PAGE_SIZE) ? value : 1;
}

function normalizeQuery(query: CatalogQuery): CatalogQuery {
  return {
    search: normalizeCatalogSearch(query.search),
    sort: query.saved ? DEFAULT_COURSE_SORT : parseCourseSortValue(query.sort),
    page: normalizePage(query.page),
    saved: query.saved
  };
}

export function parseCatalogQuery(params: URLSearchParams): CatalogQuery {
  const page = params.get('page') ?? '';
  return normalizeQuery({
    search: params.get('search') ?? '',
    sort: parseCourseSortValue(params.get('sort')),
    page: /^\d+$/.test(page) ? Number(page) : 1,
    saved: params.get('saved') === '1'
  });
}

export function mergeCatalogSearchParams(current: URLSearchParams, query: CatalogQuery): URLSearchParams {
  const params = new URLSearchParams(current);
  params.delete('skill');
  const normalized = normalizeQuery(query);
  const values = {
    search: normalized.search,
    sort: normalized.sort === DEFAULT_QUERY.sort ? '' : normalized.sort,
    page: normalized.page === 1 ? '' : String(normalized.page),
    saved: normalized.saved ? '1' : ''
  };

  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }

  return params;
}

export function catalogSearchSuffix(params: URLSearchParams): string {
  const search = mergeCatalogSearchParams(params, parseCatalogQuery(params)).toString();
  return search ? `?${search}` : '';
}

export function changeCatalogQuery(current: CatalogQuery, patch: Partial<CatalogQuery>): CatalogQuery {
  const next = normalizeQuery({ ...current, ...patch });
  const filtersChanged = next.search !== current.search || next.sort !== current.sort || next.saved !== current.saved;

  return filtersChanged ? { ...next, page: 1 } : next;
}

export function clearCatalogFilters(current: CatalogQuery): CatalogQuery {
  return { ...DEFAULT_QUERY, saved: current.saved };
}

export function hasCatalogFilters(query: CatalogQuery): boolean {
  return Boolean(query.search || query.sort !== DEFAULT_QUERY.sort);
}

export function lastCatalogPage(page: number, totalPages: number): number {
  return Math.min(page, Math.max(1, totalPages));
}
