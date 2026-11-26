export type LearningPathItem = {
  id: string;
  position: number;
  required: boolean;
};

export type LearningPathItemEvidence = 'in_progress' | 'completed' | 'waived' | 'expired';

export type LearningPathItemState = 'not_started' | 'locked' | LearningPathItemEvidence;

type LearningPathProgressInput = {
  items: readonly LearningPathItem[];
  evidenceByItem: ReadonlyMap<string, LearningPathItemEvidence>;
  sequential: boolean;
};

type LearningPathProgress = {
  items: (LearningPathItem & { state: LearningPathItemState })[];
  requiredTotal: number;
  requiredSatisfied: number;
  requiredExpired: number;
  completed: boolean;
  nextRequiredItemId: string | null;
};

export function getLearningPathProgress({
  items,
  evidenceByItem,
  sequential
}: LearningPathProgressInput): LearningPathProgress {
  const orderedItems = [...items].sort((left, right) => left.position - right.position);
  let blocked = false;
  let requiredTotal = 0;
  let requiredSatisfied = 0;
  let requiredExpired = 0;
  let nextRequiredItemId: string | null = null;

  const progressItems = orderedItems.map((item) => {
    const evidence = evidenceByItem.get(item.id);
    const satisfied = evidence === 'completed' || evidence === 'waived';
    const state: LearningPathItemState = satisfied ? evidence : blocked ? 'locked' : (evidence ?? 'not_started');

    if (item.required) {
      requiredTotal++;
      if (evidence === 'expired') requiredExpired++;
      if (satisfied) {
        requiredSatisfied++;
      } else {
        if (!blocked) nextRequiredItemId ??= item.id;
        blocked = sequential;
      }
    }

    return { ...item, state };
  });

  return {
    items: progressItems,
    requiredTotal,
    requiredSatisfied,
    requiredExpired,
    completed: requiredTotal > 0 && requiredSatisfied === requiredTotal,
    nextRequiredItemId
  };
}
