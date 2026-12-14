import { describe, expect, it } from 'vitest';

import { ContentType } from '../src/constants/content';
import {
  annotateContentItem,
  computeProgressionAccess,
  flattenNavigableItems,
  getDefaultExerciseCompletionRules,
  getProgressionSectionKeys,
  normalizeCourseProgressionMode,
  type CourseProgressionMode,
  type ProgressionLockReason
} from '../src/functions/course-progression';

type TestItem = {
  id: string;
  type: ContentType;
  order?: number | null;
  isComplete?: boolean | null;
  isUnlocked?: boolean | null;
  completionPolicy?: string | null;
  accessible?: boolean;
  lockReason?: ProgressionLockReason | null;
};

function lesson(id: string, order: number, options: Partial<TestItem> = {}): TestItem {
  return {
    id,
    type: ContentType.Lesson,
    order,
    isComplete: false,
    isUnlocked: true,
    completionPolicy: 'manual',
    ...options
  };
}

function exercise(id: string, order: number, options: Partial<TestItem> = {}): TestItem {
  return {
    id,
    type: ContentType.Exercise,
    order,
    isComplete: false,
    isUnlocked: true,
    ...options
  };
}

describe('flattenNavigableItems', () => {
  it('orders grouped content section-by-section instead of by global order values', () => {
    const content = {
      grouped: true,
      sections: [
        {
          items: [lesson('section-1-lesson-1', 1), lesson('section-1-lesson-2', 2)]
        },
        {
          items: [lesson('section-2-lesson-1', 1), lesson('section-2-lesson-2', 2)]
        }
      ],
      items: []
    };

    const flattenedIds = flattenNavigableItems(content).map((item) => item.id);

    expect(flattenedIds).toEqual([
      'section-1-lesson-1',
      'section-1-lesson-2',
      'section-2-lesson-1',
      'section-2-lesson-2'
    ]);
  });

  it('sorts ungrouped content by order', () => {
    const content = {
      grouped: false,
      sections: [],
      items: [lesson('lesson-3', 3), lesson('lesson-1', 1), lesson('lesson-2', 2)]
    };

    const flattenedIds = flattenNavigableItems(content).map((item) => item.id);

    expect(flattenedIds).toEqual(['lesson-1', 'lesson-2', 'lesson-3']);
  });

  it('does not mutate the source content array for ungrouped courses', () => {
    const items = [lesson('lesson-2', 2), lesson('lesson-1', 1)];
    const content = {
      grouped: false,
      sections: [],
      items
    };

    flattenNavigableItems(content);

    expect(content.items.map((item) => item.id)).toEqual(['lesson-2', 'lesson-1']);
  });
});

