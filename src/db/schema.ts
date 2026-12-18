import {
  type AnyPgColumn,
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import type { SpendingFilters } from '@/lib/finance/spending-filters';
import type { StoredStatementEntry } from '@/lib/finance/statement-review';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  googleSub: text('google_sub').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  avatarUrl: text('avatar_url').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    userAgent: text('user_agent').notNull().default(''),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ]
);

export const settings = pgTable(
  'settings',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    currency: text('currency').notNull().default('USD'),
    theme: text('theme').notNull().default('system'), // 'light' | 'dark' | 'system'
    emergencyFundTargetMonths: integer('emergency_fund_target_months').notNull().default(6),
    needsTargetPct: integer('needs_target_pct').notNull().default(50),
    wantsTargetPct: integer('wants_target_pct').notNull().default(30),
    savingsTargetPct: integer('savings_target_pct').notNull().default(20),
    nineRouterBaseUrl: text('nine_router_base_url').notNull().default('http://localhost:20128/v1'),
    nineRouterApiKey: text('nine_router_api_key').notNull().default(''),
    nineRouterModel: text('nine_router_model').notNull().default(''),
    nineRouterFastModel: text('nine_router_fast_model').notNull().default(''),
    nineRouterReasoningModel: text('nine_router_reasoning_model').notNull().default(''),
    nineRouterVisionModel: text('nine_router_vision_model').notNull().default(''),
    onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
    activeProfileId: integer('active_profile_id').notNull().default(1),
    lastSeenVersion: text('last_seen_version').notNull().default(''),
    dailySpendingEnabled: boolean('daily_spending_enabled').notNull().default(true),
    incomeRecognitionMode: text('income_recognition_mode').notNull().default('planned'),
    incomeSurplusBehavior: text('income_surplus_behavior').notNull().default('savings'),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [uniqueIndex('settings_user_id_idx').on(table.userId)]
);

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull().default('#0ea5e9'),
    icon: text('icon').notNull().default('user'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('profiles_user_id_idx').on(table.userId)]
);

export const savedSpendingFilters = pgTable(
  'saved_spending_filters',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    profileId: integer('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    filters: jsonb('filters').$type<SpendingFilters>().notNull(),
  },
  (table) => [index('saved_spending_filters_scope_idx').on(table.userId, table.profileId)]
);

export const accounts = pgTable(
  'accounts',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').notNull(), // 'cash' | 'checking' | 'savings' | 'investment' | 'credit_card'
    balance: bigint('balance', { mode: 'number' }).notNull().default(0),
    currency: text('currency').notNull().default(''),
    creditLimit: bigint('credit_limit', { mode: 'number' }).notNull().default(0),
    statementClosingDay: integer('statement_closing_day'),
    paymentDueDay: integer('payment_due_day'),
    isLiquid: boolean('is_liquid').notNull().default(true),
    institution: text('institution').notNull().default(''),
    profileId: integer('profile_id').notNull().default(1),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('accounts_user_id_idx').on(table.userId)]
);

export const statementReviews = pgTable(
  'statement_reviews',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    month: text('month').notNull(),
    currency: text('currency').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    openingBalance: bigint('opening_balance', { mode: 'number' }).notNull(),
    closingBalance: bigint('closing_balance', { mode: 'number' }).notNull(),
    statementRows: jsonb('statement_rows').$type<StoredStatementEntry[]>().notNull().default([]),
    completedAt: text('completed_at'),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.month] }),
    index('statement_reviews_user_id_idx').on(table.userId),
  ]
);

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').notNull(), // 'expense' | 'income'
    bucket: text('bucket').notNull(), // 'needs' | 'wants' | 'savings' | 'debt' | 'income'
    isFixed: boolean('is_fixed').notNull().default(false),
    monthlyBudget: bigint('monthly_budget', { mode: 'number' }).notNull().default(0),
    rolloverEnabled: boolean('rollover_enabled').notNull().default(false),
    color: text('color').notNull().default('#0ea5e9'),
    icon: text('icon').notNull().default('tag'),
  },
  (table) => [index('categories_user_id_idx').on(table.userId)]
);

