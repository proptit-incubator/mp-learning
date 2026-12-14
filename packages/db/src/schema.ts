import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  json,
  jsonb,
  pgEnum,
  pgTable,
  pgView,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn
} from 'drizzle-orm/pg-core';

import type { AnswerData } from '@cio/question-types';
import type { CourseProgressionMode } from '@cio/utils/functions/course-progression';
import type { EmployeeRole } from '@cio/utils/validation/organization';
import type { TPracticeFeedback, TPracticeTurn } from '@cio/utils/validation/practice';
import type { TLessonVideoQuestionOption } from '@cio/utils/validation/lesson';
import type { NotificationData, NotificationType } from '@cio/utils/validation/notifications';
import type {
  TSkillExerciseAnswers,
  TSkillExerciseFeedback,
  TSkillExerciseQuestion
} from '@cio/utils/validation/skills';
import type { OfficeLayout } from '@cio/utils/functions/office-workspace';
import { LESSON_VERSION_KIND_VALUES } from '@cio/utils/constants/lesson-version';
import type { LessonSlide } from '@cio/utils/functions/slide-embed';
import {
  LIVE_SESSION_REMINDER_STATUS_VALUES,
  type TLiveSessionReminderSkipReason
} from '@cio/utils/constants/live-session-reminder';
import { sql } from 'drizzle-orm';

/** Every value the LOCALE enum holds in the database. MP Learning only offers `vi` and `en`, but older rows may hold others. */
export const locale = pgEnum('LOCALE', ['en', 'hi', 'fr', 'pt', 'de', 'vi', 'ru', 'es', 'pl', 'da', 'tr', 'it']);
export const lessonVersionKind = pgEnum('LESSON_VERSION_KIND', [...LESSON_VERSION_KIND_VALUES]);
export const plan = pgEnum('PLAN', ['EARLY_ADOPTER', 'ENTERPRISE', 'BASIC']);
export const earlyAdopterClaimStatus = pgEnum('EARLY_ADOPTER_CLAIM_STATUS', ['pending', 'claimed', 'canceled']);
export const courseImportSourceType = pgEnum('COURSE_IMPORT_SOURCE_TYPE', ['prompt', 'pdf', 'course']);
export const courseImportDraftStatus = pgEnum('COURSE_IMPORT_DRAFT_STATUS', ['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export const organizationApiKeyType = pgEnum('ORGANIZATION_API_KEY_TYPE', ['mcp', 'api', 'zapier']);
export const automationUsageCategory = pgEnum('AUTOMATION_USAGE_CATEGORY', ['read', 'write', 'publish']);
export const aiAgentRunStatus = pgEnum('AI_AGENT_RUN_STATUS', [
  'queued',
  'running',
  'waiting_for_input',
  'paused',
  'completed',
  'failed',
  'canceled'
]);
export const widgetStatus = pgEnum('WIDGET_STATUS', ['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export const widgetLayoutType = pgEnum('WIDGET_LAYOUT_TYPE', [
  'card_grid',
  'tag_filter',
  'carousel',
  'primary_course',
  'compact_list',
  'editorial_spotlight',
  'category_shelf'
]);
export const widgetSelectionMode = pgEnum('WIDGET_SELECTION_MODE', ['manual', 'published']);
export const courseInviteEventType = pgEnum('COURSE_INVITE_EVENT_TYPE', [
  'CREATED',
  'REVOKED',
  'PREVIEWED',
  'ACCEPTED',
  'EMAIL_SENT',
  'EMAIL_FAILED',
  'ABUSE_BLOCKED'
]);
export const organizationInviteEventType = pgEnum('ORGANIZATION_INVITE_EVENT_TYPE', [
  'CREATED',
  'REVOKED',
  'PREVIEWED',
  'ACCEPTED',
  'EMAIL_SENT',
  'EMAIL_FAILED',
  'ABUSE_BLOCKED'
]);
export const organizationInviteType = pgEnum('ORGANIZATION_INVITE_TYPE', ['EMAIL', 'LINK']);

/**
 * Lifecycle state of an organization membership. Orthogonal to `verified`,
 * which records whether the invite was accepted rather than whether the member
 * is allowed in.
 *
 * - `ACTIVE` — normal member.
 * - `DEACTIVATED` — access suspended, reversible, still occupies a plan seat.
 * - `ARCHIVED` — access suspended, reversible, and releases the plan seat
 *   (see `countActiveStudents`). The intended answer to "remove them".
 */
export const organizationMemberStatus = pgEnum('ORGANIZATION_MEMBER_STATUS', ['ACTIVE', 'DEACTIVATED', 'ARCHIVED']);

export const organizationMemberEventType = pgEnum('ORGANIZATION_MEMBER_EVENT_TYPE', [
  'DEACTIVATED',
  'REACTIVATED',
  'ARCHIVED',
  'UNARCHIVED',
  'REMOVED'
]);

export const department = pgTable(
  'department',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    name: text().notNull(),
    nameKey: text('name_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex('department_org_key_unique').on(table.organizationId, table.nameKey),
    check('department_name_check', sql`btrim(${table.name}) <> ''`)
  ]
);

export const employee = pgTable(
  'employee',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    memberId: bigint('member_id', { mode: 'number' })
      .notNull()
      .unique()
      .references(() => organizationmember.id),
    employeeCode: varchar('employee_code', { length: 50 }).notNull(),
    fullname: text().notNull(),
    email: text().notNull(),
    departmentId: uuid('department_id').references((): AnyPgColumn => department.id),
    jobTitle: text('job_title').notNull().default(''),
    jobRoleId: uuid('job_role_id').references((): AnyPgColumn => jobRole.id, { onDelete: 'set null' }),
    managerId: uuid('manager_id').references((): AnyPgColumn => employee.id),
    roles: text()
      .array()
      .$type<EmployeeRole[]>()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: varchar({ length: 20 }).notNull().default('DRAFT'),
    startDate: date('start_date'),
    leftAt: timestamp('left_at', { withTimezone: true, mode: 'string' }),
    activatedAt: timestamp('activated_at', { withTimezone: true, mode: 'string' }),
    invitationSentAt: timestamp('invitation_sent_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex('employee_org_code_unique').on(table.organizationId, table.employeeCode),
    uniqueIndex('employee_org_email_unique').on(table.organizationId, table.email),
    index('employee_manager_idx').on(table.organizationId, table.managerId),
    index('employee_department_idx').on(table.organizationId, table.departmentId),
    index('employee_job_role_idx').on(table.organizationId, table.jobRoleId),
    check('employee_roles_check', sql`${table.roles} <@ ARRAY['ADMIN','LND','HR']::text[]`),
    check('employee_status_check', sql`${table.status} IN ('DRAFT','INVITED','ACTIVE','SUSPENDED','LEFT')`),
    check('employee_code_normalized', sql`${table.employeeCode} = upper(${table.employeeCode})`),
    check('employee_email_normalized', sql`${table.email} = lower(${table.email})`)
  ]
);

export const employeeActivation = pgTable('employee_activation', {
  id: uuid().defaultRandom().primaryKey(),
  employeeId: uuid('employee_id')
    .notNull()
    .references(() => employee.id),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true, mode: 'string' })
});

export const employeeAudit = pgTable('employee_audit', {
  id: uuid().defaultRandom().primaryKey(),
  employeeId: uuid('employee_id')
    .notNull()
    .references(() => employee.id),
  actorId: uuid('actor_id').references(() => profile.id),
  action: text().notNull(),
  reason: text().notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
});

export const user = pgTable('user', {
  id: uuid()
    .default(sql`gen_random_uuid()`)
    .primaryKey()
    .notNull(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  role: text('role'),
  banned: boolean('banned').default(false),
  banReason: text('ban_reason'),
  banExpires: timestamp('ban_expires'),
  isAnonymous: boolean('is_anonymous')
});

export const ssoProvider = pgTable('sso_provider', {
  id: uuid()
    .default(sql`gen_random_uuid()`)
    .primaryKey()
    .notNull(),
  issuer: text('issuer').notNull(),
  oidcConfig: text('oidc_config'),
  samlConfig: text('saml_config'),
  userId: uuid('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  providerId: text('provider_id').notNull().unique(),
  organizationId: text('organization_id'),
  domain: text('domain').notNull()
});

export const session = pgTable('session', {
  id: uuid()
    .default(sql`gen_random_uuid()`)
    .primaryKey()
    .notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: uuid('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  impersonatedBy: text('impersonated_by')
});

export const account = pgTable('account', {
  id: uuid('id')
    .default(sql`gen_random_uuid()`)
    .primaryKey()
    .notNull(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: uuid('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull()
});

export const verification = pgTable('verification', {
  id: uuid('id')
    .default(sql`gen_random_uuid()`)
    .primaryKey()
    .notNull(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull()
});

export const analyticsLoginEvents = pgTable(
  'analytics_login_events',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    userId: uuid('user_id').notNull(),
    loggedInAt: timestamp('logged_in_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    loggedInDate: date('logged_in_date')
      .default(sql`CURRENT_DATE`)
      .notNull()
  },
  (table) => [
    index('idx_analytics_login_events_logged_in_at').using(
      'btree',
      table.loggedInAt.asc().nullsLast().op('timestamptz_ops')
    ),
    index('idx_analytics_login_events_user_id').using('btree', table.userId.asc().nullsLast().op('uuid_ops')),
    index('idx_analytics_login_events_logged_in_date').using(
      'btree',
      table.loggedInDate.asc().nullsLast().op('date_ops')
    ),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: 'analytics_login_events_user_id_fkey'
    }),
    unique('analytics_login_events_user_id_date_unique').on(table.userId, table.loggedInDate)
  ]
);

export const analyticsPageEvent = pgTable(
  'analytics_page_event',
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    orgId: uuid('org_id'),
    sessionId: text('session_id').notNull(),
    userId: uuid('user_id'),
    eventType: text('event_type').notNull(),
    courseId: uuid('course_id'),
    path: text('path'),
    referrerHost: text('referrer_host'),
    utmSource: text('utm_source'),
    utmMedium: text('utm_medium'),
    utmCampaign: text('utm_campaign'),
    country: varchar('country', { length: 2 }),
    deviceType: varchar('device_type', { length: 16 }),
    locale: varchar('locale', { length: 8 }),
    props: jsonb().default({}).notNull()
  },
  (table) => [
    index('idx_ape_org_occurred').on(table.orgId, table.occurredAt),
    index('idx_ape_course_occurred').on(table.courseId, table.occurredAt),
    index('idx_ape_session').on(table.sessionId),
    index('idx_ape_event_type').on(table.eventType),
    index('idx_ape_user').on(table.userId)
  ]
);

export const analyticsOrgDaily = pgTable(
  'analytics_org_daily',
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    orgId: uuid('org_id').notNull(),
    date: date('date').notNull(),
    landingViews: integer('landing_views').default(0).notNull(),
    uniqueVisitors: integer('unique_visitors').default(0).notNull(),
    coursePageViews: integer('course_page_views').default(0).notNull(),
    enrollments: integer('enrollments').default(0).notNull(),
    completions: integer('completions').default(0).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('analytics_org_daily_org_date_unique').on(table.orgId, table.date),
    index('idx_aod_org_date').on(table.orgId, table.date)
  ]
);

export const analyticsCourseDaily = pgTable(
  'analytics_course_daily',
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    courseId: uuid('course_id').notNull(),
    orgId: uuid('org_id').notNull(),
    date: date('date').notNull(),
    views: integer('views').default(0).notNull(),
    uniqueVisitors: integer('unique_visitors').default(0).notNull(),
    enrollments: integer('enrollments').default(0).notNull(),
    completions: integer('completions').default(0).notNull(),
    avgTimeToEnrollSeconds: integer('avg_time_to_enroll_seconds'),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('analytics_course_daily_course_date_unique').on(table.courseId, table.date),
    index('idx_acd_org_date').on(table.orgId, table.date),
    index('idx_acd_course_date').on(table.courseId, table.date)
  ]
);

export const analyticsCountryDaily = pgTable(
  'analytics_country_daily',
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    orgId: uuid('org_id').notNull(),
    date: date('date').notNull(),
    country: varchar('country', { length: 2 }).notNull(),
    views: integer('views').default(0).notNull(),
    enrollments: integer('enrollments').default(0).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('analytics_country_daily_org_date_country_unique').on(table.orgId, table.date, table.country),
    index('idx_acntd_org_date').on(table.orgId, table.date)
  ]
);

export const courseSection = pgTable(
  'course_section',
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    title: varchar(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    order: bigint({ mode: 'number' }).notNull(),
    courseId: uuid('course_id').references(() => course.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade'
    }),
    sourceId: uuid('source_id').references((): AnyPgColumn => courseSection.id, { onDelete: 'set null' }),
    sourceSyncedAt: timestamp('source_synced_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    index('course_section_source_id_idx')
      .on(table.sourceId)
      .where(sql`${table.sourceId} is not null`)
  ]
);

export const group = pgTable(
  'group',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    name: varchar().notNull(),
    description: text(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    organizationId: uuid('organization_id')
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'group_organization_id_fkey'
    }),
    index('idx_group_organization_id').on(table.organizationId)
  ]
);

export const groupAttendance = pgTable(
  'group_attendance',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'group_attendance_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    courseId: uuid('course_id'),
    studentId: uuid('student_id'),
    isPresent: boolean('is_present').default(false),
    lessonId: uuid('lesson_id').notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'group_attendance_course_id_fkey'
    }),
    foreignKey({
      columns: [table.studentId],
      foreignColumns: [groupmember.id],
      name: 'group_attendance_student_id_fkey'
    })
  ]
);

export const currency = pgTable('currency', {
  // You can use { mode: "bigint" } if numbers are exceeding js number limitations
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
    name: 'currency_id_seq',
    startWith: 1,
    increment: 1,
    minValue: 1,
    cache: 1
  }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
  name: varchar()
});

export const appsPollOption = pgTable(
  'apps_poll_option',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'apps_poll_option_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }),
    pollId: uuid('poll_id'),
    label: varchar()
  },
  (table) => [
    foreignKey({
      columns: [table.pollId],
      foreignColumns: [appsPoll.id],
      name: 'apps_poll_option_poll_id_fkey'
    })
  ]
);

export const profile = pgTable(
  'profile',
  {
    id: uuid().primaryKey().notNull(),
    fullname: text().notNull(),
    username: text().notNull(),
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    email: varchar(),
    canAddCourse: boolean('can_add_course').default(true),
    role: varchar(),
    goal: varchar(),
    useCases: jsonb('use_cases').default([]).notNull().$type<string[]>(),
    useCaseOther: text('use_case_other'),
    learningMethod: varchar('learning_method'),
    learningMethodOther: text('learning_method_other'),
    companySize: varchar('company_size'),
    jobRole: varchar('job_role'),
    jobRoleOther: text('job_role_other'),
    source: varchar(),
    sourceOther: text('source_other'),
    aiProvider: varchar('ai_provider'),
    aiProviderOther: text('ai_provider_other'),
    metadata: json(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    telegramChatId: bigint('telegram_chat_id', { mode: 'number' }),
    isEmailVerified: boolean('is_email_verified').default(false),
    verifiedAt: timestamp('verified_at', { withTimezone: true, mode: 'string' }),
    welcomeEmailPending: boolean('welcome_email_pending').default(false).notNull(),
    welcomeEmailSentAt: timestamp('welcome_email_sent_at', { withTimezone: true, mode: 'string' }),
    locale: locale().default('en'),
    isRestricted: boolean('is_restricted').default(false).notNull(),
    settings: jsonb().default({}).$type<Record<string, unknown>>()
  },
  (table) => [
    foreignKey({
      columns: [table.id],
      foreignColumns: [user.id],
      name: 'profile_id_fkey'
    }),
    unique('profile_username_key').on(table.username),
    unique('profile_email_key').on(table.email),
    index('idx_profile_id').on(table.id),
    index('idx_profile_email').on(table.email)
  ]
);

export const option = pgTable(
  'option',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'option_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    label: varchar().notNull(),
    isCorrect: boolean('is_correct').default(false).notNull(),
    settings: jsonb().default({}),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    questionId: bigint('question_id', { mode: 'number' }).notNull(),
    value: uuid().default(sql`gen_random_uuid()`),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow()
  },
  (table) => [
    foreignKey({
      columns: [table.questionId],
      foreignColumns: [question.id],
      name: 'option_question_id_fkey'
    }).onDelete('cascade')
  ]
);

export const quizPlay = pgTable(
  'quiz_play',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'play_quiz_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    quizId: uuid('quiz_id'),
    players: json().default([]),
    started: boolean().default(false),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    currentQuestionId: bigint({ mode: 'number' }).default(sql`'0'`),
    showCurrentQuestionAnswer: boolean().default(false),
    isLastQuestion: boolean(),
    step: text().default('CONNECT_TO_PLAY'),
    studentStep: text().default('PIN_SETUP'),
    pin: text()
  },
  (table) => [
    foreignKey({
      columns: [table.quizId],
      foreignColumns: [quiz.id],
      name: 'quiz_play_quiz_id_fkey'
    }),
    unique('quiz_play_pin_key').on(table.pin)
  ]
);