describe('computeProgressionAccess', () => {
  it('unlocks the next item in the same section after the previous item is complete', () => {
    const content = {
      grouped: true,
      sections: [
        {
          items: [lesson('section-1-lesson-1', 1, { isComplete: true }), lesson('section-1-lesson-2', 2)]
        },
        {
          items: [lesson('section-2-lesson-1', 1), lesson('section-2-lesson-2', 2)]
        }
      ],
      items: []
    };
    const navigableItems = flattenNavigableItems(content);

    const accessById = computeProgressionAccess({
      navigableItems,
      progressionMode: 'sequential'
    });

    expect(accessById.get('section-1-lesson-1')).toEqual({ accessible: true, lockReason: null });
    expect(accessById.get('section-1-lesson-2')).toEqual({ accessible: true, lockReason: null });
    expect(accessById.get('section-2-lesson-1')).toEqual({
      accessible: false,
      lockReason: 'progression_blocked'
    });
    expect(accessById.get('section-2-lesson-2')).toEqual({
      accessible: false,
      lockReason: 'progression_blocked'
    });
  });

  it('keeps all items accessible in free progression mode', () => {
    const navigableItems = [lesson('lesson-1', 1), lesson('lesson-2', 2, { isComplete: false })];

    const accessById = computeProgressionAccess({
      navigableItems,
      progressionMode: 'free'
    });

    expect(accessById.get('lesson-1')).toEqual({ accessible: true, lockReason: null });
    expect(accessById.get('lesson-2')).toEqual({ accessible: true, lockReason: null });
  });

  it('blocks teacher-locked items before sequential progression rules', () => {
    const navigableItems = [lesson('lesson-1', 1, { isComplete: true }), lesson('lesson-2', 2, { isUnlocked: false })];

    const accessById = computeProgressionAccess({
      navigableItems,
      progressionMode: 'sequential'
    });

    expect(accessById.get('lesson-2')).toEqual({
      accessible: false,
      lockReason: 'teacher_locked'
    });
  });

  it('does not let a hidden item block the items after it', () => {
    const navigableItems = [
      lesson('lesson-1', 1, { isComplete: true }),
      lesson('lesson-2', 2, { isUnlocked: false }),
      lesson('lesson-3', 3)
    ];

    const accessById = computeProgressionAccess({
      navigableItems,
      progressionMode: 'sequential'
    });

    expect(accessById.get('lesson-3')).toEqual({ accessible: true, lockReason: null });
  });

  it('does not block progression on lessons with completion policy none', () => {
    const navigableItems = [
      lesson('lesson-1', 1, { isComplete: false, completionPolicy: 'none' }),
      lesson('lesson-2', 2)
    ];

    const accessById = computeProgressionAccess({
      navigableItems,
      progressionMode: 'sequential'
    });

    expect(accessById.get('lesson-2')).toEqual({ accessible: true, lockReason: null });
  });

  it('blocks progression until exercises are complete', () => {
    const navigableItems = [
      lesson('lesson-1', 1, { isComplete: true }),
      exercise('exercise-1', 2),
      lesson('lesson-2', 3)
    ];

    const accessById = computeProgressionAccess({
      navigableItems,
      progressionMode: 'sequential'
    });

    expect(accessById.get('exercise-1')).toEqual({ accessible: true, lockReason: null });
    expect(accessById.get('lesson-2')).toEqual({
      accessible: false,
      lockReason: 'progression_blocked'
    });
  });
});

