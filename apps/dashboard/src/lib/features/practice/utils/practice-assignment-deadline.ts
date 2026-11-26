const vietnamDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

export function isPracticeAssignmentOverdue(dueDate: string | null, now: Date) {
  if (!dueDate) return false;

  const parts = Object.fromEntries(vietnamDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return dueDate < `${parts.year}-${parts.month}-${parts.day}`;
}
