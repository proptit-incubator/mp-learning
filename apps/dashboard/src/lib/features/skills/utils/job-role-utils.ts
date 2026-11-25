import { t } from '$lib/utils/functions/translations';

const VND_PER_MILLION = 1_000_000;

export function vndToMillions(amount: number | null): number | null {
  return amount === null ? null : amount / VND_PER_MILLION;
}

export function millionsToVnd(millions: number | null): number | null {
  return millions === null ? null : Math.round(millions * VND_PER_MILLION);
}

function formatMillions(amount: number): string {
  return (amount / VND_PER_MILLION).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
}

/** A monthly income range in VND as "8–12 triệu/tháng"; null when the role sets neither bound. */
export function formatSalaryRange(salaryMin: number | null, salaryMax: number | null): string | null {
  if (salaryMin !== null && salaryMax !== null) {
    const key = salaryMin === salaryMax ? 'skills.roles.salary.exact' : 'skills.roles.salary.range';

    return t.get(key, { min: formatMillions(salaryMin), max: formatMillions(salaryMax) });
  }
  if (salaryMin !== null) return t.get('skills.roles.salary.from', { min: formatMillions(salaryMin) });
  if (salaryMax !== null) return t.get('skills.roles.salary.up_to', { max: formatMillions(salaryMax) });

  return null;
}