describe('computeProgressionAccess in section mode', () => {
  type TestSection = { id: string; order: number; items: TestItem[] };

  function sectionAccess(
    sections: TestSection[],
    progressionMode: CourseProgressionMode = 'section',
    items: TestItem[] = []
  ) {
    const content = { grouped: true, sections, items };

    return computeProgressionAccess({
      navigableItems: flattenNavigableItems(content),
      progressionMode,
      sectionKeyById: getProgressionSectionKeys(content)
    });
  }

  const open = { accessible: true, lockReason: null };
  const gated = { accessible: false, lockReason: 'section_gate' };

  it('keeps items inside the first section free regardless of order or completion', () => {
    const accessById = sectionAccess([
      { id: 's1', order: 1, items: [exercise('s1-ex', 1), lesson('s1-theory', 2)] },
      { id: 's2', order: 2, items: [lesson('s2-theory', 1)] }
    ]);

    expect(accessById.get('s1-ex')).toEqual(open);
    expect(accessById.get('s1-theory')).toEqual(open);
    expect(accessById.get('s2-theory')).toEqual(gated);
  });

  it('locks every later section until prior exercises and practice lessons are complete', () => {
    const accessById = sectionAccess([
      {
        id: 's1',
        order: 1,
        items: [
          exercise('s1-ex', 1, { isComplete: true }),
          lesson('s1-practice', 2, { completionPolicy: 'practice_pass', isComplete: false })
        ]
      },
      { id: 's2', order: 2, items: [lesson('s2-theory', 1, { isComplete: true })] },
      { id: 's3', order: 3, items: [lesson('s3-theory', 1)] }
    ]);

    expect(accessById.get('s2-theory')).toEqual(gated);
    expect(accessById.get('s3-theory')).toEqual(gated);
  });

  it('opens the next section once prior exercises and practice lessons are complete', () => {
    const accessById = sectionAccess([
      {
        id: 's1',
        order: 1,
        items: [
          exercise('s1-ex', 1, { isComplete: true }),
          lesson('s1-practice', 2, { completionPolicy: 'practice_pass', isComplete: true })
        ]
      },
      { id: 's2', order: 2, items: [exercise('s2-ex', 1), lesson('s2-theory', 2)] },
      { id: 's3', order: 3, items: [lesson('s3-theory', 1)] }
    ]);

    expect(accessById.get('s2-ex')).toEqual(open);
    expect(accessById.get('s2-theory')).toEqual(open);
    expect(accessById.get('s3-theory')).toEqual(gated);
  });

  it('never lets incomplete theory lessons gate the next section', () => {
    const accessById = sectionAccess([
      {
        id: 's1',
        order: 1,
        items: [
          lesson('s1-manual', 1, { completionPolicy: 'manual' }),
          lesson('s1-video', 2, { completionPolicy: 'video_watch' })
        ]
      },
      { id: 's2', order: 2, items: [lesson('s2-theory', 1)] }
    ]);

    expect(accessById.get('s2-theory')).toEqual(open);
  });

  it('keeps the gate closed while an exercise is below its pass threshold', () => {
    const scoreById = new Map([['s1-ex', 60]]);
    const content = {
      grouped: true,
      sections: [
        { id: 's1', order: 1, items: [exercise('s1-ex', 1)] },
        { id: 's2', order: 2, items: [lesson('s2-theory', 1)] }
      ],
      items: []
    };
    const accessFor = (passThreshold: number) =>
      computeProgressionAccess({
        navigableItems: flattenNavigableItems(content),
        progressionMode: 'section',
        sectionKeyById: getProgressionSectionKeys(content),
        isComplete: (item) => item.type !== ContentType.Exercise || (scoreById.get(item.id) ?? 0) >= passThreshold
      });

    expect(accessFor(70).get('s2-theory')).toEqual(gated);
    expect(accessFor(50).get('s2-theory')).toEqual(open);
  });

  it('does not let hidden exercises gate later sections', () => {
    const accessById = sectionAccess([
      { id: 's1', order: 1, items: [exercise('s1-hidden', 1, { isUnlocked: false })] },
      { id: 's2', order: 2, items: [lesson('s2-theory', 1)] }
    ]);

    expect(accessById.get('s1-hidden')).toEqual({ accessible: false, lockReason: 'teacher_locked' });
    expect(accessById.get('s2-theory')).toEqual(open);
  });

  it('treats an item outside any section as its own section', () => {
    const accessById = sectionAccess(
      [
        { id: 'ungrouped', order: 2, items: [exercise('loose-ex', 2), lesson('loose-theory', 3)] },
        { id: 's1', order: 1, items: [lesson('s1-theory', 1)] }
      ].sort((left, right) => left.order - right.order)
    );

    expect(accessById.get('s1-theory')).toEqual(open);
    expect(accessById.get('loose-ex')).toEqual(open);
    expect(accessById.get('loose-theory')).toEqual(gated);
  });

  it('leaves free and sequential behaviour unchanged for the same content', () => {
    const sections = [
      { id: 's1', order: 1, items: [exercise('s1-ex', 1), lesson('s1-theory', 2)] },
      { id: 's2', order: 2, items: [lesson('s2-theory', 1)] }
    ];

    const freeAccess = sectionAccess(sections, 'free');
    const sequentialAccess = sectionAccess(sections, 'sequential');

    expect([...freeAccess.values()].every((access) => access.accessible)).toBe(true);
    expect(sequentialAccess.get('s1-theory')).toEqual({ accessible: false, lockReason: 'progression_blocked' });
    expect(sequentialAccess.get('s2-theory')).toEqual({ accessible: false, lockReason: 'progression_blocked' });
  });
});

describe('normalizeCourseProgressionMode', () => {
  it('accepts known modes and falls back to free', () => {
    expect(normalizeCourseProgressionMode('section')).toBe('section');
    expect(normalizeCourseProgressionMode('sequential')).toBe('sequential');
    expect(normalizeCourseProgressionMode(undefined)).toBe('free');
    expect(normalizeCourseProgressionMode('random')).toBe('free');
  });
});

describe('getDefaultExerciseCompletionRules', () => {
  it('requires a 70% pass only in section mode', () => {
    expect(getDefaultExerciseCompletionRules('section')).toEqual({ completionPolicy: 'passed', passThreshold: 70 });
    expect(getDefaultExerciseCompletionRules('sequential')).toBeNull();
    expect(getDefaultExerciseCompletionRules('free')).toBeNull();
  });
});

describe('annotateContentItem', () => {
  it('applies computed access metadata to a content item', () => {
    const item = lesson('lesson-1', 1);
    const accessById = new Map([['lesson-1', { accessible: false, lockReason: 'progression_blocked' as const }]]);

    const annotated = annotateContentItem(item, accessById);

    expect(annotated.accessible).toBe(false);
    expect(annotated.lockReason).toBe('progression_blocked');
  });
});
