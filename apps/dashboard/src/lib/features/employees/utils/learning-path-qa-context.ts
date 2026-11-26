import { ZLearningPathParam, ZLearningPathQaParam } from '@cio/utils/validation/learning-path';

export type PathQaContext = { pathId: string; employeeId: string };
export type PathQaScope = 'organization' | 'team';

export function readPathQaContext(parameters: URLSearchParams): PathQaContext | null {
  const parsed = ZLearningPathQaParam.safeParse({
    pathId: parameters.get('qaPath'),
    employeeId: parameters.get('qaEmployee')
  });
  if (!parsed.success) return null;
  return { pathId: parsed.data.pathId.toLowerCase(), employeeId: parsed.data.employeeId.toLowerCase() };
}

function qaQuery({ pathId, employeeId }: PathQaContext) {
  return new URLSearchParams({ qaPath: pathId, qaEmployee: employeeId });
}

export function readPathQaCallId(parameters: URLSearchParams): string | null {
  const value = ZLearningPathParam.safeParse({ pathId: parameters.get('qaCall') });
  return value.success ? value.data.pathId.toLowerCase() : null;
}

export function readPathQaReportScope(parameters: URLSearchParams, fallback: PathQaScope): PathQaScope {
  const scope = parameters.get('qaReportScope');
  return scope === 'team' || scope === 'organization' ? scope : fallback;
}

export function pathQaCallHref(
  callId: string,
  callScope: PathQaScope,
  context: PathQaContext,
  reportScope: PathQaScope = callScope
): string {
  const calls = callScope === 'team' ? '/lms/practice/calls/' : '/practice/calls/';
  const query = qaQuery(context);
  query.set('qaReportScope', reportScope);
  return calls + encodeURIComponent(callId) + '?' + query.toString();
}

export function pathQaReportHref(scope: PathQaScope, context: PathQaContext, callId: string): string {
  const query = qaQuery(context);
  query.set('qaCall', callId);
  const report = scope === 'team' ? '/lms/skills/team' : '/lms/employees';
  return report + '?' + query.toString();
}
