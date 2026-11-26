import { normalizeLearningSearch } from '$features/lms/utils/learning-overview';
import type { ManagedPracticeScenario, ScenarioLibraryFilters } from './types';

export const DEFAULT_SCENARIO_LIBRARY_FILTERS: ScenarioLibraryFilters = {
  search: '',
  publication: 'ALL',
  difficulty: 'ALL',
  skillId: ''
};

export function filterScenarioLibrary(scenarios: ManagedPracticeScenario[], filters: ScenarioLibraryFilters) {
  const terms = normalizeLearningSearch(filters.search).split(/\s+/).filter(Boolean);

  return scenarios.filter((scenario) => {
    if (filters.publication !== 'ALL' && scenario.isPublished !== (filters.publication === 'PUBLISHED')) return false;

    if (filters.difficulty !== 'ALL' && scenario.difficulty !== filters.difficulty) return false;

    if (filters.skillId && !scenario.skillIds.includes(filters.skillId)) return false;

    const searchableFields = [scenario.title, scenario.summary, scenario.customerName, scenario.topic].map((field) =>
      normalizeLearningSearch(field ?? '')
    );

    return terms.every((term) => searchableFields.some((field) => field.includes(term)));
  });
}