export const organizationContacts = pgTable(
  'organization_contacts',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'organization_contacts_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    email: text(),
    phone: text(),
    name: text(),
    message: text(),
    organizationId: uuid('organization_id')
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'organization_contacts_organization_id_fkey'
    })
  ]
);

export const lessonComment = pgTable(
  'lesson_comment',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'lesson_comment_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    lessonId: uuid('lesson_id'),
    groupmemberId: uuid('groupmember_id'),
    comment: text()
  },
  (table) => [
    foreignKey({
      columns: [table.groupmemberId],
      foreignColumns: [groupmember.id],
      name: 'lesson_comment_groupmember_id_fkey'
    }),
    foreignKey({
      columns: [table.lessonId],
      foreignColumns: [lesson.id],
      name: 'lesson_comment_lesson_id_fkey'
    }).onDelete('cascade')
  ]
);

export const quiz = pgTable(
  'quiz',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    title: text(),
    questions: json(),
    timelimit: varchar().default('10s'),
    theme: varchar().default('standard'),
    organizationId: uuid('organization_id').notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'quiz_organization_id_fkey'
    })
  ]
);

export const submission = pgTable(
  'submission',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    reviewerId: bigint('reviewer_id', { mode: 'number' }),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    statusId: bigint('status_id', { mode: 'number' }).default(sql`'1'`),
    gradingState: varchar('grading_state').default('queued').notNull(),
    overallStatus: varchar('overall_status').default('manual_required').notNull(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    total: bigint({ mode: 'number' }).default(sql`'0'`),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    exerciseId: uuid('exercise_id').notNull(),
    submittedBy: uuid('submitted_by'),
    gradedBy: uuid('graded_by'),
    courseId: uuid('course_id'),
    feedback: text()
  },
  (table) => [
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'submission_course_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.exerciseId],
      foreignColumns: [exercise.id],
      name: 'submission_exercise_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.statusId],
      foreignColumns: [submissionstatus.id],
      name: 'submission_status_id_fkey'
    }),
    foreignKey({
      columns: [table.submittedBy],
      foreignColumns: [groupmember.id],
      name: 'submission_submitted_by_fkey'
    }),
    index('idx_submission_submitted_by_exercise_id').on(table.submittedBy, table.exerciseId)
  ]
);

export const submissionstatus = pgTable(
  'submissionstatus',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'submission_status_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    label: varchar().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow()
  },
  () => []
);

export const course = pgTable(
  'course',
  {
    title: varchar().notNull(),
    description: varchar().notNull(),
    overview: varchar().default('Welcome to this amazing course 🚀 '),
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    groupId: uuid('group_id'),
    isTemplate: boolean('is_template').default(false).notNull(),
    templateId: uuid('template_id').references((): AnyPgColumn => course.id, { onDelete: 'set null' }),
    publicForAll: boolean('public_for_all').default(false).notNull(),
    seedKey: varchar('seed_key'),
    logo: text().default('').notNull(),
    slug: varchar(),
    metadata: jsonb().default({ goals: '', description: '', requirements: '' }).notNull().$type<{
      requirements?: string;
      description?: string;
      goals?: string;
      videoUrl?: string;
      showDiscount?: boolean;
      discount?: number;
      paymentEnabled?: boolean;
      paymentLink?: string;
      reward?: {
        show: boolean;
        description?: string;
      };
      instructor?: {
        name: string;
        role: string;
        coursesNo?: number;
        description: string;
        imgUrl: string;
      };
      certificate?: {
        templateUrl: string;
      };
      reviews?: {
        id: number;
        hide: boolean;
        name: string;
        avatar_url: string;
        rating: number;
        created_at: number;
        description: string;
      }[];
      skills?: string[];
      tools?: string[];
      lessonTabsOrder?: {
        id: 1 | 2 | 3 | 4;
        name: string;
      }[];
      grading?: boolean;
      lessonDownload?: boolean;
      allowSelfEnrollment?: boolean;
      showInLibrary?: boolean;
      /** @deprecated Read-only legacy key; use `allowSelfEnrollment`. Kept because there is no backfill. */
      allowNewStudent?: boolean;
      /** When true, public lesson pages expose a Copy Page / Markdown export surface. Off by default. */
      allowMarkdownExport?: boolean;
      /** Teacher-authored HTML sent in the welcome email after a student enrolls. */
      welcomeEmailMessage?: string | null;
      /** IANA timezone for this course's live sessions (display + scheduling). */
      sessionTimezone?: string | null;
      /** Minutes before each live session that students get an email reminder. Missing = platform default. */
      liveSessionReminderOffsetsMinutes?: number[];
      sectionDisplay?: Record<string, boolean>;
      isContentGroupingEnabled?: boolean;
      /** `free` = all unlocked content is accessible; `sequential` = prior items must be complete. */
      progressionMode?: CourseProgressionMode;
      /** Course-wide switch for lesson comments. Missing legacy values are treated as enabled. */
      commentsEnabled?: boolean;
      /** Watch threshold (%) applied to every video-watch lesson in the course. */
      videoWatchThreshold?: number;
      /** Per-course AI tutor override; missing fields inherit from org defaults. */
      aiTutor?: {
        inheritFromOrg?: boolean;
        enabled?: boolean;
        persona?: 'friendly' | 'formal' | 'encouraging' | 'socratic' | 'custom';
        customPersona?: string;
        responseLength?: 'short' | 'medium' | 'long';
        welcomeMessage?: string;
        disclaimerFooter?: string;
        thingsToSay?: string;
        thingsNotToSay?: string;
        forbiddenTopics?: string[];
        groundingScope?: 'lesson' | 'course' | 'workspace';
        requireCitations?: boolean;
        assessmentMode?: 'direct_answer' | 'hint_only' | 'block_during_exercise';
        revealSolutionsAfterAttempts?: number;
        codePolicy?: 'allowed' | 'hints_only' | 'forbidden';
        blockOffTopic?: boolean;
        profanityFilter?: boolean;
        escalation?: { enabled?: boolean; email?: string };
      };
    }>(),
    bannerImage: text('banner_image'),
    isPublished: boolean('is_published').default(false),
    /** Manual display position on public surfaces; NULL = not curated (sorts by createdAt DESC). */
    displayOrder: integer('display_order'),
    certificate: jsonb().default({}).$type<{
      isDownloadable?: boolean;
      /** @deprecated Use `design.templateId`. Legacy 6-theme id; mapped on read via LEGACY_THEME_MAP. */
      theme?: string;
      /** Atelier-era certificate design. Source of truth for new courses. */
      design?: {
        templateId: 'mp' | 'classique' | 'brutalist' | 'noir' | 'poster' | 'minimal';
        accentColor: string;
        subtitle?: string;
        descriptionOverride?: string;
        signatories?: [
          { name: string; role: string; enabled?: boolean; signatureUrl?: string },
          { name: string; role: string; enabled?: boolean; signatureUrl?: string }
        ];
        idFormat?: string;
      };
      emailMessage?: string | null;
    }>(),
    status: text().default('ACTIVE').notNull(),
    /** Months a completion stays valid; null means the course never has to be retaken. */
    recertificationMonths: integer('recertification_months')
  },
  (table) => [
    foreignKey({
      columns: [table.groupId],
      foreignColumns: [group.id],
      name: 'course_group_id_fkey'
    }),
    unique('course_slug_key').on(table.slug),
    index('idx_course_group_id').on(table.groupId),
    index('course_template_id_idx')
      .on(table.templateId)
      .where(sql`${table.templateId} is not null`),
    uniqueIndex('course_seed_key_unique')
      .on(table.seedKey)
      .where(sql`${table.seedKey} is not null`)
  ]
);

export const templateHighlight = pgTable(
  'template_highlight',
  {
    id: uuid().defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    position: integer().notNull(),
    title: varchar({ length: 80 }).notNull(),
    description: varchar({ length: 200 })
  },
  (table) => [index('template_highlight_course_id_idx').on(table.courseId)]
);

export const courseTemplateSettingSync = pgTable(
  'course_template_setting_sync',
  {
    courseId: uuid('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    settingKey: varchar('setting_key').notNull(),
    syncedAt: timestamp('synced_at', { withTimezone: true, mode: 'string' }).notNull()
  },
  (table) => [primaryKey({ columns: [table.courseId, table.settingKey] })]
);

export const courseCompletionRecord = pgTable(
  'course_completion_record',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    courseId: uuid('course_id').notNull(),
    groupMemberId: uuid('group_member_id').notNull(),
    profileId: uuid('profile_id').notNull(),
    cycleNumber: integer('cycle_number').default(1).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'string' }).notNull(),
    validUntil: timestamp('valid_until', { withTimezone: true, mode: 'string' }),
    score: integer(),
    reopenedAt: timestamp('reopened_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'course_completion_record_course_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.groupMemberId],
      foreignColumns: [groupmember.id],
      name: 'course_completion_record_group_member_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.profileId],
      foreignColumns: [profile.id],
      name: 'course_completion_record_profile_id_fkey'
    }).onDelete('cascade'),
    unique('course_completion_record_course_profile_cycle_key').on(table.courseId, table.profileId, table.cycleNumber),
    index('idx_course_completion_record_course_id').on(table.courseId),
    index('idx_course_completion_record_profile_id').on(table.profileId),
    index('idx_course_completion_record_valid_until').on(table.validUntil)
  ]
);

export const courseCycleArchive = pgTable(
  'course_cycle_archive',
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id').notNull(),
    cycleNumber: integer('cycle_number').notNull(),
    submissions: jsonb().$type<unknown[]>().default([]).notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [index('idx_course_cycle_archive_course_profile').on(table.courseId, table.profileId)]
);

export const courseCertificateIssue = pgTable(
  'course_certificate_issue',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    courseId: uuid('course_id').notNull(),
    profileId: uuid('profile_id').notNull(),
    courseCompletionRecordId: uuid('course_completion_record_id').notNull(),
    cycleNumber: integer('cycle_number').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }),
    status: varchar().default('valid').notNull(),
    code: varchar({ length: 20 }).notNull(),
    fileUrl: text('file_url'),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
    revokedBy: uuid('revoked_by').references(() => profile.id),
    revokedReason: text('revoked_reason')
  },
  (table) => [
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'course_certificate_issue_course_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.profileId],
      foreignColumns: [profile.id],
      name: 'course_certificate_issue_profile_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseCompletionRecordId],
      foreignColumns: [courseCompletionRecord.id],
      name: 'course_certificate_issue_record_id_fkey'
    }).onDelete('cascade'),
    check('course_certificate_issue_status_check', sql`${table.status} IN ('valid', 'revoked')`),
    index('course_certificate_issue_course_idx').on(table.courseId),
    index('course_certificate_issue_expires_idx')
      .on(table.expiresAt)
      .where(sql`${table.status} = 'valid'`),
    unique('course_certificate_issue_record_id_key').on(table.courseCompletionRecordId),
    unique('course_certificate_issue_code_key').on(table.code),
    index('idx_course_certificate_issue_course_id').on(table.courseId),
    index('idx_course_certificate_issue_profile_id').on(table.profileId),
    index('idx_course_certificate_issue_status').on(table.status)
  ]
);

export const appsPoll = pgTable(
  'apps_poll',
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    question: text(),
    authorId: uuid(),
    isPublic: boolean(),
    status: varchar().default('draft'),
    expiration: timestamp({ withTimezone: true, mode: 'string' }),
    courseId: uuid()
  },
  (table) => [
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [groupmember.id],
      name: 'apps_poll_authorId_fkey'
    }),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'apps_poll_courseId_fkey'
    })
  ]
);

export const videoTranscripts = pgTable('video_transcripts', {
  // You can use { mode: "bigint" } if numbers are exceeding js number limitations
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
    name: 'video_transcripts_id_seq',
    startWith: 1,
    increment: 1,
    minValue: 1,
    cache: 1
  }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  museSvid: text('muse_svid'),
  transcript: text(),
  downloaded: boolean().default(false),
  link: text()
});

export const organizationEmaillist = pgTable(
  'organization_emaillist',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'organization_emaillist_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    email: text(),
    organizationId: uuid('organization_id')
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'organization_emaillist_organization_id_fkey'
    })
  ]
);

export const lesson = pgTable(
  'lesson',
  {
    note: varchar(),
    videoUrl: varchar('video_url'),
    slideUrl: varchar('slide_url'),
    slides: jsonb().default([]).$type<LessonSlide[]>(),
    courseId: uuid('course_id').notNull(),
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    title: varchar().notNull(),
    public: boolean().default(false),
    lessonAt: timestamp('lesson_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    teacherId: uuid('teacher_id'),
    isComplete: boolean('is_complete').default(false),
    callUrl: text('call_url'),
    sessionDurationMinutes: integer('session_duration_minutes'),
    recordingUrl: text('recording_url'),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    order: bigint({ mode: 'number' }).notNull(),
    isUnlocked: boolean('is_unlocked').default(true),
    completionPolicy: varchar('completion_policy').default('manual').notNull(),
    videoWatchThreshold: integer('video_watch_threshold').default(95),
    commentsEnabled: boolean('comments_enabled').default(true).notNull(),
    videos: jsonb().default([]).$type<
      {
        type: 'youtube' | 'vimeo' | 'generic' | 'upload' | 'google_drive';
        link: string;
        key?: string;
        assetId?: string;
        watchEnforced?: boolean;
        /** Display name; stored on add/upload. Fallback: derive from key or type. */
        fileName?: string;
        metadata?: {
          svid?: string;
          title?: string;
          description?: string;
          thumbnailUrl?: string;
          duration?: number;
          aspectRatio?: string;
          createdAt?: string;
          videoId?: string;
          hash?: string;
        };
      }[]
    >(),
    documents: jsonb().default([]).$type<
      {
        type: string;
        name: string;
        link: string;
        size?: number;
        key: string;
        assetId?: string;
      }[]
    >(),
    sectionId: uuid('section_id').references(() => courseSection.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade'
    }),
    slug: varchar().notNull(),
    sourceId: uuid('source_id').references((): AnyPgColumn => lesson.id, { onDelete: 'set null' }),
    sourceSyncedAt: timestamp('source_synced_at', { withTimezone: true, mode: 'string' }),
    practiceScenarioId: uuid('practice_scenario_id').references((): AnyPgColumn => practiceScenario.id, {
      onDelete: 'set null'
    }),
    practicePassScore: integer('practice_pass_score')
  },
  (table) => [
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'lesson_course_id_fkey'
    }),
    foreignKey({
      columns: [table.teacherId],
      foreignColumns: [profile.id],
      name: 'lesson_teacher_id_fkey'
    }),
    index('idx_lesson_course_slug').on(table.courseId, table.slug),
    index('lesson_source_id_idx')
      .on(table.sourceId)
      .where(sql`${table.sourceId} is not null`),
    index('lesson_practice_scenario_idx')
      .on(table.practiceScenarioId)
      .where(sql`${table.practiceScenarioId} IS NOT NULL`),
    check(
      'lesson_practice_pass_score_check',
      sql`${table.practicePassScore} IS NULL OR ${table.practicePassScore} BETWEEN 0 AND 100`
    )
  ]
);

export const asset = pgTable(
  'assets',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    kind: varchar().default('video').notNull(),
    provider: varchar().default('upload').notNull(),
    storageProvider: varchar('storage_provider').default('s3').notNull(),
    storageKey: text('storage_key'),
    hlsManifestKey: text('hls_manifest_key'),
    hlsAudioKey: text('hls_audio_key'),
    sourceUrl: text('source_url'),
    mimeType: text('mime_type'),
    byteSize: bigint('byte_size', { mode: 'number' }),
    checksum: text(),
    title: text(),
    description: text(),
    thumbnailUrl: text('thumbnail_url'),
    thumbnailCandidates: text('thumbnail_candidates')
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    durationSeconds: integer('duration_seconds'),
    aspectRatio: text('aspect_ratio'),
    isExternal: boolean('is_external').default(false).notNull(),
    status: varchar().default('active').notNull(),
    hlsStatus: varchar('hls_status').default('none').notNull(),
    metadata: jsonb().default({}),
    createdByProfileId: uuid('created_by_profile_id'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'assets_organization_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.createdByProfileId],
      foreignColumns: [profile.id],
      name: 'assets_created_by_profile_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    index('idx_assets_organization_id').on(table.organizationId),
    index('idx_assets_organization_status').on(table.organizationId, table.status),
    index('idx_assets_organization_kind_status').on(table.organizationId, table.kind, table.status),
    index('idx_assets_organization_created_at').on(table.organizationId, table.createdAt),
    index('idx_assets_organization_byte_size').on(table.organizationId, table.byteSize),
    unique('assets_org_provider_storage_key_unique').on(table.organizationId, table.provider, table.storageKey)
  ]
);

