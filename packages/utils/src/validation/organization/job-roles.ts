import * as z from 'zod';

export const ZJobRoleCreate = z.strictObject({ name: z.string().trim().min(1).max(120) });
export const ZJobRoleParam = z.object({ jobRoleId: z.uuid() });
export const ZJobRoleEmployeesUpdate = z.strictObject({
  add: z.array(z.uuid()).max(500).default([]),
  remove: z.array(z.uuid()).max(500).default([])
});