export const loans = pgTable(
  'loans',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    lender: text('lender').notNull().default(''),
    loanType: text('loan_type').notNull().default('personal'),
    originalPrincipal: bigint('original_principal', { mode: 'number' }).notNull(),
    currentBalance: bigint('current_balance', { mode: 'number' }).notNull(),
    apr: doublePrecision('apr').notNull().default(0),
    minimumPayment: bigint('minimum_payment', { mode: 'number' }).notNull().default(0),
    dueDay: integer('due_day').notNull().default(15),
    termMonths: integer('term_months').notNull().default(36),
    startDate: text('start_date').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    profileId: integer('profile_id').notNull().default(1),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('loans_user_id_idx').on(table.userId)]
);

export const savingsGoals = pgTable(
  'savings_goals',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    targetAmount: bigint('target_amount', { mode: 'number' }).notNull(),
    currentAmount: bigint('current_amount', { mode: 'number' }).notNull().default(0),
    targetDate: text('target_date'),
    monthlyContribution: bigint('monthly_contribution', { mode: 'number' }).notNull().default(0),
    category: text('category').notNull().default('sinking_fund'),
    priority: integer('priority').notNull().default(1),
    profileId: integer('profile_id').notNull().default(1),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('savings_goals_user_id_idx').on(table.userId)]
);

export const recurringTransactions = pgTable(
  'recurring_transactions',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    type: text('type').notNull(),
    frequency: text('frequency').notNull().default('monthly'),
    dayOfMonth: integer('day_of_month').notNull().default(1),
    dateRule: text('date_rule').notNull().default('fixed_day'),
    businessDayOffset: integer('business_day_offset').notNull().default(2),
    nextDueDate: text('next_due_date').notNull(),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    autoPost: boolean('auto_post').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    profileId: integer('profile_id').notNull().default(1),
    isPrimaryIncome: boolean('is_primary_income').notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('recurring_transactions_user_id_idx').on(table.userId)]
);

export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    type: text('type').notNull(),
    description: text('description').notNull(),
    notes: text('notes').notNull().default(''),
    tags: text('tags').notNull().default('[]'),
    isTaxDeductible: boolean('is_tax_deductible').notNull().default(false),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    toAccountId: integer('to_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    loanId: integer('loan_id').references(() => loans.id, { onDelete: 'set null' }),
    goalId: integer('goal_id').references(() => savingsGoals.id, { onDelete: 'set null' }),
    recurringId: integer('recurring_id').references(() => recurringTransactions.id, {
      onDelete: 'set null',
    }),
    profileId: integer('profile_id').notNull().default(1),
    refundOfTransactionId: integer('refund_of_transaction_id')
      .references((): AnyPgColumn => transactions.id, { onDelete: 'set null' }),
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('transactions_refund_of_idx').on(table.refundOfTransactionId),
    index('transactions_user_date_idx').on(table.userId, table.date),
    index('transactions_user_deleted_idx').on(table.userId, table.deletedAt),
  ]
);

export const transactionSplits = pgTable(
  'transaction_splits',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    note: text('note').notNull().default(''),
  },
  (table) => [
    index('transaction_splits_user_id_idx').on(table.userId),
    index('transaction_splits_tx_id_idx').on(table.transactionId),
  ]
);

export const csvPresets = pgTable(
  'csv_presets',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    dateCol: integer('date_col').notNull().default(0),
    descCol: integer('desc_col').notNull().default(1),
    amountCol: integer('amount_col').notNull().default(2),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('csv_presets_user_id_idx').on(table.userId)]
);

export const fxRates = pgTable(
  'fx_rates',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    currency: text('currency').notNull(),
    rateToBase: doublePrecision('rate_to_base').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.currency] })]
);

