import { describe, expect, it } from 'vitest';
import { toLearningPathReportCsv } from './learning-path-report-csv';

describe('learning-path CSV', () => {
  it('keeps Vietnamese text and defuses formula cells while escaping quotes and commas', () => {
    const csv = toLearningPathReportCsv([
      {
        employeeCode: '  =1+1',
        fullname: 'Nguyễn, "Minh"',
        requiredSatisfied: 0,
        requiredTotal: 3,
        dueDate: '2027-01-01T07:00:00+07:00',
        completed: false,
        requiredExpired: 0,
        overdue: false,
        dueSoon: true,
        roleRuleId: 'rule'
      }
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"'  =1+1","Nguyễn, ""Minh"""`);
    expect(csv).toContain('"2027-01-01T00:00:00.000Z","due_soon","automatic"');
  });
});
