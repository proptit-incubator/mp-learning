import { describe, expect, it } from 'vitest';
import en from '$lib/utils/translations/en.json';
import vi from '$lib/utils/translations/vi.json';
import { generateLmsBreadcrumbs } from './lms-breadcrumb';
import type { NavItem } from './lms-navigation';

const navItems: NavItem[] = [
  { title: 'lms_navigation.home', path: '', url: '/lms' },
  { title: 'lms_navigation.my_learning', path: '/mylearning', url: '/lms/mylearning' },
  { title: 'lms_navigation.explore', path: '/explore', url: '/lms/explore', supportsDynamicSegment: true },
  {
    title: 'lms_navigation.community',
    path: '/community',
    url: '/lms/community',
    supportsDynamicSegment: true,
    nestedRoutes: [{ path: 'ask', titleKey: 'community.ask.ask_the' }]
  }
];

const identity = (key: string) => key;

describe('LMS breadcrumbs', () => {
  it.each([
    { locale: 'en', messages: en },
    { locale: 'vi', messages: vi }
  ])('$locale uses the localized standalone route titles', ({ messages }) => {
    const labels: Record<string, string> = {
      'training_record.title': messages.training_record.title,
      'quick_reference.title': messages.quick_reference.title
    };
    const translate = (key: string) => labels[key] ?? key;

    expect(generateLmsBreadcrumbs('/lms/training-record', '', navItems, translate)).toEqual([
      { label: messages.training_record.title, href: '/lms/training-record' }
    ]);
    expect(generateLmsBreadcrumbs('/lms/quick-reference/', '?courseId=abc', navItems, translate)).toEqual([
      { label: messages.quick_reference.title, href: '/lms/quick-reference' }
    ]);
  });

  it.each(['/lms', '/lms/', '/lms/employees', '/lms/analytics', '/lms/quick-reference-extra'])(
    'does not use Overview for %s',
    (pathname) => {
      expect(generateLmsBreadcrumbs(pathname, '', navItems, identity)).toEqual([]);
    }
  );

  it('respects the supplied navigation items', () => {
    const roleItem = { title: 'employees.title', path: '/employees', url: '/lms/employees' };
    expect(generateLmsBreadcrumbs('/lms/employees', '', [...navItems, roleItem], identity)).toEqual([
      { label: roleItem.title, href: roleItem.url }
    ]);
    expect(generateLmsBreadcrumbs('/lms/community/question', '', navItems.slice(0, 3), identity)).toEqual([]);
  });

  it.each(['explore', 'community'])('keeps dynamic %s breadcrumbs', (section) => {
    const href = `/lms/${section}`;
    expect(generateLmsBreadcrumbs(`${href}/detail`, '', navItems, identity, { breadcrumb: 'Dynamic title' })).toEqual([
      { label: `lms_navigation.${section}`, href },
      { label: 'Dynamic title', href: `${href}/detail` }
    ]);
  });

  it('keeps static Community routes ahead of dynamic titles', () => {
    expect(generateLmsBreadcrumbs('/lms/community/ask', '', navItems, identity, { breadcrumb: 'Dynamic title' })).toEqual([
      { label: 'lms_navigation.community', href: '/lms/community' },
      { label: 'community.ask.ask_the', href: '/lms/community/ask' }
    ]);
  });
});
