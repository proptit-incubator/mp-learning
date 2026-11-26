import { describe, expect, it } from 'vitest';
import { recommendRenewalStudyPlan, type RenewalDiagnosticEvidence } from '../src/functions/renewal-study-plan';

const context = { cycleId: 'cycle-1', assessmentRevision: 'revision-1' };
const evidence = (sectionId: string, scorePercent = 100): RenewalDiagnosticEvidence => ({
  sectionId,
  ...context,
  scorePercent,
  passThresholdPercent: 80
});

describe('recommendRenewalStudyPlan', () => {
  it('keeps mandatory and default sections in review even with perfect evidence', () => {
    expect(
      recommendRenewalStudyPlan({
        ...context,
        sections: [{ id: 'a' }, { id: 'b', mandatoryReview: true }],
        evidence: [evidence('a'), evidence('b')]
      })
    ).toEqual([
      { sectionId: 'a', recommendation: 'review', reason: 'mandatory' },
      { sectionId: 'b', recommendation: 'review', reason: 'mandatory' }
    ]);
  });

  it('preserves order and compares the exact score without rounding', () => {
    const sections = ['a', 'b', 'c'].map((id) => ({ id, mandatoryReview: false }));
    const plan = recommendRenewalStudyPlan({
      ...context,
      sections,
      evidence: [evidence('a', 80), evidence('b', 79.9)]
    });
    expect(plan).toEqual([
      { sectionId: 'a', recommendation: 'mastered', reason: 'passed' },
      { sectionId: 'b', recommendation: 'review', reason: 'below_threshold' },
      { sectionId: 'c', recommendation: 'review', reason: 'missing_evidence' }
    ]);
    expect(
      recommendRenewalStudyPlan({ ...context, sections, evidence: [evidence('a', 80), evidence('b', 79.9)] })
    ).toEqual(plan);
  });

  it('recommends the standard path without a diagnostic', () => {
    const plan = recommendRenewalStudyPlan({
      ...context,
      sections: [{ id: 'a', mandatoryReview: false }, { id: 'b' }]
    });
    expect(plan.map((row) => row.recommendation)).toEqual(['review', 'review']);
  });

  it('fails closed on duplicate sections and evidence', () => {
    const plan = recommendRenewalStudyPlan({
      ...context,
      sections: [
        { id: 'a', mandatoryReview: false },
        { id: 'a', mandatoryReview: false },
        { id: 'b', mandatoryReview: false }
      ],
      evidence: [evidence('a'), evidence('b'), evidence('b', 0)]
    });
    expect(plan.map((row) => row.reason)).toEqual(['duplicate_section', 'duplicate_section', 'invalid_evidence']);
  });

  it.each([
    { ...evidence('a'), cycleId: 'old' },
    { ...evidence('a'), assessmentRevision: 'old' },
    { ...evidence('a'), scorePercent: NaN },
    { ...evidence('a'), scorePercent: 101 },
    { ...evidence('a'), passThresholdPercent: -1 }
  ])('fails closed on stale or invalid evidence', (record) => {
    expect(
      recommendRenewalStudyPlan({ ...context, sections: [{ id: 'a', mandatoryReview: false }], evidence: [record] })[0]
        .recommendation
    ).toBe('review');
  });

  it('fails closed for empty identifiers and invalid mandatory settings', () => {
    const sections = [
      { id: '', mandatoryReview: false },
      { id: 'a', mandatoryReview: null as unknown as boolean },
      { id: 'b', mandatoryReview: false }
    ];
    expect(
      recommendRenewalStudyPlan({
        ...context,
        cycleId: '',
        sections,
        evidence: [evidence(''), evidence('a'), evidence('b')]
      }).map((row) => row.reason)
    ).toEqual(['invalid_section', 'mandatory', 'invalid_evidence']);
  });
});