export const holdings = pgTable(
  'holdings',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    symbol: text('symbol').notNull(),
    name: text('name').notNull(),
    assetClass: text('asset_class').notNull().default('etf'),
    quantity: doublePrecision('quantity').notNull().default(1),
    costBasis: bigint('cost_basis', { mode: 'number' }).notNull().default(0),
    marketValue: bigint('market_value', { mode: 'number' }).notNull().default(0),
    targetAllocationPct: doublePrecision('target_allocation_pct').notNull().default(0),
    currency: text('currency').notNull().default(''),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('holdings_user_id_idx').on(table.userId)]
);

export const netWorthSnapshots = pgTable(
  'net_worth_snapshots',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    month: text('month').notNull(),
    totalAssets: bigint('total_assets', { mode: 'number' }).notNull(),
    totalLiabilities: bigint('total_liabilities', { mode: 'number' }).notNull(),
    netWorth: bigint('net_worth', { mode: 'number' }).notNull(),
    savingsRatePct: doublePrecision('savings_rate_pct').notNull().default(0),
    monthlyIncome: bigint('monthly_income', { mode: 'number' }).notNull().default(0),
    monthlyExpenses: bigint('monthly_expenses', { mode: 'number' }).notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (table) => [uniqueIndex('net_worth_snapshots_user_month_idx').on(table.userId, table.month)]
);

export const aiReports = pgTable(
  'ai_reports',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    month: text('month').notNull(),
    reportType: text('report_type').notNull().default('monthly_breakdown'),
    model: text('model').notNull().default(''),
    payloadJson: text('payload_json').notNull(),
    responseJson: text('response_json'),
    rawMarkdown: text('raw_markdown').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('ai_reports_user_id_idx').on(table.userId)]
);

export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    task: text('task').notNull(),
    model: text('model').notNull().default(''),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    totalTokens: integer('total_tokens').notNull().default(0),
    latencyMs: integer('latency_ms').notNull().default(0),
    status: text('status').notNull().default('ok'),
    errorMessage: text('error_message').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('ai_usage_logs_user_id_idx').on(table.userId)]
);

export const syncTargets = pgTable(
  'sync_targets',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    targetType: text('target_type').notNull(), // 'google_drive' | 'webdav' | 's3'
    endpointUrl: text('endpoint_url').notNull().default(''),
    bucketOrPath: text('bucket_or_path').notNull().default(''),
    username: text('username').notNull().default(''),
    secret: text('secret').notNull().default(''),
    encryptBackup: boolean('encrypt_backup').notNull().default(true),
    schedule: text('schedule').notNull().default('manual'), // 'manual' | 'daily' | 'weekly'
    lastSyncedAt: text('last_synced_at'),
    lastStatus: text('last_status').notNull().default('never'),
    lastError: text('last_error').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('sync_targets_user_id_idx').on(table.userId)]
);

export const categorizationRules = pgTable(
  'categorization_rules',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pattern: text('pattern').notNull(),
    matchType: text('match_type').notNull().default('contains'),
    txType: text('tx_type').notNull().default('any'),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    tags: text('tags').notNull().default('[]'),
    priority: integer('priority').notNull().default(100),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('categorization_rules_user_id_idx').on(table.userId)]
);

export const ious = pgTable(
  'ious',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    personName: text('person_name').notNull(),
    direction: text('direction').notNull().default('owed_to_me'),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    settledAmount: bigint('settled_amount', { mode: 'number' }).notNull().default(0),
    description: text('description').notNull(),
    dueDate: text('due_date'),
    status: text('status').notNull().default('open'),
    transactionId: integer('transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),
    profileId: integer('profile_id').notNull().default(1),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('ious_user_id_idx').on(table.userId)]
);

export const attachments = pgTable(
  'attachments',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    profileId: integer('profile_id').notNull().default(1),
    transactionId: integer('transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),
    loanId: integer('loan_id').references(() => loans.id, { onDelete: 'set null' }),
    fileName: text('file_name').notNull(),
    storedName: text('stored_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('attachments_user_id_idx').on(table.userId)]
);

export const categoryBudgetOverrides = pgTable(
  'category_budget_overrides',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    profileId: integer('profile_id').notNull().default(1),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    month: text('month').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.profileId, table.categoryId, table.month] }),
  ]
);

