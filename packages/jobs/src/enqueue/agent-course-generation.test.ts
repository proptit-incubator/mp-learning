import assert from 'node:assert/strict';
import test from 'node:test';

import { toAgentCourseGenerationJobId } from './agent-course-generation';

test('every enqueue of the same run attempt gets a distinct job id', () => {
  const firstJobId = toAgentCourseGenerationJobId('run-1', 1);
  const resumedJobId = toAgentCourseGenerationJobId('run-1', 1);

  assert.notEqual(firstJobId, resumedJobId);
  assert.ok(firstJobId.startsWith('agent-course-generation-run-1-1-'));
});