export const assetUsage = pgTable(
  'asset_usages',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    assetId: uuid('asset_id').notNull(),
    targetType: varchar('target_type').notNull(),
    targetId: text('target_id').notNull(),
    slotType: varchar('slot_type').default('lesson_video').notNull(),
    slotKey: text('slot_key'),
    position: integer(),
    createdByProfileId: uuid('created_by_profile_id'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'asset_usages_organization_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.assetId],
      foreignColumns: [asset.id],
      name: 'asset_usages_asset_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.createdByProfileId],
      foreignColumns: [profile.id],
      name: 'asset_usages_created_by_profile_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    index('idx_asset_usages_org_id').on(table.organizationId),
    index('idx_asset_usages_asset_id').on(table.assetId),
    index('idx_asset_usages_target').on(table.targetType, table.targetId),
    unique('asset_usages_asset_target_slot_unique').on(
      table.assetId,
      table.targetType,
      table.targetId,
      table.slotType,
      table.slotKey
    )
  ]
);

export const appsPollSubmission = pgTable(
  'apps_poll_submission',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'apps_poll_submision_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    pollOptionId: bigint('poll_option_id', { mode: 'number' }),
    selectedById: uuid('selected_by_id'),
    pollId: uuid('poll_id')
  },
  (table) => [
    foreignKey({
      columns: [table.pollId],
      foreignColumns: [appsPoll.id],
      name: 'apps_poll_submission_poll_id_fkey'
    }),
    foreignKey({
      columns: [table.pollOptionId],
      foreignColumns: [appsPollOption.id],
      name: 'apps_poll_submission_poll_option_id_fkey'
    }),
    foreignKey({
      columns: [table.selectedById],
      foreignColumns: [groupmember.id],
      name: 'apps_poll_submission_selected_by_id_fkey'
    })
  ]
);

export const exercise = pgTable(
  'exercise',
  {
    title: varchar().notNull(),
    description: varchar(),
    // @deprecated - we no longer support exercises belonging to a lesson
    lessonId: uuid('lesson_id'),
    courseId: uuid('course_id'),
    sectionId: uuid('section_id'),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    order: bigint({ mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    isUnlocked: boolean('is_unlocked').default(true),
    dueBy: timestamp('due_by', { mode: 'string' }),
    allowMultipleAttempts: boolean('allow_multiple_attempts').default(false).notNull(),
    maxAttempts: integer('max_attempts'),
    answerVisibility: varchar('answer_visibility', { length: 24 })
      .$type<'never' | 'after_completion' | 'after_submit'>()
      .default('after_completion')
      .notNull(),
    sectionDisplayMode: varchar('section_display_mode').default('one_question'),
    completionPolicy: varchar('completion_policy').default('submitted').notNull(),
    passThreshold: integer('pass_threshold'),
    shuffleQuestions: boolean('shuffle_questions').default(false).notNull(),
    shuffleOptions: boolean('shuffle_options').default(false).notNull(),
    slug: varchar().notNull(),
    sourceId: uuid('source_id').references((): AnyPgColumn => exercise.id, { onDelete: 'set null' }),
    sourceSyncedAt: timestamp('source_synced_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    foreignKey({
      columns: [table.lessonId],
      foreignColumns: [lesson.id],
      name: 'exercise_lesson_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'exercise_course_id_fkey'
    }),
    foreignKey({
      columns: [table.sectionId],
      foreignColumns: [courseSection.id],
      name: 'exercise_section_id_fkey'
    }),
    index('idx_exercise_course_slug').on(table.courseId, table.slug),
    index('exercise_source_id_idx')
      .on(table.sourceId)
      .where(sql`${table.sourceId} is not null`)
  ]
);

export const exerciseSection = pgTable(
  'exercise_section',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    exerciseId: uuid('exercise_id').notNull(),
    title: varchar().notNull().default('Untitled Section'),
    description: text(),
    order: bigint({ mode: 'number' }).notNull().default(0),
    colorTheme: varchar('color_theme').notNull().default('blue'),
    afterBehavior: jsonb('after_behavior').notNull().default({ action: 'continue' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow()
  },
  (table) => [
    foreignKey({
      columns: [table.exerciseId],
      foreignColumns: [exercise.id],
      name: 'exercise_section_exercise_id_fkey'
    }).onDelete('cascade'),
    index('idx_exercise_section_exercise_id').on(table.exerciseId)
  ]
);

export const groupmember = pgTable(
  'groupmember',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    groupId: uuid('group_id').notNull(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    roleId: bigint('role_id', { mode: 'number' }).notNull(),
    profileId: uuid('profile_id'),
    email: varchar(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    assignedStudentId: varchar('assigned_student_id'),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'string' }),
    certificateEarnedAt: timestamp('certificate_earned_at', { withTimezone: true, mode: 'string' }),
    certificationEmailSentAt: timestamp('certification_email_sent_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    foreignKey({
      columns: [table.groupId],
      foreignColumns: [group.id],
      name: 'groupmember_group_id_fkey'
    }),
    foreignKey({
      columns: [table.profileId],
      foreignColumns: [profile.id],
      name: 'groupmember_profile_id_fkey'
    }),
    foreignKey({
      columns: [table.roleId],
      foreignColumns: [role.id],
      name: 'groupmember_role_id_fkey'
    }),
    unique('unique_entries').on(table.groupId, table.profileId, table.email),
    unique('unique_group_email').on(table.groupId, table.email),
    unique('unique_group_profile').on(table.groupId, table.profileId)
  ]
);

export const courseEnrollment = pgTable(
  'course_enrollment',
  {
    id: uuid().defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employee.id, { onDelete: 'cascade' }),
    kind: varchar({ length: 20 }).notNull().$type<'ASSIGNED' | 'SELF'>(),
    status: varchar({ length: 20 }).default('ACTIVE').notNull().$type<'ACTIVE' | 'WAIVED' | 'REVOKED'>(),
    assignedBy: uuid('assigned_by').references(() => profile.id, { onDelete: 'set null' }),
    dueDate: timestamp('due_date', { withTimezone: true, mode: 'string' }),
    batchLabel: varchar('batch_label', { length: 120 }),
    message: text().default('').notNull(),
    waivedBy: uuid('waived_by').references(() => profile.id, { onDelete: 'set null' }),
    waiverReason: text('waiver_reason'),
    waiverExpiresAt: timestamp('waiver_expires_at', { withTimezone: true, mode: 'string' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
    revokedBy: uuid('revoked_by').references(() => profile.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex('course_enrollment_active_unique')
      .on(table.courseId, table.employeeId, table.kind)
      .where(sql`${table.status} <> 'REVOKED'`),
    index('course_enrollment_employee_idx').on(table.employeeId, table.courseId),
    index('course_enrollment_course_status_idx').on(table.courseId, table.status),
    index('course_enrollment_batch_label_idx')
      .on(table.batchLabel)
      .where(sql`${table.batchLabel} is not null`),
    check('course_enrollment_kind_check', sql`${table.kind} in ('ASSIGNED', 'SELF')`),
    check('course_enrollment_status_check', sql`${table.status} in ('ACTIVE', 'WAIVED', 'REVOKED')`)
  ]
);
export const courseInvite = pgTable(
  'course_invite',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    courseId: uuid('course_id').notNull(),
    // Reserved for future invite-role expansion (defaults to student invites)
    roleId: bigint('role_id', { mode: 'number' })
      .default(sql`'3'`)
      .notNull(),
    tokenHash: text('token_hash').notNull(),
    createdByProfileId: uuid('created_by_profile_id').notNull(),
    revokedByProfileId: uuid('revoked_by_profile_id'),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
    maxUses: integer('max_uses').default(1).notNull(),
    usedCount: integer('used_count').default(0).notNull(),
    isRevoked: boolean('is_revoked').default(false).notNull(),
    allowedEmails: text('allowed_emails').array(),
    allowedDomains: text('allowed_domains').array(),
    metadata: jsonb().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'course_invite_course_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.createdByProfileId],
      foreignColumns: [profile.id],
      name: 'course_invite_created_by_profile_id_fkey'
    }),
    foreignKey({
      columns: [table.revokedByProfileId],
      foreignColumns: [profile.id],
      name: 'course_invite_revoked_by_profile_id_fkey'
    }),
    foreignKey({
      columns: [table.roleId],
      foreignColumns: [role.id],
      name: 'course_invite_role_id_fkey'
    }),
    unique('course_invite_token_hash_key').on(table.tokenHash),
    index('idx_course_invite_course_id').on(table.courseId),
    index('idx_course_invite_expires_at').on(table.expiresAt),
    index('idx_course_invite_created_by').on(table.createdByProfileId),
    index('idx_course_invite_revoked_by').on(table.revokedByProfileId)
  ]
);

export const courseInviteAudit = pgTable(
  'course_invite_audit',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    inviteId: uuid('invite_id').notNull(),
    courseId: uuid('course_id').notNull(),
    eventType: courseInviteEventType('event_type').notNull(),
    actorProfileId: uuid('actor_profile_id'),
    targetEmail: varchar('target_email'),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    metadata: jsonb().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.inviteId],
      foreignColumns: [courseInvite.id],
      name: 'course_invite_audit_invite_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'course_invite_audit_course_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.actorProfileId],
      foreignColumns: [profile.id],
      name: 'course_invite_audit_actor_profile_id_fkey'
    }),
    index('idx_course_invite_audit_invite_id').on(table.inviteId),
    index('idx_course_invite_audit_course_id').on(table.courseId),
    index('idx_course_invite_audit_event_type').on(table.eventType),
    index('idx_course_invite_audit_created_at').on(table.createdAt)
  ]
);

export const organizationInvite = pgTable(
  'organization_invite',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    // Role assigned when invite is accepted (e.g ADMIN, TUTOR)
    roleId: bigint('role_id', { mode: 'number' }).notNull(),
    type: organizationInviteType('type').default('EMAIL').notNull(),
    email: text(),
    tokenHash: text('token_hash').notNull(),
    createdByProfileId: uuid('created_by_profile_id').notNull(),
    acceptedByProfileId: uuid('accepted_by_profile_id'),
    acceptedAt: timestamp('accepted_at', { withTimezone: true, mode: 'string' }),
    revokedByProfileId: uuid('revoked_by_profile_id'),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
    isRevoked: boolean('is_revoked').default(false).notNull(),
    metadata: jsonb().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'organization_invite_organization_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.roleId],
      foreignColumns: [role.id],
      name: 'organization_invite_role_id_fkey'
    }),
    foreignKey({
      columns: [table.createdByProfileId],
      foreignColumns: [profile.id],
      name: 'organization_invite_created_by_profile_id_fkey'
    }),
    foreignKey({
      columns: [table.acceptedByProfileId],
      foreignColumns: [profile.id],
      name: 'organization_invite_accepted_by_profile_id_fkey'
    }),
    foreignKey({
      columns: [table.revokedByProfileId],
      foreignColumns: [profile.id],
      name: 'organization_invite_revoked_by_profile_id_fkey'
    }),
    unique('organization_invite_token_hash_key').on(table.tokenHash),
    index('idx_organization_invite_organization_id').on(table.organizationId),
    index('idx_organization_invite_email_org').on(table.email, table.organizationId),
    index('idx_organization_invite_expires_at').on(table.expiresAt),
    index('idx_organization_invite_created_by').on(table.createdByProfileId),
    index('idx_organization_invite_accepted_by').on(table.acceptedByProfileId),
    index('idx_organization_invite_revoked_by').on(table.revokedByProfileId)
  ]
);

export const organizationInviteAudit = pgTable(
  'organization_invite_audit',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    inviteId: uuid('invite_id').notNull(),
    organizationId: uuid('organization_id').notNull(),
    eventType: organizationInviteEventType('event_type').notNull(),
    actorProfileId: uuid('actor_profile_id'),
    targetEmail: varchar('target_email'),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    metadata: jsonb().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.inviteId],
      foreignColumns: [organizationInvite.id],
      name: 'organization_invite_audit_invite_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'organization_invite_audit_organization_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.actorProfileId],
      foreignColumns: [profile.id],
      name: 'organization_invite_audit_actor_profile_id_fkey'
    }),
    index('idx_organization_invite_audit_invite_id').on(table.inviteId),
    index('idx_organization_invite_audit_org_id').on(table.organizationId),
    index('idx_organization_invite_audit_event_type').on(table.eventType),
    index('idx_organization_invite_audit_created_at').on(table.createdAt)
  ]
);

/**
 * Lifecycle history for organization memberships — who deactivated, archived or
 * removed whom, when, and off the back of which filter.
 *
 * `memberId` and `profileId` are recorded values, not live references, and
 * carry no foreign key on purpose: the rows that matter most describe members
 * that no longer exist, and a cascade would delete exactly the evidence this
 * table is for. `targetEmail` is the durable identity for those rows.
 */
export const organizationMemberAudit = pgTable(
  'organization_member_audit',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    memberId: bigint('member_id', { mode: 'number' }),
    profileId: uuid('profile_id'),
    targetEmail: varchar('target_email'),
    eventType: organizationMemberEventType('event_type').notNull(),
    actorProfileId: uuid('actor_profile_id'),
    reason: text(),
    /** The filter a bulk action was launched from, so it stays replayable. Empty for per-row actions. */
    filterSnapshot: jsonb('filter_snapshot').default({}).notNull(),
    metadata: jsonb().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'organization_member_audit_organization_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.actorProfileId],
      foreignColumns: [profile.id],
      name: 'organization_member_audit_actor_profile_id_fkey'
    }).onDelete('set null'),
    index('idx_organization_member_audit_org_id').on(table.organizationId),
    index('idx_organization_member_audit_member_id').on(table.memberId),
    index('idx_organization_member_audit_profile_id').on(table.profileId),
    index('idx_organization_member_audit_event_type').on(table.eventType),
    index('idx_organization_member_audit_created_at').on(table.createdAt)
  ]
);

export const lessonVideoProgress = pgTable(
  'lesson_video_progress',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    lessonId: uuid('lesson_id').notNull(),
    profileId: uuid('profile_id').notNull(),
    assetId: text('asset_id').notNull(),
    durationSeconds: integer('duration_seconds'),
    watchedSeconds: integer('watched_seconds').default(0).notNull(),
    furthestSeconds: integer('furthest_seconds').default(0).notNull(),
    lastPositionSeconds: integer('last_position_seconds').default(0).notNull(),
    isComplete: boolean('is_complete').default(false).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.lessonId],
      foreignColumns: [lesson.id],
      name: 'lesson_video_progress_lesson_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.profileId],
      foreignColumns: [profile.id],
      name: 'lesson_video_progress_profile_id_fkey'
    }),
    unique('lesson_video_progress_lesson_profile_asset_unique').on(table.lessonId, table.profileId, table.assetId)
  ]
);

export const lessonCompletion = pgTable(
  'lesson_completion',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'lesson_completion_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    lessonId: uuid('lesson_id'),
    profileId: uuid('profile_id'),
    isComplete: boolean('is_complete').default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow()
  },
  (table) => [
    foreignKey({
      columns: [table.lessonId],
      foreignColumns: [lesson.id],
      name: 'lesson_completion_lesson_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.profileId],
      foreignColumns: [profile.id],
      name: 'lesson_completion_profile_id_fkey'
    }),
    unique('unique_lesson_profile').on(table.lessonId, table.profileId)
  ]
);

export const communityAnswer = pgTable(
  'community_answer',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    questionId: bigint('question_id', { mode: 'number' }),
    body: varchar(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    authorId: bigint('author_id', { mode: 'number' }),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    votes: bigint({ mode: 'number' }),
    authorProfileId: uuid('author_profile_id')
  },
  (table) => [
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [organizationmember.id],
      name: 'community_answer_author_id_fkey'
    }),
    foreignKey({
      columns: [table.authorProfileId],
      foreignColumns: [profile.id],
      name: 'community_answer_author_profile_id_fkey'
    }),
    foreignKey({
      columns: [table.questionId],
      foreignColumns: [communityQuestion.id],
      name: 'community_answer_question_id_fkey'
    })
  ]
);

export const communityQuestion = pgTable(
  'community_question',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'community_question_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    title: varchar(),
    body: text(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    authorId: bigint('author_id', { mode: 'number' }),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    votes: bigint({ mode: 'number' }).default(sql`'0'`),
    organizationId: uuid('organization_id'),
    slug: text(),
    authorProfileId: uuid('author_profile_id'),
    courseId: uuid('course_id').notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [organizationmember.id],
      name: 'community_question_author_id_fkey'
    }),
    foreignKey({
      columns: [table.authorProfileId],
      foreignColumns: [profile.id],
      name: 'community_question_author_profile_id_fkey'
    }),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'community_question_course_id_fkey'
    }),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'community_question_organization_id_fkey'
    })
  ]
);

export const courseNewsfeed = pgTable(
  'course_newsfeed',
  {
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    authorId: uuid('author_id'),
    content: text(),
    id: uuid().defaultRandom().primaryKey().notNull(),
    courseId: uuid('course_id'),
    reaction: jsonb()
      .default({ clap: [], smile: [], thumbsup: [], thumbsdown: [] })
      .$type<{ clap: string[]; smile: string[]; thumbsup: string[]; thumbsdown: string[] }>(),
    isPinned: boolean('is_pinned').default(false).notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [groupmember.id],
      name: 'course_newsfeed_author_id_fkey'
    }),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'course_newsfeed_course_id_fkey'
    })
  ]
);