export const monthlyPlans = pgTable(
  'monthly_plans',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    profileId: integer('profile_id').notNull().default(1),
    month: text('month').notNull(),
    expectedIncomeOverride: bigint('expected_income_override', { mode: 'number' }),
    bufferMinor: bigint('buffer_minor', { mode: 'number' }).notNull().default(0),
    extraSavingsMinor: bigint('extra_savings_minor', { mode: 'number' }).notNull().default(0),
    extraDebtMinor: bigint('extra_debt_minor', { mode: 'number' }).notNull().default(0),
    plannedLoanInstallmentMinor: bigint('planned_loan_installment_minor', { mode: 'number' })
      .notNull()
      .default(0),
    plannedLoanName: text('planned_loan_name').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('monthly_plans_user_profile_month_idx').on(
      table.userId,
      table.profileId,
      table.month
    ),
  ]
);

export const alertRules = pgTable(
  'alert_rules',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    profileId: integer('profile_id').notNull().default(1),
    ruleType: text('rule_type').notNull(),
    thresholdValue: bigint('threshold_value', { mode: 'number' }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('alert_rules_user_id_idx').on(table.userId)]
);

export const alertDismissals = pgTable(
  'alert_dismissals',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    alertKey: text('alert_key').notNull(),
    dismissedAt: text('dismissed_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.alertKey] })]
);

export const webhookTargets = pgTable(
  'webhook_targets',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    provider: text('provider').notNull(), // 'ntfy' | 'gotify' | 'generic'
    url: text('url').notNull(),
    token: text('token').notNull().default(''),
    isEnabled: boolean('is_enabled').notNull().default(false),
    lastSentAt: text('last_sent_at'),
    lastStatus: text('last_status').notNull().default('never'),
    lastError: text('last_error').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('webhook_targets_user_id_idx').on(table.userId)]
);

export const bugReports = pgTable(
  'bug_reports',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reporterEmail: text('reporter_email').notNull().default(''),
    reporterName: text('reporter_name').notNull().default(''),
    title: text('title').notNull(),
    category: text('category').notNull().default('bug'), // 'bug' | 'ui' | 'performance' | 'feature'
    severity: text('severity').notNull().default('medium'), // 'low' | 'medium' | 'high' | 'critical'
    description: text('description').notNull(),
    pagePath: text('page_path').notNull().default(''),
    appVersion: text('app_version').notNull().default(''),
    viewport: text('viewport').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    screenshotStoredName: text('screenshot_stored_name'),
    screenshotMimeType: text('screenshot_mime_type'),
    screenshotFileName: text('screenshot_file_name'),
    status: text('status').notNull().default('open'), // 'open' | 'in_progress' | 'resolved' | 'closed'
    adminNotes: text('admin_notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_bug_reports_user_id').on(table.userId),
    index('idx_bug_reports_status_created').on(table.status, table.createdAt),
  ]
);

export const featureRequests = pgTable(
  'feature_requests',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    requesterEmail: text('requester_email').notNull().default(''),
    requesterName: text('requester_name').notNull().default(''),
    title: text('title').notNull(),
    area: text('area').notNull().default('general'), // 'budgeting' | 'transactions' | 'analytics' | 'ai_coach' | 'mobile' | 'integrations' | 'general'
    priority: text('priority').notNull().default('nice_to_have'), // 'nice_to_have' | 'important' | 'must_have'
    useCase: text('use_case').notNull(),
    pagePath: text('page_path').notNull().default(''),
    appVersion: text('app_version').notNull().default(''),
    status: text('status').notNull().default('submitted'), // 'submitted' | 'under_review' | 'planned' | 'shipped' | 'declined'
    adminNotes: text('admin_notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_feature_requests_user_id').on(table.userId),
    index('idx_feature_requests_status_created').on(table.status, table.createdAt),
  ]
);
