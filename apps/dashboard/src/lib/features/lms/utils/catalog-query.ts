import { DEFAULT_COURSE_SORT, parseCourseSortValue, type CourseSortBy } from '$features/course/utils/constants';

export const CATALOG_PAGE_SIZE = 12;
export const CATALOG_SEARCH_MAX_LENGTH = 200;

export interface CatalogQuery {
  search: string;
  skill: string;
  sort: CourseSortBy;
  page: number;
  saved: boolean;
}

const DEFAULT_QUERY: CatalogQuery = {
  search: '',
  skill: '',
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
  const skill = query.skill.toLowerCase();
  return {
    search: normalizeCatalogSearch(query.search),
    skill: /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(skill) ? skill : '',
    sort: query.saved ? DEFAULT_COURSE_SORT : parseCourseSortValue(query.sort),
    page: normalizePage(query.page),
    saved: query.saved
  };
}

export function parseCatalogQuery(params: URLSearchParams): CatalogQuery {
  const page = params.get('page') ?? '';
  return normalizeQuery({
    search: params.get('search') ?? '',
    skill: params.get('skill') ?? '',
    sort: parseCourseSortValue(params.get('sort')),
    page: /^\d+$/.test(page) ? Number(page) : 1,
    saved: params.get('saved') === '1'
  });
}

export function mergeCatalogSearchParams(current: URLSearchParams, query: CatalogQuery): URLSearchParams {
  const params = new URLSearchParams(current);
  const normalized = normalizeQuery(query);
  const values = {
    search: normalized.search,
    skill: normalized.skill,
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
  const filtersChanged =
    next.search !== current.search ||
    next.skill !== current.skill ||
    next.sort !== current.sort ||
    next.saved !== current.saved;

  return filtersChanged ? { ...next, page: 1 } : next;
}

export function clearCatalogFilters(current: CatalogQuery): CatalogQuery {
  return { ...DEFAULT_QUERY, saved: current.saved };
}

export function hasCatalogFilters(query: CatalogQuery): boolean {
  return Boolean(query.search || query.skill || query.sort !== DEFAULT_QUERY.sort);
}

export function lastCatalogPage(page: number, totalPages: number): number {
  return Math.min(page, Math.max(1, totalPages));
}
