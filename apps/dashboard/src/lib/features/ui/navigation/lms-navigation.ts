import AwardIcon from '@lucide/svelte/icons/award';
import BoxIcon from '@lucide/svelte/icons/box';
import BriefcaseBusinessIcon from '@lucide/svelte/icons/briefcase-business';
import BookMarkedIcon from '@lucide/svelte/icons/book-marked';
import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
import HouseIcon from '@lucide/svelte/icons/house';
import LibraryBigIcon from '@lucide/svelte/icons/library-big';
import MessagesSquareIcon from '@lucide/svelte/icons/messages-square';
import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
import RouteIcon from '@lucide/svelte/icons/route';
import TargetIcon from '@lucide/svelte/icons/target';
import TrophyIcon from '@lucide/svelte/icons/trophy';
import SettingsIcon from '@lucide/svelte/icons/settings';

import type { AccountOrg } from '$features/app/types';
import type { Component } from 'svelte';
import { isActive } from '$lib/utils/functions/app';

export interface NavItem {
  title: string;
  url: string;
  path: string;
  icon?: Component;
  isActive?: boolean;
  isExpanded?: boolean;
  show?: () => boolean;
  hideFromSidebar?: boolean;
  items?: NavItem[];
  useHashUrl?: boolean;
  nestedRoutes?: NestedRouteConfig[];
  supportsDynamicSegment?: boolean;
  group?: LmsNavGroupKey;
}

/** Sidebar section; items without a group sit in the unlabeled top section. */
export type LmsNavGroupKey = 'learning' | 'practice' | 'achievements';

export interface LmsNavGroup {
  labelKey: string | null;
  items: NavItem[];
}

export interface NestedRouteConfig {
  path: string; // Relative to parent (e.g., 'ask', 'integrations')
  titleKey: string; // Translation key or plain text
  /** Named in breadcrumbs only, never offered in search: the page is limited to managers. */
  breadcrumbOnly?: boolean;
}

export interface NavItemConfig {
  titleKey: string;
  path: string;
  icon?: Component;
  show?: (currentOrg: AccountOrg | null) => boolean;
  hideFromSidebar?: boolean;
  matchPattern?: string;
  items?: NavItemConfig[];
  useHashUrl?: boolean;
  nestedRoutes?: NestedRouteConfig[];
  supportsDynamicSegment?: boolean;
  group?: LmsNavGroupKey;
  /** Named in breadcrumbs only, never offered in search: the page is limited to managers. */
  breadcrumbOnly?: boolean;
}

export const baseNavConfig: NavItemConfig[] = [
  {
    titleKey: 'lms_navigation.home',
    path: '',
    icon: HouseIcon,
    matchPattern: '^/lms/?$'
  },
  {
    titleKey: 'lms_navigation.office',
    path: '/office',
    icon: BoxIcon,
    matchPattern: '^/lms/office(/.*)?$',
    show: (currentOrg) => currentOrg?.settings?.office?.enabled === true
  },
  {
    titleKey: 'lms_navigation.my_learning',
    path: '/mylearning',
    icon: BookMarkedIcon,
    group: 'learning',
    matchPattern: '^/lms/mylearning(/.*)?$'
  },
  {
    titleKey: 'lms_navigation.onboarding_paths',
    path: '/onboarding-paths',
    icon: RouteIcon,
    group: 'learning',
    supportsDynamicSegment: true,
    matchPattern: '^/lms/onboarding-paths(/.*)?$'
  },
  {
    titleKey: 'lms_navigation.explore',
    path: '/explore',
    supportsDynamicSegment: true,
    icon: LibraryBigIcon,
    group: 'learning',
    matchPattern: '^/lms/explore(/.*)?$'
  },
  {
    titleKey: 'lms_navigation.exercise',
    path: '/exercises',
    icon: ClipboardListIcon,
    group: 'learning',
    matchPattern: '^/lms/exercises(/.*)?$',
    show: (currentOrg) => currentOrg?.customization?.dashboard?.exercise === true
  },
  {
    titleKey: 'lms_navigation.community',
    path: '/community',
    icon: MessagesSquareIcon,
    group: 'learning',
    matchPattern: '^/lms/community(/.*)?$',
    show: (currentOrg) => currentOrg?.customization?.dashboard?.community === true,
    supportsDynamicSegment: true,
    nestedRoutes: [
      {
        path: 'ask',
        titleKey: 'community.ask.ask_the'
      }
    ]
  },
  {
    titleKey: 'lms_navigation.practice',
    path: '/practice',
    icon: PhoneCallIcon,
    group: 'practice',
    supportsDynamicSegment: true,
    matchPattern: '^/lms/practice(/.*)?$'
  },
  {
    titleKey: 'lms_navigation.skills',
    path: '/skills',
    icon: TargetIcon,
    group: 'practice',
    matchPattern: '^/lms/skills(/(roles|library)(/.*)?)?/?$',
    nestedRoutes: [{ path: 'team', titleKey: 'skills.team.title', breadcrumbOnly: true }]
  },
  {
    titleKey: 'lms_navigation.jobs',
    path: '/jobs',
    icon: BriefcaseBusinessIcon,
    group: 'practice',
    supportsDynamicSegment: true,
    matchPattern: '^/lms/jobs(/.*)?$'
  },
  {
    titleKey: 'lms_navigation.certificates',
    path: '/certificates',
    icon: AwardIcon,
    group: 'achievements',
    matchPattern: '^/lms/certificates(/.*)?$'
  },
  {
    titleKey: 'lms_navigation.leaderboard',
    path: '/leaderboard',
    icon: TrophyIcon,
    group: 'achievements',
    matchPattern: '^/lms/leaderboard(/.*)?$'
  },
  {
    titleKey: 'employees.title',
    path: '/employees',
    hideFromSidebar: true,
    breadcrumbOnly: true
  },
  {
    titleKey: 'learning_analytics.title',
    path: '/analytics',
    hideFromSidebar: true,
    breadcrumbOnly: true
  },
  {
    titleKey: 'certificate_register.title',
    path: '/certificate-register',
    hideFromSidebar: true,
    breadcrumbOnly: true
  },
  {
    titleKey: 'lms_navigation.settings',
    path: '/settings',
    icon: SettingsIcon,
    hideFromSidebar: true,
    matchPattern: '^/lms/settings(/.*)?$',
    nestedRoutes: [
      {
        path: 'notifications',
        titleKey: 'settings.tabs.notifications_tab'
      }
    ]
  }
];