export const courseNewsfeedComment = pgTable(
  'course_newsfeed_comment',
  {
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    authorId: uuid('author_id'),
    content: text(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'course_newsfeed_comment_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    courseNewsfeedId: uuid('course_newsfeed_id'),
    parentId: bigint('parent_id', { mode: 'number' }),
    replyToCommentId: bigint('reply_to_comment_id', { mode: 'number' })
  },
  (table) => [
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [groupmember.id],
      name: 'course_newsfeed_comment_author_id_fkey'
    }),
    foreignKey({
      columns: [table.courseNewsfeedId],
      foreignColumns: [courseNewsfeed.id],
      name: 'course_newsfeed_comment_course_newsfeed_id_fkey'
    }),
    foreignKey({
      columns: [table.parentId],
      foreignColumns: [table.id],
      name: 'course_newsfeed_comment_parent_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.replyToCommentId],
      foreignColumns: [table.id],
      name: 'course_newsfeed_comment_reply_to_comment_id_fkey'
    }).onDelete('set null'),
    index('course_newsfeed_comment_parent_id_idx').on(table.parentId),
    index('course_newsfeed_comment_course_newsfeed_id_idx').on(table.courseNewsfeedId)
  ]
);

export const testTenant = pgTable('test_tenant', {
  id: serial().primaryKey().notNull(),
  details: text()
});

export const organizationPlan = pgTable(
  'organization_plan',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'organization_plan_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    activatedAt: timestamp('activated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    orgId: uuid('org_id'),
    planName: plan('plan_name'),
    isActive: boolean('is_active'),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true, mode: 'string' }),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    payload: jsonb(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    triggeredBy: bigint('triggered_by', { mode: 'number' }),
    provider: text().default('lmz'),
    subscriptionId: text('subscription_id')
  },
  (table) => [
    foreignKey({
      columns: [table.orgId],
      foreignColumns: [organization.id],
      name: 'organization_plan_org_id_fkey'
    }),
    foreignKey({
      columns: [table.triggeredBy],
      foreignColumns: [organizationmember.id],
      name: 'organization_plan_triggered_by_fkey'
    }),
    unique('organization_plan_subscription_id_key').on(table.subscriptionId),
    index('idx_organization_plan_org_id').on(table.orgId)
  ]
);

export const earlyAdopterClaim = pgTable(
  'early_adopter_claim',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'early_adopter_claim_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    tokenHash: text('token_hash').notNull(),
    polarSubscriptionId: text('polar_subscription_id').notNull(),
    polarCustomerId: text('polar_customer_id'),
    polarCheckoutId: text('polar_checkout_id'),
    email: text().notNull(),
    status: earlyAdopterClaimStatus().default('pending').notNull(),
    claimedOrgId: uuid('claimed_org_id'),
    claimedByProfileId: uuid('claimed_by_profile_id'),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
    reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true, mode: 'string' }),
    payload: jsonb(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    foreignKey({
      columns: [table.claimedOrgId],
      foreignColumns: [organization.id],
      name: 'early_adopter_claim_claimed_org_id_fkey'
    }),
    foreignKey({
      columns: [table.claimedByProfileId],
      foreignColumns: [profile.id],
      name: 'early_adopter_claim_claimed_by_profile_id_fkey'
    }),
    unique('early_adopter_claim_token_hash_key').on(table.tokenHash),
    unique('early_adopter_claim_polar_subscription_id_key').on(table.polarSubscriptionId),
    index('idx_early_adopter_claim_status_created_at').on(table.status, table.createdAt)
  ]
);

/**
 * Single row holding this install's anonymous ID, reported in self-hosted usage pings.
 */
export const instance = pgTable(
  'instance',
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    singleton: boolean().default(true).notNull(),
    firstReportedAt: timestamp('first_reported_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('instance_singleton_key').on(table.singleton),
    check('instance_singleton_check', sql`${table.singleton}`)
  ]
);

export const lessonLanguage = pgTable(
  'lesson_language',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'lesson_language_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    content: text(),
    lessonId: uuid('lesson_id').defaultRandom(),
    locale: locale().default('en'),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.lessonId],
      foreignColumns: [lesson.id],
      name: 'public_lesson_language_lesson_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade')
  ]
);

/**
 * One row per *editing session*, not per save. Autosave coalesces consecutive
 * edits by the same author into the newest unsealed row (see
 * `recordLessonLanguageVersion` in `@cio/core/services/lesson-version`), so a
 * long writing session produces one entry instead of one per keystroke pause.
 *
 * `old_content` is deliberately absent: the previous row's `new_content` is the
 * old content, so storing both would persist every document twice. The
 * `lesson_versions` view derives it with a window function.
 */
export const lessonLanguageHistory = pgTable(
  'lesson_language_history',
  {
    id: serial().primaryKey().notNull(),
    lessonLanguageId: integer('lesson_language_id'),
    newContent: text('new_content'),
    /** `auto` rows are prunable by retention; `manual` and `publish` are kept forever. */
    kind: lessonVersionKind().default('auto').notNull(),
    /** Optional author-supplied name for a milestone version. */
    label: text(),
    authorId: uuid('author_id'),
    /** First edit in the session this row represents. */
    sessionStartedAt: timestamp('session_started_at', { mode: 'string' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    /** Last edit in the session; the row's user-visible time. */
    timestamp: timestamp({ mode: 'string' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    /** How many saves were coalesced into this session. */
    editCount: integer('edit_count').default(1).notNull(),
    /** Sealed rows are never extended. Set by an explicit save and by publishing. */
    isSealed: boolean('is_sealed').default(false).notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.lessonLanguageId],
      foreignColumns: [lessonLanguage.id],
      name: 'public_lesson_language_history_lesson_language_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [profile.id],
      name: 'lesson_language_history_author_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    index('lesson_language_history_language_timestamp_idx').using(
      'btree',
      table.lessonLanguageId.asc(),
      table.timestamp.desc()
    )
  ]
);

export const organizationmember = pgTable(
  'organizationmember',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'organizationmember_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    organizationId: uuid('organization_id').notNull(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    roleId: bigint('role_id', { mode: 'number' }).notNull(),
    profileId: uuid('profile_id'),
    email: text(),
    verified: boolean().default(false),
    status: organizationMemberStatus().default('ACTIVE').notNull(),
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true, mode: 'string' }),
    statusChangedBy: uuid('status_changed_by'),
    /**
     * Denormalized "last did anything in this org" timestamp. Maintained on
     * page-event ingest and reconciled nightly from `analytics_page_event` and
     * `lesson_completion`. Filtering 20k-row rosters against the raw event
     * table does not hold up, which is why this column exists at all.
     */
    lastActiveAt: timestamp('last_active_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'organizationmember_organization_id_fkey'
    }),
    foreignKey({
      columns: [table.statusChangedBy],
      foreignColumns: [profile.id],
      name: 'organizationmember_status_changed_by_fkey'
    }).onDelete('set null'),
    foreignKey({
      columns: [table.profileId],
      foreignColumns: [profile.id],
      name: 'organizationmember_profile_id_fkey'
    }),
    foreignKey({
      columns: [table.roleId],
      foreignColumns: [role.id],
      name: 'organizationmember_role_id_fkey'
    }),
    index('idx_organizationmember_profile_id').on(table.profileId),
    index('idx_organizationmember_organization_id').on(table.organizationId),
    index('idx_organizationmember_profile_org').on(table.profileId, table.organizationId),
    index('idx_orgmember_org_role_status').on(table.organizationId, table.roleId, table.status),
    index('idx_orgmember_org_last_active').on(table.organizationId, table.lastActiveAt),
    uniqueIndex('organizationmember_org_profile_unique')
      .on(table.organizationId, table.profileId)
      .where(sql`${table.profileId} IS NOT NULL`),
    uniqueIndex('organizationmember_org_email_unique')
      .on(table.organizationId, table.email)
      .where(sql`${table.email} IS NOT NULL`)
  ]
);

export const organizationmemberEmailNotifications = pgTable(
  'organizationmember_email_notifications',
  {
    organizationMemberId: bigint('organization_member_id', { mode: 'number' }).primaryKey().notNull(),
    newStudent: boolean('new_student').default(true).notNull(),
    newSubmission: boolean('new_submission').default(true).notNull(),
    gradingResult: boolean('grading_result').default(true).notNull(),
    newsfeed: boolean('newsfeed').default(true).notNull(),
    quizAssigned: boolean('quiz_assigned').default(true).notNull(),
    cohortReminder: boolean('cohort_reminder').default(true).notNull(),
    session: boolean('session').default(true).notNull(),
    courseCompletion: boolean('course_completion').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationMemberId],
      foreignColumns: [organizationmember.id],
      name: 'organizationmember_email_notifications_organization_member_id_fkey'
    }).onDelete('cascade')
  ]
);

export const question = pgTable(
  'question',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'question_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    questionTypeId: bigint('question_type_id', { mode: 'number' }).notNull(),
    title: varchar().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    exerciseId: uuid('exercise_id').notNull(),
    exerciseSectionId: uuid('exercise_section_id'),
    name: uuid().default(sql`gen_random_uuid()`),
    points: doublePrecision(),
    settings: jsonb().default({}),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    order: bigint({ mode: 'number' })
  },
  (table) => [
    foreignKey({
      columns: [table.exerciseId],
      foreignColumns: [exercise.id],
      name: 'question_exercise_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.exerciseSectionId],
      foreignColumns: [exerciseSection.id],
      name: 'question_exercise_section_id_fkey'
    }).onDelete('set null'),
    foreignKey({
      columns: [table.questionTypeId],
      foreignColumns: [questionType.id],
      name: 'question_question_type_id_fkey'
    })
  ]
);

export const questionAnswer = pgTable(
  'question_answer',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'question_answer_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    answerData: jsonb('answer_data').$type<AnswerData | null>(),
    /** @deprecated Use answer_data instead. Kept for backwards compatibility. */
    answers: varchar().array(),
    /** @deprecated Use answer_data instead. Kept for backwards compatibility. */
    openAnswer: text('open_answer'),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    questionId: bigint('question_id', { mode: 'number' }).notNull(),
    groupMemberId: uuid('group_member_id').notNull(),
    submissionId: uuid('submission_id'),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    point: bigint({ mode: 'number' }).default(sql`'0'`)
  },
  (table) => [
    foreignKey({
      columns: [table.groupMemberId],
      foreignColumns: [groupmember.id],
      name: 'question_answer_group_member_id_fkey'
    }),
    foreignKey({
      columns: [table.questionId],
      foreignColumns: [question.id],
      name: 'question_answer_question_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.submissionId],
      foreignColumns: [submission.id],
      name: 'question_answer_submission_id_fkey'
    }).onDelete('cascade')
  ]
);

/**
 * Exercise question kinds (`typename` matches `@cio/question-types` keys). Expected ids:
 * 1 RADIO, 2 CHECKBOX, 3 TEXTAREA, 4 TRUE_FALSE, 5 SHORT_ANSWER, 6 NUMERIC, 7 FILL_BLANK,
 * 8 FILE_UPLOAD, 9 ORDERING, 10 LINK, 11 WORD_BANK, 12 STAR, 13 VIDEO_RECORDING, 14 THUMBS.
 * Disabled (no DB row): 15 MATCHING, 16 HOTSPOT.
 */
export const questionType = pgTable(
  'question_type',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'question_type_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    label: varchar().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    typename: varchar()
  },
  () => []
);

export const role = pgTable(
  'role',
  {
    type: varchar().notNull(),
    description: varchar(),
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'role_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow()
  },
  () => []
);

export const waitinglist = pgTable(
  'waitinglist',
  {
    // You can use { mode: "bigint" } if numbers are exceeding js number limitations
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'waitinglist_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    email: varchar().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow()
  },
  (table) => [unique('constraint_name').on(table.email)]
);

export const organization = pgTable(
  'organization',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    name: varchar().notNull(),
    siteName: text(),
    avatarUrl: text('avatar_url'),
    settings: jsonb().default({}).$type<{
      signup?: {
        inviteOnly?: boolean;
      };
      internalEnrollmentOnly?: boolean;
      ai?: {
        enabled?: boolean;
        monthlyLimit?: number;
        authorMonthlyLimit?: number | null;
        learnerMonthlyMessages?: number;
        adminAssistantModel?: string;
        voiceCallModel?: string;
        voiceCallVoice?: string | null;
        voiceCallRecordingDays?: number;
        learnerChatModel?: string;
      };
      language?: {
        locale?: (typeof locale.enumValues)[number];
        enforced?: boolean;
      };
      office?: {
        enabled?: boolean;
        /** When MP Office was last switched on; learning before this instant earns nothing. */
        enabledAt?: string | null;
      };
      studentLimitNotified?: {
        half?: boolean;
        reached?: boolean;
      };
      emailNotifications?: {
        newStudent?: boolean;
        newSubmission?: boolean;
        gradingResult?: boolean;
        newsfeed?: boolean;
        quizAssigned?: boolean;
        cohortReminder?: boolean;
        session?: boolean;
        enrollmentWelcome?: boolean;
        courseCompletion?: boolean;
      };
    }>(),
    landingpage: jsonb().default({}).$type<{
      header?: {
        title: string;
        titleHighlight: string;
        subtitle: string;
        action: {
          label: string;
          link: string;
          redirect: boolean;
        };
        banner: {
          video: string;
          image: string;
          type: string;
          show: boolean;
        };
        background: {
          image: string;
          show: boolean;
        };
        show: boolean;
      };
      aboutUs?: {
        title: string;
        content: string;
        imageUrl: string;
        show: boolean;
      };
      courses?: {
        title: string;
        titleHighlight: string;
        subtitle: string;
        show: boolean;
      };
      faq?: {
        title: string;
        questions: Array<{
          id: number;
          title: string;
          content: string;
        }>;
        show: boolean;
      };
      contact?: {
        title: string;
        titleHighlight: string;
        subtitle: string;
        address: string;
        phone: string;
        email: string;
        show: boolean;
      };
      mailinglist?: {
        title: string;
        subtitle: string;
        buttonLabel: string;
        show: boolean;
      };
      customLinks?: {
        show: boolean;
        links: Array<{
          id: number;
          label: string;
          url: string;
          openInNewTab: boolean;
        }>;
      };
      /** Legacy social URLs-only footer block */
      footer?:
        | {
            facebook?: string;
            instagram?: string;
            twitter?: string;
            linkedin?: string;
            show?: boolean;
          }
        | {
            brand: {
              tagline?: string;
              copyright?: string;
              socials: Array<{ platform: string; href: string }>;
            };
            columns: Array<{
              id: string;
              heading: string;
              links: Array<{ label: string; href: string }>;
              cta?: { label: string; href: string };
            }>;
            bottom?: {
              text?: string;
              links: Array<{ label: string; href: string }>;
            };
          };
      /** Current landing JSON shape (stored alongside legacy keys above) */
      theme?: string;
      hero?: Record<string, unknown>;
      navItems?: Array<{ label: string; href: string }>;
      footerLinks?: Array<{ label: string; href: string }>;
      footerText?: string;
      embed?: Record<string, unknown>;
      callout?: Record<string, unknown>;
      links?: Record<string, unknown>;
    }>(),
    theme: text().default('blue'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    customization: json()
      .default({
        apps: { poll: true, comments: true },
        course: { grading: true, newsfeed: true },
        dashboard: { exercise: true, community: true, bannerText: '', bannerImage: '' }
      })
      .$type<{
        dashboard: {
          community: boolean;
          exercise: boolean;
          bannerImage: string;
          bannerText: string;
        };
        course: {
          newsfeed: boolean;
          grading: boolean;
        };
        apps: {
          poll: boolean;
          comments: boolean;
        };
      }>()
      .notNull(),
    isRestricted: boolean('is_restricted').default(false).notNull(),
    customCode: text(),
    customDomain: text(),
    favicon: text(),
    isCustomDomainVerified: boolean().default(false),
    disableSignup: boolean('disable_signup').default(false),
    disableSignupMessage: text('disable_signup_message'),
    disableEmailPassword: boolean('disable_email_password').default(false),
    disableGoogleAuth: boolean('disable_google_auth').default(false),
    parentOrganizationId: uuid('parent_organization_id'),
    readOnlyUntil: timestamp('read_only_until', { withTimezone: true, mode: 'string' }),
    aiTutorSettings: jsonb('ai_tutor_settings')
      .default({
        enabled: true,
        persona: 'encouraging',
        customPersona: '',
        responseLength: 'medium',
        welcomeMessage: '',
        disclaimerFooter: 'Mình là trợ giảng AI, không thay thế bộ phận đào tạo.',
        thingsToSay: '',
        thingsNotToSay: '',
        forbiddenTopics: [],
        groundingScope: 'course',
        requireCitations: true,
        assessmentMode: 'hint_only',
        revealSolutionsAfterAttempts: 3,
        codePolicy: 'hints_only',
        blockOffTopic: true,
        profanityFilter: true,
        escalation: { enabled: false, email: '' }
      })
      .$type<{
        enabled: boolean;
        persona: 'friendly' | 'formal' | 'encouraging' | 'socratic' | 'custom';
        customPersona: string;
        responseLength: 'short' | 'medium' | 'long';
        welcomeMessage: string;
        disclaimerFooter: string;
        thingsToSay: string;
        thingsNotToSay: string;
        forbiddenTopics: string[];
        groundingScope: 'lesson' | 'course' | 'workspace';
        requireCitations: boolean;
        assessmentMode: 'direct_answer' | 'hint_only' | 'block_during_exercise';
        revealSolutionsAfterAttempts: number;
        codePolicy: 'allowed' | 'hints_only' | 'forbidden';
        blockOffTopic: boolean;
        profanityFilter: boolean;
        escalation: { enabled: boolean; email: string };
      }>()
      .notNull()
  },
  (table) => [
    unique('organization_siteName_key').on(table.siteName),
    unique('organization_customDomain_key').on(table.customDomain),
    foreignKey({
      columns: [table.parentOrganizationId],
      foreignColumns: [table.id],
      name: 'organization_parent_organization_id_fkey'
    }).onDelete('set null'),
    index('idx_organization_parent_id').on(table.parentOrganizationId)
  ]
);

