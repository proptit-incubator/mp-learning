import { describe, expect, it } from 'vitest';
import {
  pathQaCallHref,
  pathQaReportHref,
  readPathQaCallId,
  readPathQaContext,
  readPathQaReportScope
} from './learning-path-qa-context';

const context = {
  pathId: '7b0bc931-b166-453d-9b19-4154ce548b9c',
  employeeId: '30a02417-6904-4bc0-829a-16ca56b10ec0'
};
const callId = 'da916266-0a18-482e-a976-22d014315b20';

describe('learning-path QA context', () => {
  it.each([
    ['organization', '/practice/calls/', '/lms/employees'],
    ['team', '/lms/practice/calls/', '/lms/skills/team']
  ] as const)('returns to the authorized %s report with just the path and learner IDs', (scope, calls, report) => {
    const callUrl = new URL(pathQaCallHref(callId, scope, context), 'https://mp.test');
    expect(callUrl.pathname).toBe(calls + callId);
    const parsed = readPathQaContext(callUrl.searchParams);
    expect(parsed).toEqual(context);
    const reportUrl = new URL(pathQaReportHref(scope, parsed!, callId), 'https://mp.test');
    expect(reportUrl.pathname).toBe(report);
    expect(readPathQaContext(reportUrl.searchParams)).toEqual(context);
    expect(readPathQaCallId(reportUrl.searchParams)).toBe(callId);
  });

  it('requires both IDs and ignores untrusted redirect parameters', () => {
    expect(readPathQaContext(new URLSearchParams({ qaPath: context.pathId }))).toBeNull();
    expect(readPathQaContext(new URLSearchParams({ qaPath: '//outside.test', qaEmployee: context.employeeId }))).toBeNull();
    expect(
      readPathQaContext(
        new URLSearchParams({
          qaPath: context.pathId.toUpperCase(),
          qaEmployee: context.employeeId,
          returnTo: '//outside.test'
        })
      )
    ).toEqual(context);
  });

  it('keeps an organization report as the destination when HR uses the manager call viewer', () => {
    const url = new URL(pathQaCallHref(callId, 'team', context, 'organization'), 'https://mp.test');
    expect(url.pathname).toBe('/lms/practice/calls/' + callId);
    const scope = readPathQaReportScope(url.searchParams, 'team');
    expect(scope).toBe('organization');
    expect(pathQaReportHref(scope, context, callId)).toMatch(/^\/lms\/employees\?/);
    url.searchParams.set('qaReportScope', '//outside.test');
    expect(readPathQaReportScope(url.searchParams, 'team')).toBe('team');
  });
});