/**
 * Get LMS navigation items based on organization context
 */
export function getLmsNavigationItems(
  currentOrg: AccountOrg | null,
  t: (key: string) => string,
  pagePathname: string
): NavItem[] {
  const items: NavItem[] = [];

  for (const config of baseNavConfig) {
    // Skip items that should be hidden based on customization
    if (config.show && !config.show(currentOrg)) {
      continue;
    }

    const url = config.path === '' ? '/lms' : `/lms${config.path}`;
    const fullPath = config.path === '' ? '/lms' : `/lms${config.path}`;

    const item: NavItem = {
      title: t(config.titleKey),
      url: config.useHashUrl ? '#' : url,
      path: config.path,
      icon: config.icon,
      isActive: isActive(pagePathname, fullPath, config.matchPattern),
      isExpanded: config.items ? isActive(pagePathname, fullPath, config.matchPattern) : undefined,
      useHashUrl: config.useHashUrl,
      nestedRoutes: config.nestedRoutes,
      supportsDynamicSegment: config.supportsDynamicSegment,
      hideFromSidebar: config.hideFromSidebar,
      show: config.show ? () => config.show!(currentOrg) : undefined,
      group: config.group
    };

    // Handle nested items (like settings sub-items)
    if (config.items) {
      item.items = config.items.map((subConfig) => ({
        title: t(`settings.tabs.${subConfig.titleKey.toLowerCase()}_tab`) || subConfig.titleKey,
        url: `/lms${subConfig.path}`,
        path: subConfig.path
      }));
    }

    items.push(item);
  }

  return items;
}

const GROUP_ORDER: Array<{ key: LmsNavGroupKey | null; labelKey: string | null }> = [
  { key: null, labelKey: null },
  { key: 'learning', labelKey: 'lms_navigation.group_learning' },
  { key: 'practice', labelKey: 'lms_navigation.group_practice' },
  { key: 'achievements', labelKey: 'lms_navigation.group_achievements' }
];

/**
 * Get LMS sidebar items split into sections; empty sections are dropped
 */
export function getLmsNavigationGroups(
  currentOrg: AccountOrg | null,
  t: (key: string) => string,
  pagePathname: string
): LmsNavGroup[] {
  const items = getLmsNavigationItems(currentOrg, t, pagePathname).filter((item) => !item.hideFromSidebar);

  return GROUP_ORDER.map(({ key, labelKey }) => ({
    labelKey,
    items: items.filter((item) => (item.group ?? null) === key)
  })).filter((group) => group.items.length > 0);
}