export const organizationStudentEmailTemplate = pgTable(
  'organization_student_email_template',
  {
    organizationId: uuid('organization_id').notNull(),
    emailId: varchar('email_id').notNull(),
    subject: text(),
    locale: locale().notNull(),
    content: text().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.emailId, table.locale] }),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'organization_student_email_template_organization_id_fkey'
    }).onDelete('cascade')
  ]
);

export const tagGroup = pgTable(
  'tag_group',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    name: varchar().notNull(),
    slug: text().notNull(),
    description: text(),
    order: integer().default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'tag_group_organization_id_fkey'
    }).onDelete('cascade'),
    index('idx_tag_group_organization_id').on(table.organizationId),
    unique('tag_group_org_slug_key').on(table.organizationId, table.slug)
  ]
);

export const tag = pgTable(
  'tag',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    groupId: uuid('group_id').notNull(),
    name: varchar().notNull(),
    slug: text().notNull(),
    description: text(),
    color: varchar().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'tag_organization_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.groupId],
      foreignColumns: [tagGroup.id],
      name: 'tag_group_id_fkey'
    }).onDelete('cascade'),
    index('idx_tag_organization_id').on(table.organizationId),
    index('idx_tag_group_id').on(table.groupId),
    unique('tag_org_slug_key').on(table.organizationId, table.slug)
  ]
);

export const tagAssignment = pgTable(
  'tag_assignment',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    tagId: uuid('tag_id').notNull(),
    courseId: uuid('course_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.tagId],
      foreignColumns: [tag.id],
      name: 'tag_assignment_tag_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'tag_assignment_course_id_fkey'
    }).onDelete('cascade'),
    index('idx_tag_assignment_tag_id').on(table.tagId),
    index('idx_tag_assignment_course_id').on(table.courseId),
    unique('tag_assignment_tag_course_key').on(table.tagId, table.courseId)
  ]
);

export const widget = pgTable(
  'widget',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    name: varchar({ length: 120 }).notNull(),
    status: widgetStatus('status').default('DRAFT').notNull(),
    layoutType: widgetLayoutType('layout_type').default('card_grid').notNull(),
    selectionMode: widgetSelectionMode('selection_mode').default('manual').notNull(),
    publicKey: varchar('public_key', { length: 64 }).notNull(),
    config: jsonb('config')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    hasUnpublishedChanges: boolean('has_unpublished_changes').default(false).notNull(),
    latestPublishedVersionId: uuid('latest_published_version_id'),
    createdByUserId: uuid('created_by_user_id').notNull(),
    updatedByUserId: uuid('updated_by_user_id'),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'widget_organization_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.createdByUserId],
      foreignColumns: [user.id],
      name: 'widget_created_by_user_id_fkey'
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.updatedByUserId],
      foreignColumns: [user.id],
      name: 'widget_updated_by_user_id_fkey'
    }).onDelete('set null'),
    index('idx_widget_organization_id').on(table.organizationId),
    index('idx_widget_status').on(table.status),
    unique('widget_public_key_key').on(table.publicKey)
  ]
);

export const widgetCourse = pgTable(
  'widget_course',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    widgetId: uuid('widget_id').notNull(),
    courseId: uuid('course_id').notNull(),
    order: integer().default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.widgetId],
      foreignColumns: [widget.id],
      name: 'widget_course_widget_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'widget_course_course_id_fkey'
    }).onDelete('cascade'),
    index('idx_widget_course_widget_id').on(table.widgetId),
    index('idx_widget_course_course_id').on(table.courseId),
    unique('widget_course_widget_course_key').on(table.widgetId, table.courseId)
  ]
);

export const widgetVersion = pgTable(
  'widget_version',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    widgetId: uuid('widget_id').notNull(),
    version: integer().notNull(),
    configSnapshot: jsonb('config_snapshot')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    payloadSnapshot: jsonb('payload_snapshot')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    runtimeManifest: jsonb('runtime_manifest')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    rolledBackFromVersionId: uuid('rolled_back_from_version_id'),
    publishedByUserId: uuid('published_by_user_id').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.widgetId],
      foreignColumns: [widget.id],
      name: 'widget_version_widget_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.publishedByUserId],
      foreignColumns: [user.id],
      name: 'widget_version_published_by_user_id_fkey'
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.rolledBackFromVersionId],
      foreignColumns: [table.id],
      name: 'widget_version_rolled_back_from_version_id_fkey'
    }).onDelete('set null'),
    index('idx_widget_version_widget_id').on(table.widgetId),
    unique('widget_version_widget_version_key').on(table.widgetId, table.version)
  ]
);

export const dashOrgStats = pgView('dash_org_stats', {
  orgId: uuid('org_id'),
  // You can use { mode: "bigint" } if numbers are exceeding js number limitations
  noOfCourses: bigint('no_of_courses', { mode: 'number' }),
  // You can use { mode: "bigint" } if numbers are exceeding js number limitations
  enrolledStudents: bigint('enrolled_students', { mode: 'number' })
}).as(
  sql`SELECT gp.organization_id AS org_id, count(DISTINCT course.id) AS no_of_courses, count(DISTINCT gm.profile_id) AS enrolled_students FROM course JOIN "group" gp ON gp.id = course.group_id LEFT JOIN groupmember gm ON gm.group_id = gp.id AND gm.role_id = 3 WHERE course.status = 'ACTIVE'::text GROUP BY gp.organization_id`
);

/**
 * Reader-facing shape of lesson version history. `old_content` is derived from
 * the previous snapshot of the same lesson language rather than stored, and the
 * author is joined in so the history panel doesn't need a second round trip.
 */
export const lessonVersions = pgView('lesson_versions', {
  id: integer(),
  oldContent: text('old_content'),
  newContent: text('new_content'),
  kind: lessonVersionKind(),
  label: text(),
  sessionStartedAt: timestamp('session_started_at', { mode: 'string' }),
  timestamp: timestamp({ mode: 'string' }),
  editCount: integer('edit_count'),
  isSealed: boolean('is_sealed'),
  authorId: uuid('author_id'),
  authorName: text('author_name'),
  authorAvatarUrl: text('author_avatar_url'),
  locale: locale(),
  lessonId: uuid('lesson_id')
}).as(
  sql`SELECT llh.id, lag(llh.new_content) OVER (PARTITION BY llh.lesson_language_id ORDER BY llh."timestamp", llh.id) AS old_content, llh.new_content, llh.kind, llh.label, llh.session_started_at, llh."timestamp", llh.edit_count, llh.is_sealed, llh.author_id, p.fullname AS author_name, p.avatar_url AS author_avatar_url, ll.locale, ll.lesson_id FROM lesson_language_history llh JOIN lesson_language ll ON ll.id = llh.lesson_language_id LEFT JOIN profile p ON p.id = llh.author_id`
);

export const exerciseTemplate = pgTable('exercise_template', {
  id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
    name: 'exercise_template_id_seq',
    startWith: 1,
    increment: 1,
    minValue: 1,
    cache: 1
  }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  title: text(),
  description: text(),
  tag: text(),
  questionnaire: jsonb().default({}).$type<{
    questions: [
      {
        title: string;
        name: string;
        points: number;
        order: number;
        question_type: {
          id: number;
          label: string;
        };
        options: [
          {
            label: string;
            is_correct: boolean;
          },
          {
            label: string;
            is_correct: boolean;
          },
          {
            label: string;
            is_correct: boolean;
          }
        ];
      }
    ];
  }>()
});

// Organization SSO provider type (our app enum for display/categorization)
export const organizationSsoProviderType = pgEnum('SSO_PROVIDER', ['OKTA', 'GOOGLE_WORKSPACE', 'AUTH0']);

// Organization Auth Policy - stores SSO policies per org
export const organizationAuthPolicy = pgTable(
  'organization_auth_policy',
  {
    organizationId: uuid('organization_id')
      .notNull()
      .primaryKey()
      .references(() => organization.id, { onDelete: 'cascade' }),
    forceSso: boolean('force_sso').default(false).notNull(),
    autoJoinSsoDomains: boolean('auto_join_sso_domains').default(false).notNull(),
    breakGlassEnabled: boolean('break_glass_enabled').default(true).notNull(),
    defaultRoleId: bigint('default_role_id', { mode: 'number' })
      .default(sql`'3'`)
      .notNull(),
    roleMapping: jsonb('role_mapping').default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.defaultRoleId],
      foreignColumns: [role.id],
      name: 'organization_auth_policy_default_role_id_fkey'
    }),
    index('idx_organization_auth_policy_org_id').on(table.organizationId)
  ]
);

// Organization SSO Config - metadata for SSO connections (Better Auth stores the actual config)
export const organizationSsoConfig = pgTable(
  'organization_sso_config',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .unique()
      .references(() => organization.id, { onDelete: 'cascade' }),
    betterAuthProviderId: text('better_auth_provider_id').notNull(),
    provider: organizationSsoProviderType().notNull(),
    displayName: text('display_name').notNull(),
    domain: text().notNull(),
    isActive: boolean('is_active').default(false).notNull(),
    createdByProfileId: uuid('created_by_profile_id')
      .notNull()
      .references(() => profile.id),
    updatedByProfileId: uuid('updated_by_profile_id').references(() => profile.id),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    index('idx_organization_sso_config_org_id').on(table.organizationId),
    index('idx_organization_sso_config_domain').on(table.domain),
    index('idx_organization_sso_config_provider_id').on(table.betterAuthProviderId)
  ]
);

