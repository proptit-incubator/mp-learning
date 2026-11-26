import { ZPracticeScenarioParam } from '@cio/utils/validation/practice';
import type { PracticeResultsFilters, PracticeResultsMode } from './types';

export const PRACTICE_RESULTS_QUERY_KEYS = ['practiceResults', 'practicePage', 'practiceScenario', 'practiceWaiting48h'];

export function readPracticeResultsSelection(params: URLSearchParams) {
  const mode = params.get('practiceResults');
  if (mode !== 'pending' && mode !== 'recent') return null;

  const value = params.get('practicePage') ?? '1';
  const page = Number(value);
  const validPage = /^[1-9]\d*$/.test(value) && Number.isSafeInteger(page);

  const scenario = ZPracticeScenarioParam.safeParse({ scenarioId: params.get('practiceScenario') });
  const filters: PracticeResultsFilters = {
    scenarioId: scenario.success ? scenario.data.scenarioId : undefined,
    waiting48h: params.get('practiceWaiting48h') === 'true'
  };
  return { mode, page: validPage ? page : 1, filters };
}

export function practiceResultsSearch(mode: PracticeResultsMode, page: number, filters: PracticeResultsFilters = {}) {
  const params = new URLSearchParams({ practiceResults: mode });
  if (Number.isSafeInteger(page) && page > 1) params.set('practicePage', String(page));
  const scenario = ZPracticeScenarioParam.safeParse({ scenarioId: filters.scenarioId });
  if (scenario.success) params.set('practiceScenario', scenario.data.scenarioId);
  if (filters.waiting48h === true) params.set('practiceWaiting48h', 'true');

  return params.toString();
}

export function practiceResultsBackHref(params: URLSearchParams) {
  const selection = readPracticeResultsSelection(params);
  if (!selection) return '/practice';

  return `/practice?${practiceResultsSearch(selection.mode, selection.page, selection.filters)}`;
}
