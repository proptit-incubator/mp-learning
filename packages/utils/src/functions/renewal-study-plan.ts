export type RenewalStudySection = { id: string; mandatoryReview?: boolean };

export type RenewalDiagnosticEvidence = {
  sectionId: string;
  cycleId: string;
  assessmentRevision: string;
  scorePercent: number;
  passThresholdPercent: number;
};

export type RenewalStudyRecommendation = {
  sectionId: string;
  recommendation: 'review' | 'mastered';
  reason:
    | 'mandatory'
    | 'invalid_section'
    | 'duplicate_section'
    | 'missing_evidence'
    | 'invalid_evidence'
    | 'below_threshold'
    | 'passed';
};

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

/** Recommends review only; callers must authenticate evidence and must not treat this result as completion or credit. */
export function recommendRenewalStudyPlan(input: {
  sections: readonly RenewalStudySection[];
  cycleId: string;
  assessmentRevision: string;
  evidence?: readonly RenewalDiagnosticEvidence[];
}): RenewalStudyRecommendation[] {
  const sectionCounts = new Map<string, number>();
  const evidenceBySection = new Map<string, RenewalDiagnosticEvidence[]>();
  for (const section of input.sections) sectionCounts.set(section.id, (sectionCounts.get(section.id) ?? 0) + 1);
  for (const evidence of input.evidence ?? []) {
    if (!evidence || typeof evidence !== 'object' || !validId(evidence.sectionId)) continue;
    const items = evidenceBySection.get(evidence.sectionId) ?? [];
    items.push(evidence);
    evidenceBySection.set(evidence.sectionId, items);
  }

  return input.sections.map((section) => {
    const review = (reason: RenewalStudyRecommendation['reason']): RenewalStudyRecommendation => ({
      sectionId: section.id,
      recommendation: 'review',
      reason
    });
    if (!validId(section.id)) return review('invalid_section');
    if ((sectionCounts.get(section.id) ?? 0) > 1) return review('duplicate_section');
    if (section.mandatoryReview !== false) return review('mandatory');
    const records = evidenceBySection.get(section.id) ?? [];
    if (!records.length) return review('missing_evidence');
    const record = records[0];
    if (
      records.length !== 1 ||
      !validId(input.cycleId) ||
      !validId(input.assessmentRevision) ||
      !validId(record.cycleId) ||
      !validId(record.assessmentRevision) ||
      record.cycleId !== input.cycleId ||
      record.assessmentRevision !== input.assessmentRevision ||
      typeof record.scorePercent !== 'number' ||
      !Number.isFinite(record.scorePercent) ||
      record.scorePercent < 0 ||
      record.scorePercent > 100 ||
      typeof record.passThresholdPercent !== 'number' ||
      !Number.isFinite(record.passThresholdPercent) ||
      record.passThresholdPercent < 0 ||
      record.passThresholdPercent > 100
    )
      return review('invalid_evidence');
    if (record.scorePercent < record.passThresholdPercent) return review('below_threshold');

    return { sectionId: section.id, recommendation: 'mastered', reason: 'passed' };
  });
}