export const organizationTokenAuth = pgTable(
  'organization_token_auth',
  {
    id: uuid('id')
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .unique()
      .references(() => organization.id, { onDelete: 'cascade' }),
    signingSecret: text('signing_secret').notNull(),
    isActive: boolean('is_active').default(false).notNull(),
    createdByProfileId: uuid('created_by_profile_id')
      .notNull()
      .references(() => profile.id),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [index('idx_organization_token_auth_org_id').on(table.organizationId)]
);

export const organizationApiKey = pgTable(
  'organization_api_key',
  {
    id: uuid('id')
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    createdByProfileId: uuid('created_by_profile_id')
      .notNull()
      .references(() => profile.id),
    type: organizationApiKeyType('type').notNull(),
    label: varchar('label', { length: 120 }).notNull(),
    secretPrefix: varchar('secret_prefix', { length: 32 }).notNull(),
    secretHash: text('secret_hash').notNull(),
    scopes: jsonb('scopes').default([]).notNull().$type<string[]>(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'string' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    index('idx_organization_api_key_org_id').on(table.organizationId),
    index('idx_organization_api_key_type').on(table.type),
    uniqueIndex('organization_api_key_secret_hash_unique').on(table.secretHash)
  ]
);

export const organizationAutomationUsage = pgTable(
  'organization_automation_usage',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    organizationApiKeyId: uuid('organization_api_key_id').references(() => organizationApiKey.id, {
      onDelete: 'set null'
    }),
    type: organizationApiKeyType('type').notNull(),
    action: varchar('action', { length: 120 }).notNull(),
    category: automationUsageCategory('category').notNull(),
    creditsConsumed: integer('credits_consumed').default(0).notNull(),
    metadata: jsonb('metadata').default({}).$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    index('idx_org_automation_usage_org_created_at').on(table.organizationId, table.createdAt),
    index('idx_org_automation_usage_key_created_at').on(table.organizationApiKeyId, table.createdAt),
    index('idx_org_automation_usage_type_created_at').on(table.type, table.createdAt)
  ]
);

export const courseImportDraft = pgTable(
  'course_import_draft',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    createdByProfileId: uuid('created_by_profile_id')
      .notNull()
      .references(() => profile.id),
    sourceType: courseImportSourceType('source_type').notNull(),
    status: courseImportDraftStatus('status').default('DRAFT').notNull(),
    title: varchar().notNull(),
    locale: locale().default('en').notNull(),
    idempotencyKey: varchar('idempotency_key'),
    summary: jsonb().default({}).notNull().$type<Record<string, unknown>>(),
    draft: jsonb().notNull().$type<Record<string, unknown>>(),
    warnings: jsonb().default([]).notNull().$type<Array<Record<string, unknown>>>(),
    sourceArtifacts: jsonb().default([]).notNull().$type<Array<Record<string, unknown>>>(),
    publishedCourseId: uuid('published_course_id').references(() => course.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    index('idx_course_import_draft_org_id').on(table.organizationId),
    index('idx_course_import_draft_status').on(table.status),
    uniqueIndex('course_import_draft_org_idempotency_key')
      .on(table.organizationId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`)
  ]
);

export const inviteLinkResourceType = pgEnum('INVITE_LINK_RESOURCE_TYPE', ['COURSE']);

/**
 * Permanent, revocable share links for course invites.
 * Separate from `organization_invite`, which owns platform invites.
 */
export const inviteLink = pgTable(
  'invite_link',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    resourceType: inviteLinkResourceType('resource_type').notNull(),
    courseId: uuid('course_id'),
    roleId: bigint('role_id', { mode: 'number' }).notNull(),
    /** Raw token, kept so staff can re-copy the link. */
    token: text().notNull(),
    tokenHash: text('token_hash').notNull(),
    createdByProfileId: uuid('created_by_profile_id').notNull(),
    revokedByProfileId: uuid('revoked_by_profile_id'),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
    isRevoked: boolean('is_revoked').default(false).notNull(),
    joinCount: integer('join_count').default(0).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'invite_link_organization_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'invite_link_course_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.roleId],
      foreignColumns: [role.id],
      name: 'invite_link_role_id_fkey'
    }),
    unique('invite_link_token_hash_key').on(table.tokenHash),
    unique('invite_link_course_id_role_id_unique').on(table.courseId, table.roleId),
    check(
      'invite_link_resource_target_check',
      sql`(${table.resourceType} = 'COURSE' AND ${table.courseId} IS NOT NULL)`
    ),
    index('idx_invite_link_organization_id').on(table.organizationId)
  ]
);

// ─── AI Token Usage ──────────────────────────────────────────────────────────

export const aiTokenUsage = pgTable(
  'ai_token_usage',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'ai_token_usage_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    orgId: uuid('org_id').notNull(),
    userId: uuid('user_id').notNull(),
    courseId: uuid('course_id'),
    promptTokens: integer('prompt_tokens').notNull(),
    completionTokens: integer('completion_tokens').notNull(),
    costUnits: integer('cost_units'),
    model: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.orgId],
      foreignColumns: [organization.id],
      name: 'ai_token_usage_org_id_fkey'
    }),
    index('idx_ai_token_usage_org_month').on(table.orgId, table.createdAt)
  ]
);

// ─── AI Credit Balance ───────────────────────────────────────────────────────

export const aiCreditBalance = pgTable(
  'ai_credit_balance',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'ai_credit_balance_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    orgId: uuid('org_id').notNull(),
    balance: integer().notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.orgId],
      foreignColumns: [organization.id],
      name: 'ai_credit_balance_org_id_fkey'
    }),
    unique('ai_credit_balance_org_id_key').on(table.orgId)
  ]
);

export const aiCreditPurchase = pgTable(
  'ai_credit_purchase',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'ai_credit_purchase_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    orgId: uuid('org_id').notNull(),
    triggeredBy: uuid('triggered_by'),
    provider: text().notNull().default('polar'),
    providerOrderId: text('provider_order_id').notNull(),
    tokens: integer().notNull(),
    quantity: integer().notNull().default(1),
    unitPriceCents: integer('unit_price_cents').notNull().default(0),
    currency: text().notNull().default('USD'),
    payload: jsonb(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.orgId],
      foreignColumns: [organization.id],
      name: 'ai_credit_purchase_org_id_fkey'
    }),
    foreignKey({
      columns: [table.triggeredBy],
      foreignColumns: [profile.id],
      name: 'ai_credit_purchase_triggered_by_fkey'
    }),
    unique('ai_credit_purchase_provider_order_id_key').on(table.providerOrderId),
    index('idx_ai_credit_purchase_org_created').on(table.orgId, table.createdAt)
  ]
);

// ─── AI Tutor Fair-Use ───────────────────────────────────────────────────────

export const aiTutorMessageCount = pgTable(
  'ai_tutor_message_count',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'ai_tutor_message_count_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    orgId: uuid('org_id').notNull(),
    userId: uuid('user_id').notNull(),
    /** First day of the calendar month this counter covers. */
    periodStart: date('period_start').notNull(),
    messageCount: integer('message_count').notNull().default(0),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true, mode: 'string' }),
    capHitAt: timestamp('cap_hit_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.orgId],
      foreignColumns: [organization.id],
      name: 'ai_tutor_message_count_org_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [profile.id],
      name: 'ai_tutor_message_count_user_id_fkey'
    }).onDelete('cascade'),
    unique('ai_tutor_message_count_org_user_period_key').on(table.orgId, table.userId, table.periodStart),
    index('idx_ai_tutor_message_count_org_period').on(table.orgId, table.periodStart),
    index('idx_ai_tutor_message_count_user').on(table.userId, table.periodStart)
  ]
);

export const aiTutorCapEvent = pgTable(
  'ai_tutor_cap_event',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'ai_tutor_cap_event_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    orgId: uuid('org_id').notNull(),
    userId: uuid('user_id').notNull(),
    courseId: uuid('course_id'),
    /** 'cap_reached' | 'pool_exhausted' | 'tutor_disabled' */
    eventType: text('event_type').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.orgId],
      foreignColumns: [organization.id],
      name: 'ai_tutor_cap_event_org_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [profile.id],
      name: 'ai_tutor_cap_event_user_id_fkey'
    }).onDelete('cascade'),
    index('idx_ai_tutor_cap_event_org_occurred').on(table.orgId, table.occurredAt),
    index('idx_ai_tutor_cap_event_user').on(table.userId, table.occurredAt)
  ]
);

export const aiChatConversation = pgTable(
  'ai_chat_conversation',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey(),
    courseId: uuid('course_id').notNull(),
    userId: uuid('user_id').notNull(),
    title: text().default('New conversation'),
    messages: jsonb().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'ai_chat_conversation_course_id_fkey'
    }),
    index('idx_ai_chat_conversation_course_user').on(table.courseId, table.userId)
  ]
);

export const aiChatModelContext = pgTable(
  'ai_chat_model_context',
  {
    conversationId: uuid('conversation_id').primaryKey(),
    courseId: uuid('course_id').notNull(),
    userId: uuid('user_id').notNull(),
    modelSummary: text('model_summary').notNull().default(''),
    compactedThroughMessageId: text('compacted_through_message_id'),
    sourceIds: jsonb('source_ids').default([]).notNull().$type<string[]>(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.conversationId],
      foreignColumns: [aiChatConversation.id],
      name: 'ai_chat_model_context_conversation_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'ai_chat_model_context_course_id_fkey'
    }),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [profile.id],
      name: 'ai_chat_model_context_user_id_fkey'
    }).onDelete('cascade'),
    index('idx_ai_chat_model_context_course_user').on(table.courseId, table.userId)
  ]
);

export const aiChatDocument = pgTable(
  'ai_chat_document',
  {
    id: text().primaryKey(),
    conversationId: uuid('conversation_id').notNull(),
    courseId: uuid('course_id').notNull(),
    userId: uuid('user_id').notNull(),
    assetId: uuid('asset_id'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    text: text().notNull(),
    wordCount: integer('word_count').notNull().default(0),
    pageCount: integer('page_count'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.conversationId],
      foreignColumns: [aiChatConversation.id],
      name: 'ai_chat_document_conversation_id_fkey'
    }).onDelete('cascade'),
    index('idx_ai_chat_document_conversation').on(table.conversationId)
  ]
);

export const aiAgentRun = pgTable(
  'ai_agent_run',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    orgId: uuid('org_id').notNull(),
    courseId: uuid('course_id').notNull(),
    conversationId: uuid('conversation_id'),
    userId: uuid('user_id').notNull(),
    status: aiAgentRunStatus('status').default('queued').notNull(),
    phase: varchar({ length: 64 }).default('planning').notNull(),
    progressPercent: integer('progress_percent').default(0).notNull(),
    currentStepKey: varchar('current_step_key', { length: 128 }),
    approvedPlan: jsonb('approved_plan').$type<Record<string, unknown> | null>(),
    executionCursor: jsonb('execution_cursor').default({}).notNull().$type<Record<string, unknown>>(),
    sourceIds: jsonb('source_ids').default([]).notNull().$type<string[]>(),
    modelSummary: text('model_summary').notNull().default(''),
    queuedInstructions: jsonb('queued_instructions')
      .default([])
      .notNull()
      .$type<Array<{ id: string; text: string; createdBy: string; createdAt: string }>>(),
    lastError: jsonb('last_error').$type<{ code: string; message: string; details?: unknown } | null>(),
    attempt: integer().default(0).notNull(),
    maxAttempts: integer('max_attempts').default(3).notNull(),
    workerId: text('worker_id'),
    lockedAt: timestamp('locked_at', { withTimezone: true, mode: 'string' }),
    cancelRequestedAt: timestamp('cancel_requested_at', { withTimezone: true, mode: 'string' }),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }),
    finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.orgId],
      foreignColumns: [organization.id],
      name: 'ai_agent_run_org_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'ai_agent_run_course_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.conversationId],
      foreignColumns: [aiChatConversation.id],
      name: 'ai_agent_run_conversation_id_fkey'
    }).onDelete('set null'),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [profile.id],
      name: 'ai_agent_run_user_id_fkey'
    }).onDelete('cascade'),
    index('idx_ai_agent_run_course_user').on(table.courseId, table.userId),
    index('idx_ai_agent_run_org_status').on(table.orgId, table.status),
    index('idx_ai_agent_run_conversation').on(table.conversationId),
    index('idx_ai_agent_run_updated_at').on(table.updatedAt)
  ]
);

export const aiAgentRunStep = pgTable(
  'ai_agent_run_step',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    runId: uuid('run_id').notNull(),
    stepKey: varchar('step_key', { length: 128 }).notNull(),
    stepType: varchar('step_type', { length: 64 }).notNull(),
    status: aiAgentRunStatus('status').default('queued').notNull(),
    inputHash: text('input_hash'),
    input: jsonb().$type<Record<string, unknown> | null>(),
    output: jsonb().$type<Record<string, unknown> | null>(),
    outputIds: jsonb('output_ids').default([]).notNull().$type<string[]>(),
    idempotencyKey: text('idempotency_key'),
    error: jsonb().$type<{ code: string; message: string; details?: unknown } | null>(),
    attempt: integer().default(0).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }),
    finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.runId],
      foreignColumns: [aiAgentRun.id],
      name: 'ai_agent_run_step_run_id_fkey'
    }).onDelete('cascade'),
    unique('ai_agent_run_step_run_step_unique').on(table.runId, table.stepKey),
    index('idx_ai_agent_run_step_run_status').on(table.runId, table.status)
  ]
);

export const aiAgentRunEvent = pgTable(
  'ai_agent_run_event',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({
      name: 'ai_agent_run_event_id_seq',
      startWith: 1,
      increment: 1,
      minValue: 1,
      cache: 1
    }),
    runId: uuid('run_id').notNull(),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    message: text(),
    payload: jsonb().$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.runId],
      foreignColumns: [aiAgentRun.id],
      name: 'ai_agent_run_event_run_id_fkey'
    }).onDelete('cascade'),
    index('idx_ai_agent_run_event_run_created').on(table.runId, table.createdAt)
  ]
);

// ─── BullMQ Job State (Postgres source of truth) ─────────────────────────────
// User-visible status for queued/long-running domain runs. BullMQ holds the
// operational job; these tables hold the entity the dashboard polls and
// resumes against. See prd/notification-system and the bullmq plan.

export const jobStatus = pgEnum('JOB_STATUS', ['queued', 'running', 'completed', 'failed', 'canceled']);

/**
 * `media_job` — one user-facing media post-processing run (per uploaded asset).
 * The BullMQ FlowProducer orchestrates one or more attempts; this row stores
 * the latest status the dashboard polls.
 */
export const mediaJob = pgTable(
  'media_job',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    assetId: uuid('asset_id').notNull(),
    /** Snapshot of who started this run; never re-derived inside the worker. */
    triggeredByProfileId: uuid('triggered_by_profile_id'),
    status: jobStatus().default('queued').notNull(),
    stage: varchar({ length: 64 }),
    progressPercent: integer('progress_percent').default(0),
    /** Latest BullMQ root job id from the FlowProducer tree. Operational only. */
    rootJobId: text('root_job_id'),
    /** All BullMQ job ids for this run, keyed by job name (operational). */
    jobIds: jsonb('job_ids').default({}).$type<Record<string, string>>(),
    attempt: integer().default(0).notNull(),
    maxAttempts: integer('max_attempts').default(3).notNull(),
    cancelRequestedAt: timestamp('cancel_requested_at', { withTimezone: true, mode: 'string' }),
    /** Provider/cost data once we wire transcription billing. */
    costCents: integer('cost_cents').default(0),
    result: jsonb().$type<Record<string, unknown> | null>(),
    error: jsonb().$type<{ code: string; message: string; details?: unknown } | null>(),
    warnings: jsonb().default([]).$type<string[]>(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'media_job_organization_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.assetId],
      foreignColumns: [asset.id],
      name: 'media_job_asset_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.triggeredByProfileId],
      foreignColumns: [profile.id],
      name: 'media_job_triggered_by_profile_id_fkey'
    }).onDelete('set null'),
    index('idx_media_job_asset_id').on(table.assetId),
    index('idx_media_job_org_status').on(table.organizationId, table.status),
    index('idx_media_job_updated_at').on(table.updatedAt)
  ]
);

/**
 * `job_step` — generic checkpoint ledger for any queued domain run. Workers
 * look up `(runId, stepKey)` first and short-circuit if the step has a result,
 * which makes BullMQ retries safe against partial completion.
 */
export const jobStep = pgTable(
  'job_step',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    /** The owning domain (e.g. `media`, `course-import`, `onboarding-bootstrap`). */
    domain: varchar({ length: 64 }).notNull(),
    /** Domain run id (e.g. `media_job.id`). */
    runId: uuid('run_id').notNull(),
    /** Stable key for this step (e.g. `probe-metadata`). */
    stepKey: varchar('step_key', { length: 96 }).notNull(),
    status: jobStatus().default('queued').notNull(),
    /** Hash of inputs to detect changed inputs across retries. */
    inputHash: text('input_hash'),
    /** Provider id (whisper job id, ffmpeg run id, etc.) for de-dup. */
    providerId: text('provider_id'),
    result: jsonb().$type<Record<string, unknown> | null>(),
    error: jsonb().$type<{ code: string; message: string; details?: unknown } | null>(),
    attempt: integer().default(0).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }),
    finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('job_step_run_step_unique').on(table.domain, table.runId, table.stepKey),
    index('idx_job_step_run').on(table.domain, table.runId)
  ]
);

/**
 * Whisper-derived transcript + captions artifact for an uploaded video asset.
 * One row per asset (re-transcribe replaces via upsert on asset_id).
 */
export const mediaTranscript = pgTable(
  'media_transcript',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    assetId: uuid('asset_id').notNull(),
    mediaJobId: uuid('media_job_id'),
    language: varchar({ length: 8 }).notNull(),
    provider: varchar({ length: 32 }).default('openai').notNull(),
    model: varchar({ length: 64 }).default('whisper-1').notNull(),
    text: text().notNull(),
    segments: jsonb().$type<{ start: number; end: number; text: string }[]>().notNull(),
    vttStorageKey: text('vtt_storage_key').notNull(),
    vttBucket: text('vtt_bucket').notNull(),
    durationSeconds: integer('duration_seconds'),
    costCents: integer('cost_cents').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'media_transcript_organization_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.assetId],
      foreignColumns: [asset.id],
      name: 'media_transcript_asset_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.mediaJobId],
      foreignColumns: [mediaJob.id],
      name: 'media_transcript_media_job_id_fkey'
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    unique('media_transcript_asset_id_unique').on(table.assetId),
    index('idx_media_transcript_asset').on(table.assetId)
  ]
);

/**
 * `youtube_caption` — platform-wide caption store for YouTube videos.
 * One row per video + language. Shared across orgs so the provider is only
 * hit once per unique YouTube video. Unavailable rows (`status: 'unavailable'`)
 * with an `expiresAt` TTL prevent hammering the provider for videos without captions.
 */
export const youtubeCaption = pgTable(
  'youtube_caption',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    youtubeVideoId: varchar('youtube_video_id', { length: 11 }).notNull(),
    language: varchar({ length: 8 }).notNull(),
    /** `ready` = captions stored, `unavailable` = no captions / private / disabled, `failed` = provider error */
    status: varchar({ length: 16 }).notNull().default('ready'),
    unavailableReason: varchar('unavailable_reason', { length: 32 }),
    /** YouTube ASR (auto-generated) vs creator-uploaded captions */
    isGenerated: boolean('is_generated').default(false).notNull(),
    text: text(),
    segments: jsonb().$type<{ start: number; end: number; text: string }[]>(),
    provider: varchar({ length: 32 }).notNull().default('supadata'),
    /** Hash of provider payload for change detection */
    sourceHash: text('source_hash'),
    costCents: integer('cost_cents').default(0).notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true, mode: 'string' }).notNull(),
    /** Optional TTL — null for `ready` rows (keep indefinitely), set for unavailable entries (~24h) */
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('youtube_caption_video_lang_unique').on(table.youtubeVideoId, table.language),
    index('idx_youtube_caption_video_id').on(table.youtubeVideoId)
  ]
);

/**
 * `dead_letter_job` — terminal failure record after BullMQ exhausts attempts
 * or a domain explicitly dead-letters a run. Drives the admin retry/replay UI
 * and Tinybird/Slack alerting.
 */
export const deadLetterJob = pgTable(
  'dead_letter_job',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id'),
    domain: varchar({ length: 64 }).notNull(),
    runId: uuid('run_id'),
    queueName: varchar('queue_name', { length: 64 }).notNull(),
    jobName: varchar('job_name', { length: 96 }).notNull(),
    /** Original BullMQ job id. */
    bullmqJobId: text('bullmq_job_id'),
    payload: jsonb().$type<Record<string, unknown>>(),
    error: jsonb().$type<{ code: string; message: string; stack?: string }>(),
    attempts: integer().default(0).notNull(),
    /** Optional pointer to a replay job once an operator retries. */
    replayedAt: timestamp('replayed_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('idx_dead_letter_job_domain_created').on(table.domain, table.createdAt),
    index('idx_dead_letter_job_org_created').on(table.organizationId, table.createdAt)
  ]
);

export const contentReportTargetType = pgEnum('CONTENT_REPORT_TARGET_TYPE', [
  'course_newsfeed_post',
  'course_newsfeed_comment',
  'cohort_newsfeed_post',
  'cohort_newsfeed_comment',
  'community_question',
  'community_answer',
  'lesson_comment',
  'profile'
]);

export const contentReportReason = pgEnum('CONTENT_REPORT_REASON', [
  'spam',
  'harassment',
  'hate_speech',
  'sexual_content',
  'violence',
  'misinformation',
  'privacy',
  'other'
]);

export const contentReportStatus = pgEnum('CONTENT_REPORT_STATUS', ['open', 'in_review', 'actioned', 'dismissed']);

export const contentReportResolutionCode = pgEnum('CONTENT_REPORT_RESOLUTION_CODE', [
  'removed',
  'warned',
  'restricted',
  'no_action',
  'duplicate'
]);

/**
 * `content_report` — user-submitted flags of UGC for platform review.
 * Email alerts notify ops; this row is the source of truth, including a
 * snapshot of the reported content so evidence survives hard-deletes.
 */
export const contentReport = pgTable(
  'content_report',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    reporterId: uuid('reporter_id'),
    targetType: contentReportTargetType('target_type').notNull(),
    targetId: text('target_id').notNull(),
    targetAuthorId: uuid('target_author_id'),
    reason: contentReportReason().notNull(),
    details: text(),
    status: contentReportStatus().default('open').notNull(),
    priority: integer().default(2).notNull(),
    contentSnapshot: jsonb('content_snapshot')
      .$type<{
        text: string;
        title?: string | null;
        authorId: string | null;
        authorName: string | null;
        surface: string;
        url?: string | null;
        capturedAt: string;
      }>()
      .notNull(),
    assignedTo: uuid('assigned_to'),
    resolutionCode: contentReportResolutionCode('resolution_code'),
    resolutionNote: text('resolution_note'),
    reviewedBy: uuid('reviewed_by'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'content_report_organization_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.reporterId],
      foreignColumns: [profile.id],
      name: 'content_report_reporter_id_fkey'
    }).onDelete('set null'),
    foreignKey({
      columns: [table.targetAuthorId],
      foreignColumns: [profile.id],
      name: 'content_report_target_author_id_fkey'
    }).onDelete('set null'),
    foreignKey({
      columns: [table.assignedTo],
      foreignColumns: [profile.id],
      name: 'content_report_assigned_to_fkey'
    }).onDelete('set null'),
    foreignKey({
      columns: [table.reviewedBy],
      foreignColumns: [profile.id],
      name: 'content_report_reviewed_by_fkey'
    }).onDelete('set null'),
    index('idx_content_report_status_priority_created').on(table.status, table.priority, table.createdAt),
    index('idx_content_report_org_created').on(table.organizationId, table.createdAt),
    index('idx_content_report_target').on(table.targetType, table.targetId),
    uniqueIndex('content_report_reporter_target_open_unique')
      .on(table.organizationId, table.reporterId, table.targetType, table.targetId)
      .where(sql`${table.reporterId} IS NOT NULL AND ${table.status} IN ('open', 'in_review')`)
  ]
);

export const liveSessionReminderStatus = pgEnum('LIVE_SESSION_REMINDER_STATUS', [
  ...LIVE_SESSION_REMINDER_STATUS_VALUES
]);

/**
 * `live_session_reminder_delivery` — one reminder email per (live lesson × student × offset). The reminder scan
 * owns pending/skipped transitions; the email worker owns sent/failed.
 */
export const liveSessionReminderDelivery = pgTable(
  'live_session_reminder_delivery',
  {
    id: uuid()
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id').notNull(),
    courseId: uuid('course_id').notNull(),
    lessonId: uuid('lesson_id').notNull(),
    profileId: uuid('profile_id').notNull(),
    offsetMinutes: integer('offset_minutes').notNull(),
    lessonAt: timestamp('lesson_at', { withTimezone: true, mode: 'string' }).notNull(),
    status: liveSessionReminderStatus().default('pending').notNull(),
    skipReason: varchar('skip_reason', { length: 64 }).$type<TLiveSessionReminderSkipReason>(),
    bullmqJobId: text('bullmq_job_id'),
    providerId: text('provider_id'),
    lastError: text('last_error'),
    attemptCount: integer('attempt_count').default(0).notNull(),
    queuedAt: timestamp('queued_at', { withTimezone: true, mode: 'string' }),
    sentAt: timestamp('sent_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [organization.id],
      name: 'live_session_reminder_delivery_organization_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.courseId],
      foreignColumns: [course.id],
      name: 'live_session_reminder_delivery_course_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.lessonId],
      foreignColumns: [lesson.id],
      name: 'live_session_reminder_delivery_lesson_id_fkey'
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.profileId],
      foreignColumns: [profile.id],
      name: 'live_session_reminder_delivery_profile_id_fkey'
    }).onDelete('cascade'),
    uniqueIndex('live_session_reminder_delivery_lesson_profile_offset_unique').on(
      table.lessonId,
      table.profileId,
      table.offsetMinutes
    ),
    index('idx_live_session_reminder_delivery_organization_id').on(table.organizationId),
    index('idx_live_session_reminder_delivery_course_lesson_at').on(table.courseId, table.lessonAt),
    index('idx_live_session_reminder_delivery_profile_id').on(table.profileId),
    index('idx_live_session_reminder_delivery_status_lesson_at').on(table.status, table.lessonAt)
  ]
);

export const webhookDeliveryStatus = pgEnum('WEBHOOK_DELIVERY_STATUS', ['PENDING', 'SUCCESS', 'FAILED', 'GAVE_UP']);

export const webhookEndpoint = pgTable(
  'webhook_endpoint',
  {
    id: uuid('id')
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    payloadUrl: text('payload_url').notNull(),
    secretCiphertext: text('secret_ciphertext'),
    secretLast4: varchar('secret_last4', { length: 4 }),
    verifySsl: boolean('verify_ssl').default(true).notNull(),
    eventMode: varchar('event_mode', { length: 16 }).default('selected').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    consecutiveFailures: integer('consecutive_failures').default(0).notNull(),
    autoDisabledAt: timestamp('auto_disabled_at', { withTimezone: true, mode: 'string' }),
    lastDeliveryStatus: webhookDeliveryStatus('last_delivery_status'),
    lastDeliveryAt: timestamp('last_delivery_at', { withTimezone: true, mode: 'string' }),
    createdByProfileId: uuid('created_by_profile_id').references(() => profile.id, { onDelete: 'set null' }),
    updatedByProfileId: uuid('updated_by_profile_id').references(() => profile.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [index('idx_webhook_endpoint_org_id').on(table.organizationId)]
);

export const webhookSubscription = pgTable(
  'webhook_subscription',
  {
    id: uuid('id')
      .default(sql`gen_random_uuid()`)
      .primaryKey()
      .notNull(),
    webhookId: uuid('webhook_id')
      .notNull()
      .references(() => webhookEndpoint.id, { onDelete: 'cascade' }),
    eventType: varchar('event_type', { length: 64 }).notNull()
  },
  (table) => [
    unique('webhook_subscription_webhook_event_key').on(table.webhookId, table.eventType),
    index('idx_webhook_subscription_event_type').on(table.eventType)
  ]
);

export const webhookEvent = pgTable(
  'webhook_event',
  {
    id: text('id').primaryKey().notNull(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    payload: jsonb('payload').notNull().$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('idx_webhook_event_created_at').on(table.createdAt),
    index('idx_webhook_event_org_created_at').on(table.organizationId, table.createdAt)
  ]
);

export const webhookDelivery = pgTable(
  'webhook_delivery',
  {
    id: text('id').primaryKey().notNull(),
    webhookId: uuid('webhook_id')
      .notNull()
      .references(() => webhookEndpoint.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => webhookEvent.id, { onDelete: 'cascade' }),
    attempt: integer('attempt').default(0).notNull(),
    status: webhookDeliveryStatus('status').default('PENDING').notNull(),
    isTest: boolean('is_test').default(false).notNull(),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true, mode: 'string' }),
    requestHeaders: jsonb('request_headers').$type<Record<string, string>>(),
    responseStatus: integer('response_status'),
    responseBody: text('response_body'),
    errorMessage: text('error_message'),
    durationMs: integer('duration_ms'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('idx_webhook_delivery_webhook_created_at').on(table.webhookId, table.createdAt),
    index('idx_webhook_delivery_status_next_attempt').on(table.status, table.nextAttemptAt),
    index('idx_webhook_delivery_event_id').on(table.eventId)
  ]
);

export const practiceScenario = pgTable(
  'practice_scenario',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    title: text().notNull(),
    summary: text().notNull().default(''),
    topic: text().notNull().default(''),
    difficulty: varchar({ length: 10 }).notNull().default('MEDIUM'),
    customerName: text('customer_name').notNull(),
    persona: text().notNull(),
    hiddenContext: text('hidden_context').notNull().default(''),
    objective: text().notNull().default(''),
    tip: text().notNull().default(''),
    openingLine: text('opening_line').notNull().default(''),
    evaluationCriteria: text('evaluation_criteria').notNull().default(''),
    voiceId: varchar('voice_id', { length: 64 }),
    isPublished: boolean('is_published').notNull().default(true),
    createdBy: uuid('created_by').references(() => profile.id),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    index('practice_scenario_org_idx').on(table.organizationId, table.deletedAt),
    check('practice_scenario_difficulty_check', sql`${table.difficulty} IN ('EASY','MEDIUM','HARD')`),
    check('practice_scenario_title_check', sql`btrim(${table.title}) <> ''`)
  ]
);

export const practiceCall = pgTable(
  'practice_call',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    scenarioId: uuid('scenario_id')
      .notNull()
      .references(() => practiceScenario.id),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id),
    status: varchar({ length: 10 }).notNull().default('ACTIVE'),
    transcript: jsonb()
      .$type<TPracticeTurn[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    score: integer(),
    passed: boolean(),
    feedback: jsonb().$type<TPracticeFeedback>(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true, mode: 'string' }),
    durationSeconds: integer('duration_seconds'),
    recordingKey: text('recording_key'),
    recordingContentType: varchar('recording_content_type', { length: 100 }),
    recordingDeletedAt: timestamp('recording_deleted_at', { withTimezone: true, mode: 'string' }),
    reviewScore: integer('review_score'),
    reviewComment: text('review_comment').notNull().default(''),
    reviewedBy: uuid('reviewed_by').references(() => profile.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    index('practice_call_profile_idx').on(table.organizationId, table.profileId, table.startedAt),
    index('practice_call_scenario_idx').on(table.scenarioId),
    check('practice_call_status_check', sql`${table.status} IN ('ACTIVE','ENDED')`),
    check('practice_call_score_check', sql`${table.score} IS NULL OR ${table.score} BETWEEN 0 AND 100`),
    check(
      'practice_call_review_score_check',
      sql`${table.reviewScore} IS NULL OR ${table.reviewScore} BETWEEN 0 AND 100`
    )
  ]
);

export const skillCategory = pgTable(
  'skill_category',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    order: integer().notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex('skill_category_org_name_unique').on(table.organizationId, sql`lower(${table.name})`),
    check('skill_category_name_check', sql`btrim(${table.name}) <> ''`)
  ]
);

export const skill = pgTable(
  'skill',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    name: text().notNull(),
    categoryId: uuid('category_id').references(() => skillCategory.id, { onDelete: 'set null' }),
    icon: varchar({ length: 40 }).notNull().default(''),
    description: text().notNull().default(''),
    levelDescriptors: jsonb('level_descriptors')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    status: varchar({ length: 10 }).notNull().default('ACTIVE'),
    createdBy: uuid('created_by').references(() => profile.id),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('skill_org_idx').on(table.organizationId, table.status),
    uniqueIndex('skill_org_name_unique').on(table.organizationId, sql`lower(${table.name})`),
    index('skill_category_idx')
      .on(table.categoryId)
      .where(sql`${table.categoryId} is not null`),
    check('skill_status_check', sql`${table.status} IN ('ACTIVE','ARCHIVED')`),
    check('skill_name_check', sql`btrim(${table.name}) <> ''`)
  ]
);

export const jobRole = pgTable(
  'job_role',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    name: text().notNull(),
    description: text().notNull().default(''),
    imageUrl: text('image_url').notNull().default(''),
    salaryMin: integer('salary_min'),
    salaryMax: integer('salary_max'),
    jdFileKey: text('jd_file_key').notNull().default(''),
    jdFileName: text('jd_file_name').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex('job_role_org_name_unique').on(table.organizationId, sql`lower(${table.name})`),
    check('job_role_name_check', sql`btrim(${table.name}) <> ''`)
  ]
);

export const jobRoleSkill = pgTable(
  'job_role_skill',
  {
    jobRoleId: uuid('job_role_id')
      .notNull()
      .references(() => jobRole.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skill.id, { onDelete: 'cascade' }),
    targetLevel: integer('target_level').notNull(),
    isCore: boolean('is_core').notNull().default(true)
  },
  (table) => [
    primaryKey({ columns: [table.jobRoleId, table.skillId] }),
    check('job_role_skill_level_check', sql`${table.targetLevel} BETWEEN 1 AND 4`)
  ]
);

export const courseSkill = pgTable(
  'course_skill',
  {
    courseId: uuid('course_id')
      .notNull()
      .references(() => course.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skill.id, { onDelete: 'cascade' }),
    level: integer().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.courseId, table.skillId] }),
    index('course_skill_skill_idx').on(table.skillId),
    check('course_skill_level_check', sql`${table.level} BETWEEN 1 AND 4`)
  ]
);

export const practiceScenarioSkill = pgTable(
  'practice_scenario_skill',
  {
    scenarioId: uuid('scenario_id')
      .notNull()
      .references(() => practiceScenario.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skill.id, { onDelete: 'cascade' })
  },
  (table) => [
    primaryKey({ columns: [table.scenarioId, table.skillId] }),
    index('practice_scenario_skill_skill_idx').on(table.skillId)
  ]
);

export const skillExercise = pgTable(
  'skill_exercise',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skill.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    description: text().notNull().default(''),
    level: integer().notNull().default(1),
    passPercent: integer('pass_percent').notNull().default(70),
    questions: jsonb()
      .$type<TSkillExerciseQuestion[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    status: varchar({ length: 10 }).notNull().default('DRAFT'),
    createdBy: uuid('created_by').references(() => profile.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('skill_exercise_skill_idx').on(table.skillId, table.status),
    check('skill_exercise_title_check', sql`btrim(${table.title}) <> ''`),
    check('skill_exercise_level_check', sql`${table.level} BETWEEN 1 AND 4`),
    check('skill_exercise_pass_percent_check', sql`${table.passPercent} BETWEEN 0 AND 100`),
    check('skill_exercise_status_check', sql`${table.status} IN ('DRAFT','PUBLISHED','ARCHIVED')`)
  ]
);

export const skillExerciseAttempt = pgTable(
  'skill_exercise_attempt',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    skillExerciseId: uuid('skill_exercise_id')
      .notNull()
      .references(() => skillExercise.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    answers: jsonb()
      .$type<TSkillExerciseAnswers>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    feedback: jsonb()
      .$type<TSkillExerciseFeedback>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    score: integer(),
    passed: boolean(),
    status: varchar({ length: 10 }).notNull().default('GRADING'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    gradedAt: timestamp('graded_at', { withTimezone: true, mode: 'string' })
  },
  (table) => [
    index('skill_exercise_attempt_profile_idx').on(table.profileId, table.skillExerciseId, table.createdAt),
    check('skill_exercise_attempt_score_check', sql`${table.score} IS NULL OR ${table.score} BETWEEN 0 AND 100`),
    check('skill_exercise_attempt_status_check', sql`${table.status} IN ('GRADING','GRADED','FAILED')`)
  ]
);

export const skillRating = pgTable(
  'skill_rating',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skill.id, { onDelete: 'cascade' }),
    level: integer().notNull(),
    source: varchar({ length: 10 }).notNull(),
    ratedBy: uuid('rated_by').references(() => profile.id),
    practiceCallId: uuid('practice_call_id').references(() => practiceCall.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id').references(() => course.id, { onDelete: 'cascade' }),
    skillExerciseAttemptId: uuid('skill_exercise_attempt_id').references(() => skillExerciseAttempt.id, {
      onDelete: 'cascade'
    }),
    comment: text().notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('skill_rating_profile_idx').on(table.organizationId, table.profileId, table.skillId, table.createdAt),
    index('skill_rating_call_idx').on(table.practiceCallId),
    index('skill_rating_course_idx')
      .on(table.courseId)
      .where(sql`${table.courseId} is not null`),
    check('skill_rating_level_check', sql`${table.level} BETWEEN 1 AND 4`),
    check(
      'skill_rating_source_check',
      sql`${table.source} IN ('REVIEW','PRACTICE','MANAGER','EXERCISE','COURSE','SELF')`
    )
  ]
);

export const jobPosting = pgTable(
  'job_posting',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    jobRoleId: uuid('job_role_id')
      .notNull()
      .references(() => jobRole.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    description: text().notNull().default(''),
    department: text().notNull().default(''),
    location: text().notNull().default(''),
    employmentType: varchar('employment_type', { length: 12 }).notNull().default('FULL_TIME'),
    openings: integer().notNull().default(1),
    closesAt: date('closes_at'),
    status: varchar({ length: 10 }).notNull().default('DRAFT'),
    publishedAt: timestamp('published_at', { withTimezone: true, mode: 'string' }),
    createdBy: uuid('created_by').references(() => profile.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('job_posting_org_idx').on(table.organizationId, table.status),
    check('job_posting_title_check', sql`btrim(${table.title}) <> ''`),
    check('job_posting_openings_check', sql`${table.openings} >= 1`),
    check(
      'job_posting_employment_type_check',
      sql`${table.employmentType} IN ('FULL_TIME','PART_TIME','CONTRACT','INTERNSHIP')`
    ),
    check('job_posting_status_check', sql`${table.status} IN ('DRAFT','OPEN','CLOSED')`)
  ]
);

export const jobApplication = pgTable(
  'job_application',
  {
    id: uuid().defaultRandom().primaryKey(),
    postingId: uuid('posting_id')
      .notNull()
      .references(() => jobPosting.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    note: text().notNull().default(''),
    status: varchar({ length: 10 }).notNull().default('SUBMITTED'),
    reviewedBy: uuid('reviewed_by').references(() => profile.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex('job_application_posting_profile_unique').on(table.postingId, table.profileId),
    index('job_application_profile_idx').on(table.profileId),
    check(
      'job_application_status_check',
      sql`${table.status} IN ('SUBMITTED','REVIEWING','ACCEPTED','REJECTED','WITHDRAWN')`
    )
  ]
);

export const practiceAssignment = pgTable(
  'practice_assignment',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id),
    scenarioId: uuid('scenario_id')
      .notNull()
      .references(() => practiceScenario.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id),
    assignedBy: uuid('assigned_by').references(() => profile.id),
    note: text().notNull().default(''),
    dueDate: date('due_date'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'string' }),
    completedCallId: uuid('completed_call_id').references(() => practiceCall.id, { onDelete: 'set null' })
  },
  (table) => [
    uniqueIndex('practice_assignment_open_unique')
      .on(table.scenarioId, table.profileId)
      .where(sql`${table.completedAt} IS NULL`),
    index('practice_assignment_profile_idx').on(table.organizationId, table.profileId, table.completedAt)
  ]
);

export const lessonVideoQuestion = pgTable(
  'lesson_video_question',
  {
    id: uuid().defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lesson.id, { onDelete: 'cascade' }),
    assetId: text('asset_id').notNull(),
    atSeconds: integer('at_seconds').notNull(),
    prompt: text().notNull(),
    options: jsonb()
      .$type<TLessonVideoQuestionOption[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    explanation: text().notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('lesson_video_question_lesson_idx').on(table.lessonId, table.assetId, table.atSeconds),
    check('lesson_video_question_at_check', sql`${table.atSeconds} >= 0`),
    check('lesson_video_question_prompt_check', sql`btrim(${table.prompt}) <> ''`)
  ]
);

export const lessonVideoQuestionResponse = pgTable(
  'lesson_video_question_response',
  {
    questionId: uuid('question_id')
      .notNull()
      .references(() => lessonVideoQuestion.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    attempts: integer().notNull().default(0),
    passedAt: timestamp('passed_at', { withTimezone: true, mode: 'string' }),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [primaryKey({ columns: [table.questionId, table.profileId] })]
);

export const onboardingPath = pgTable(
  'onboarding_path',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    description: text().notNull().default(''),
    jobRoleId: uuid('job_role_id').references(() => jobRole.id, { onDelete: 'set null' }),
    targetDays: integer('target_days'),
    status: varchar({ length: 10 }).notNull().default('DRAFT'),
    /** ONBOARDING readies a new hire for a role; DEVELOPMENT grows anyone already in one. */
    kind: varchar({ length: 12 }).notNull().default('ONBOARDING'),
    /** Whether any employee may find the active path and join it themselves. */
    isOpen: boolean('is_open').notNull().default(false),
    createdBy: uuid('created_by').references(() => profile.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    index('onboarding_path_org_idx').on(table.organizationId, table.status),
    index('onboarding_path_open_idx')
      .on(table.organizationId)
      .where(sql`${table.isOpen} AND ${table.status} = 'ACTIVE'`),
    check('onboarding_path_title_check', sql`btrim(${table.title}) <> ''`),
    check('onboarding_path_status_check', sql`${table.status} IN ('DRAFT','ACTIVE','ARCHIVED')`),
    check('onboarding_path_kind_check', sql`${table.kind} IN ('ONBOARDING','DEVELOPMENT')`),
    check(
      'onboarding_path_target_days_check',
      sql`${table.targetDays} IS NULL OR ${table.targetDays} BETWEEN 1 AND 365`
    )
  ]
);

export const onboardingPathStage = pgTable(
  'onboarding_path_stage',
  {
    id: uuid().defaultRandom().primaryKey(),
    pathId: uuid('path_id')
      .notNull()
      .references(() => onboardingPath.id, { onDelete: 'cascade' }),
    kind: varchar({ length: 10 }).notNull(),
    title: text().notNull().default(''),
    description: text().notNull().default(''),
    position: integer().notNull()
  },
  (table) => [
    index('onboarding_path_stage_path_idx').on(table.pathId, table.position),
    check('onboarding_path_stage_kind_check', sql`${table.kind} IN ('CULTURE','INDUSTRY','PROJECT','STEP')`)
  ]
);

export const onboardingPathItem = pgTable(
  'onboarding_path_item',
  {
    id: uuid().defaultRandom().primaryKey(),
    stageId: uuid('stage_id')
      .notNull()
      .references(() => onboardingPathStage.id, { onDelete: 'cascade' }),
    kind: varchar({ length: 10 }).notNull(),
    courseId: uuid('course_id').references(() => course.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id').references(() => skill.id, { onDelete: 'cascade' }),
    targetLevel: integer('target_level'),
    isRequired: boolean('is_required').notNull().default(true),
    position: integer().notNull()
  },
  (table) => [
    index('onboarding_path_item_stage_idx').on(table.stageId, table.position),
    index('onboarding_path_item_course_idx')
      .on(table.courseId)
      .where(sql`${table.courseId} IS NOT NULL`),
    check(
      'onboarding_path_item_kind_check',
      sql`(${table.kind} = 'COURSE' AND ${table.courseId} IS NOT NULL AND ${table.skillId} IS NULL AND ${table.targetLevel} IS NULL) OR (${table.kind} = 'SKILL' AND ${table.skillId} IS NOT NULL AND ${table.courseId} IS NULL AND ${table.targetLevel} BETWEEN 1 AND 4)`
    )
  ]
);

export const onboardingPathMember = pgTable(
  'onboarding_path_member',
  {
    pathId: uuid('path_id')
      .notNull()
      .references(() => onboardingPath.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employee.id, { onDelete: 'cascade' }),
    assignedBy: uuid('assigned_by').references(() => profile.id, { onDelete: 'set null' }),
    /** ASSIGNED by HR or L&D, or SELF when the employee joined an open path. */
    source: varchar({ length: 8 }).notNull().default('ASSIGNED'),
    dueDate: date('due_date'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.pathId, table.employeeId] }),
    index('onboarding_path_member_employee_idx').on(table.employeeId),
    check('onboarding_path_member_source_check', sql`${table.source} IN ('ASSIGNED','SELF')`)
  ]
);

export const officeEventOutbox = pgTable(
  'office_event_outbox',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    schemaVersion: integer('schema_version').notNull().default(1),
    sourceType: varchar('source_type', { length: 32 }).notNull(),
    sourceId: text('source_id').notNull(),
    /** One learning fact is recorded once, however many times its source row is written. */
    dedupeKey: text('dedupe_key').notNull(),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    status: varchar({ length: 10 }).notNull().default('PENDING'),
    attempts: integer().notNull().default(0),
    lastError: text('last_error'),
    result: jsonb().$type<Record<string, unknown>>(),
    processedAt: timestamp('processed_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_event_outbox_dedupe_key').on(table.dedupeKey),
    index('office_event_outbox_status_idx').on(table.status, table.createdAt),
    check('office_event_outbox_status_check', sql`${table.status} IN ('PENDING','PROCESSED','SKIPPED','FAILED')`)
  ]
);

export const officeProfile = pgTable(
  'office_profile',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    totalXp: integer('total_xp').notNull().default(0),
    level: integer().notNull().default(1),
    coinBalance: integer('coin_balance').notNull().default(0),
    curveVersion: integer('curve_version').notNull().default(1),
    /** The highest level whose level-up the person has already been shown. */
    celebratedLevel: integer('celebrated_level').notNull().default(1),
    viewMode: varchar('view_mode', { length: 10 }).notNull().default('office'),
    /** Whether the person's learning moments appear in the office feed. */
    shareActivity: boolean('share_activity').notNull().default(true),
    /** Streak freezes bought with Coin and not used yet. */
    streakFreezes: integer('streak_freezes').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_profile_org_profile_key').on(table.organizationId, table.profileId),
    check('office_profile_xp_check', sql`${table.totalXp} >= 0`),
    check('office_profile_level_check', sql`${table.level} >= 1`),
    check('office_profile_coin_check', sql`${table.coinBalance} >= 0`),
    check('office_profile_view_mode_check', sql`${table.viewMode} IN ('office','classic')`),
    check('office_profile_streak_freezes_check', sql`${table.streakFreezes} >= 0`)
  ]
);

export const officeXpEvent = pgTable(
  'office_xp_event',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    rule: varchar({ length: 48 }).notNull(),
    sourceType: varchar('source_type', { length: 32 }).notNull(),
    sourceId: text('source_id').notNull(),
    awardKey: text('award_key').notNull(),
    xp: integer().notNull(),
    ruleVersion: integer('rule_version').notNull(),
    outboxEventId: uuid('outbox_event_id').references(() => officeEventOutbox.id, { onDelete: 'set null' }),
    businessDay: date('business_day').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_xp_event_award_key').on(table.organizationId, table.profileId, table.awardKey),
    index('office_xp_event_profile_created_idx').on(table.organizationId, table.profileId, table.createdAt),
    index('office_xp_event_profile_day_idx').on(table.organizationId, table.profileId, table.businessDay, table.rule),
    check('office_xp_event_xp_check', sql`${table.xp} > 0`)
  ]
);

export const officeCoinTransaction = pgTable(
  'office_coin_transaction',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    amount: integer().notNull(),
    kind: varchar({ length: 16 }).notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    referenceType: varchar('reference_type', { length: 32 }).notNull(),
    referenceId: text('reference_id').notNull(),
    ruleVersion: integer('rule_version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_coin_transaction_idempotency_key').on(table.organizationId, table.profileId, table.idempotencyKey),
    index('office_coin_transaction_profile_created_idx').on(table.organizationId, table.profileId, table.createdAt),
    check('office_coin_transaction_amount_check', sql`${table.amount} <> 0`),
    check(
      'office_coin_transaction_kind_check',
      sql`${table.kind} IN ('EARN','LEVEL_UP','PURCHASE','CORRECTION','STREAK_FREEZE')`
    )
  ]
);

export const officeItem = pgTable(
  'office_item',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    key: varchar({ length: 64 }).notNull(),
    category: varchar({ length: 24 }).notNull(),
    rarity: varchar({ length: 16 }).notNull(),
    collection: varchar({ length: 48 }).notNull(),
    priceCoin: integer('price_coin'),
    levelRequired: integer('level_required').notNull().default(1),
    grantedAtLevel: integer('granted_at_level'),
    zone: varchar({ length: 10 }).notNull(),
    footprintWidth: integer('footprint_width').notNull().default(1),
    footprintDepth: integer('footprint_depth').notNull().default(1),
    variants: jsonb()
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    assetKey: varchar('asset_key', { length: 64 }).notNull(),
    assetLicense: varchar('asset_license', { length: 64 }).notNull(),
    isPublished: boolean('is_published').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_item_org_key').on(table.organizationId, table.key),
    check('office_item_price_check', sql`${table.priceCoin} IS NULL OR ${table.priceCoin} > 0`),
    check('office_item_zone_check', sql`${table.zone} IN ('desk','wall','floor')`),
    check('office_item_footprint_check', sql`${table.footprintWidth} >= 1 AND ${table.footprintDepth} >= 1`)
  ]
);

export const officePurchase = pgTable(
  'office_purchase',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => officeItem.id),
    priceCoin: integer('price_coin').notNull(),
    idempotencyKey: uuid('idempotency_key').notNull(),
    coinTransactionId: uuid('coin_transaction_id')
      .notNull()
      .references(() => officeCoinTransaction.id),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_purchase_idempotency_key').on(table.organizationId, table.profileId, table.idempotencyKey),
    check('office_purchase_price_check', sql`${table.priceCoin} > 0`)
  ]
);

export const officeInventory = pgTable(
  'office_inventory',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => officeItem.id),
    acquiredVia: varchar('acquired_via', { length: 16 }).notNull(),
    purchaseId: uuid('purchase_id').references(() => officePurchase.id),
    isNew: boolean('is_new').notNull().default(true),
    acquiredAt: timestamp('acquired_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_inventory_owner_item_key').on(table.organizationId, table.profileId, table.itemId),
    check(
      'office_inventory_acquired_via_check',
      sql`${table.acquiredVia} IN ('PURCHASE','LEVEL_REWARD','SKILL_REWARD','GRANT')`
    )
  ]
);

/** A skill item earned by a person for one skill, granted once and never taken back. */
export const officeSkillAward = pgTable(
  'office_skill_award',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skill.id, { onDelete: 'cascade' }),
    itemKey: varchar('item_key', { length: 64 }).notNull(),
    level: integer().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_skill_award_skill_key').on(table.organizationId, table.profileId, table.skillId),
    check('office_skill_award_level_check', sql`${table.level} BETWEEN 1 AND 4`)
  ]
);

export const officeWorkspace = pgTable(
  'office_workspace',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    layout: jsonb().$type<OfficeLayout>().notNull(),
    revision: integer().notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [unique('office_workspace_org_profile_key').on(table.organizationId, table.profileId)]
);

export const officeReviewCard = pgTable(
  'office_review_card',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    /** `q:<question id>` for an exercise question, `ai:<set id>:<n>` for a question AI wrote for a lesson. */
    itemKey: varchar('item_key', { length: 80 }).notNull(),
    questionId: bigint('question_id', { mode: 'number' }).references(() => question.id, { onDelete: 'cascade' }),
    box: integer().notNull().default(0),
    dueDay: date('due_day').notNull(),
    correctCount: integer('correct_count').notNull().default(0),
    wrongCount: integer('wrong_count').notNull().default(0),
    lastReviewedAt: timestamp('last_reviewed_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_review_card_owner_item_key').on(table.organizationId, table.profileId, table.itemKey),
    index('office_review_card_due_idx').on(table.organizationId, table.profileId, table.dueDay),
    check('office_review_card_box_check', sql`${table.box} >= 0`)
  ]
);

/** A missed working day a streak freeze covered, so the person's learning streak carried on through it. */
export const officeStreakProtection = pgTable(
  'office_streak_protection',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    businessDay: date('business_day').notNull(),
    source: varchar({ length: 10 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_streak_protection_day_key').on(table.organizationId, table.profileId, table.businessDay),
    check('office_streak_protection_source_check', sql`${table.source} IN ('MONTHLY','PURCHASED')`)
  ]
);

/** Recognition one colleague gives another for a learning moment in the office feed. It pays no EXP or Coin. */
export const officeKudos = pgTable(
  'office_kudos',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    itemKey: varchar('item_key', { length: 80 }).notNull(),
    fromProfileId: uuid('from_profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    toProfileId: uuid('to_profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    emoji: varchar({ length: 16 }).notNull(),
    isSeen: boolean('is_seen').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_kudos_sender_item_key').on(table.organizationId, table.itemKey, table.fromProfileId),
    index('office_kudos_receiver_idx').on(table.organizationId, table.toProfileId, table.isSeen),
    check('office_kudos_not_self_check', sql`${table.fromProfileId} <> ${table.toProfileId}`)
  ]
);

/** Questions AI wrote once for a lesson, shared by everyone in the organization who completed it. */
export const officeReviewAiSet = pgTable(
  'office_review_ai_set',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lesson.id, { onDelete: 'cascade' }),
    status: varchar({ length: 8 }).notNull().default('PENDING'),
    questions: jsonb()
      .$type<{ question: string; options: string[]; correctIndex: number }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    model: text(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_review_ai_set_lesson_key').on(table.organizationId, table.lessonId),
    check('office_review_ai_set_status_check', sql`${table.status} IN ('PENDING','READY','EMPTY','FAILED')`)
  ]
);

export const officeReviewSession = pgTable(
  'office_review_session',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    businessDay: date('business_day').notNull(),
    itemKeys: jsonb('item_keys').$type<string[]>().notNull(),
    answers: jsonb()
      .$type<Record<string, { optionIds: number[]; isCorrect: boolean }>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [unique('office_review_session_day_key').on(table.organizationId, table.profileId, table.businessDay)]
);

export const officeDailyMission = pgTable(
  'office_daily_mission',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    businessDay: date('business_day').notNull(),
    slot: integer().notNull(),
    kind: varchar({ length: 24 }).notNull(),
    targetType: varchar('target_type', { length: 24 }).notNull(),
    targetId: text('target_id'),
    courseId: text('course_id'),
    title: text().notNull(),
    skillName: text('skill_name'),
    estimatedMinutes: integer('estimated_minutes').notNull().default(5),
    status: varchar({ length: 8 }).notNull().default('OPEN'),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('office_daily_mission_slot_key').on(table.organizationId, table.profileId, table.businessDay, table.slot),
    check('office_daily_mission_status_check', sql`${table.status} IN ('OPEN','DONE')`),
    check(
      'office_daily_mission_kind_check',
      sql`${table.kind} IN ('ASSIGNED_PRACTICE','CONTINUE_COURSE','SKILL_PRACTICE','RETRY_CALL','REFRESH_SKILL','FREE_PRACTICE')`
    ),
    check(
      'office_daily_mission_target_check',
      sql`${table.targetType} IN ('lesson','practice_scenario','practice_any')`
    )
  ]
);

/**
 * Something that happened for one person, shown in the bell. Display text is built at read time from the type, the
 * course, the actor and the subject, so it follows renames and the reader's language.
 */
export const notification = pgTable(
  'notification',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    type: varchar({ length: 32 }).$type<NotificationType>().notNull(),
    courseId: uuid('course_id').references(() => course.id, { onDelete: 'cascade' }),
    actorProfileId: uuid('actor_profile_id').references(() => profile.id, { onDelete: 'set null' }),
    /** The exercise, lesson, newsfeed post or path the notification is about; which one depends on the type. */
    subjectId: uuid('subject_id'),
    data: jsonb().$type<NotificationData>().notNull().default({}),
    /** Makes a repeated event (a scan re-run, a retried job) land once per person. */
    dedupeKey: varchar('dedupe_key', { length: 200 }),
    readAt: timestamp('read_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull()
  },
  (table) => [
    unique('notification_profile_dedupe_key').on(table.profileId, table.dedupeKey),
    index('notification_inbox_idx').on(table.organizationId, table.profileId, table.createdAt),
    index('notification_unread_idx')
      .on(table.organizationId, table.profileId)
      .where(sql`${table.readAt} IS NULL`),
    check(
      'notification_type_check',
      sql`${table.type} IN ('COURSE_ASSIGNED','ASSIGNMENT_DUE','RECERTIFICATION_DUE','EXERCISE_PUBLISHED','SUBMISSION_GRADED','SUBMISSION_RECEIVED','COURSE_COMPLETED','NEWSFEED_POST','NEWSFEED_COMMENT','LIVE_SESSION_REMINDER','LIVE_SESSION_UPDATED','PATH_ASSIGNED')`
    )
  ]
);
