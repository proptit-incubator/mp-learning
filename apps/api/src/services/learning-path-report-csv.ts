type CsvReportRow = {
  employeeCode: string;
  fullname: string;
  requiredSatisfied: number;
  requiredTotal: number;
  dueDate: string | null;
  completed: boolean;
  requiredExpired: number;
  overdue: boolean;
  dueSoon: boolean;
  roleRuleId: string | null;
};

function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[=+@-]/.test(text.trimStart()) || /^[\r\n\t]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function toLearningPathReportCsv(rows: readonly CsvReportRow[]) {
  const header = [
    'employee_code',
    'employee_name',
    'required_completed',
    'required_total',
    'due_date_utc',
    'coursework_status',
    'assignment_source'
  ];
  const lines = rows.map((row) => [
    row.employeeCode,
    row.fullname,
    row.requiredSatisfied,
    row.requiredTotal,
    row.dueDate ? new Date(row.dueDate).toISOString() : '',
    row.completed
      ? 'completed'
      : row.requiredExpired
        ? 'renewing'
        : row.overdue
          ? 'overdue'
          : row.dueSoon
            ? 'due_soon'
            : 'active',
    row.roleRuleId ? 'automatic' : 'manual'
  ]);
  return '\ufeff' + [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
