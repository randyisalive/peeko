import { integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { StoredStatementEntry } from '@/lib/finance/statement-review';

export const settings = sqliteTable('settings', {
  id: integer('id').primaryKey(),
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
  lockEnabled: integer('lock_enabled', { mode: 'boolean' }).notNull().default(false),
  lockHash: text('lock_hash').notNull().default(''),
  lockSecret: text('lock_secret').notNull().default(''),
  onboardingCompleted: integer('onboarding_completed', { mode: 'boolean' }).notNull().default(false),
  activeProfileId: integer('active_profile_id').notNull().default(1),
  updatedAt: text('updated_at').notNull(),
});

export const accounts = sqliteTable('accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'cash' | 'checking' | 'savings' | 'investment' | 'credit_card'
  balance: integer('balance').notNull().default(0),
  currency: text('currency').notNull().default(''),
  creditLimit: integer('credit_limit').notNull().default(0),
  statementClosingDay: integer('statement_closing_day'),
  paymentDueDay: integer('payment_due_day'),
  isLiquid: integer('is_liquid', { mode: 'boolean' }).notNull().default(true),
  institution: text('institution').notNull().default(''),
  profileId: integer('profile_id').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const statementReviews = sqliteTable('statement_reviews', {
  accountId: integer('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  month: text('month').notNull(),
  currency: text('currency').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  openingBalance: integer('opening_balance').notNull(),
  closingBalance: integer('closing_balance').notNull(),
  statementRows: text('statement_rows', { mode: 'json' }).$type<StoredStatementEntry[]>().notNull().default([]),
  completedAt: text('completed_at'),
}, (table) => [primaryKey({ columns: [table.accountId, table.month] })]);

export const categories = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'expense' | 'income'
  bucket: text('bucket').notNull(), // 'needs' | 'wants' | 'savings' | 'debt' | 'income'
  isFixed: integer('is_fixed', { mode: 'boolean' }).notNull().default(false),
  monthlyBudget: integer('monthly_budget').notNull().default(0),
  rolloverEnabled: integer('rollover_enabled', { mode: 'boolean' }).notNull().default(false),
  color: text('color').notNull().default('#0ea5e9'),
  icon: text('icon').notNull().default('tag'),
});

export const loans = sqliteTable('loans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  lender: text('lender').notNull().default(''),
  loanType: text('loan_type').notNull().default('personal'),
  originalPrincipal: integer('original_principal').notNull(),
  currentBalance: integer('current_balance').notNull(),
  apr: real('apr').notNull().default(0),
  minimumPayment: integer('minimum_payment').notNull().default(0),
  dueDay: integer('due_day').notNull().default(15),
  termMonths: integer('term_months').notNull().default(36),
  startDate: text('start_date').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  profileId: integer('profile_id').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const savingsGoals = sqliteTable('savings_goals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  targetAmount: integer('target_amount').notNull(),
  currentAmount: integer('current_amount').notNull().default(0),
  targetDate: text('target_date'),
  monthlyContribution: integer('monthly_contribution').notNull().default(0),
  category: text('category').notNull().default('sinking_fund'),
  priority: integer('priority').notNull().default(1),
  profileId: integer('profile_id').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const recurringTransactions = sqliteTable('recurring_transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  amount: integer('amount').notNull(),
  type: text('type').notNull(),
  frequency: text('frequency').notNull().default('monthly'),
  dayOfMonth: integer('day_of_month').notNull().default(1),
  dateRule: text('date_rule').notNull().default('fixed_day'), // 'fixed_day' | 'working_days_before_month_end' | 'last_day_of_month'
  businessDayOffset: integer('business_day_offset').notNull().default(2),
  nextDueDate: text('next_due_date').notNull(),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  autoPost: integer('auto_post', { mode: 'boolean' }).notNull().default(false),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const transactions = sqliteTable('transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(),
  amount: integer('amount').notNull(),
  type: text('type').notNull(),
  description: text('description').notNull(),
  notes: text('notes').notNull().default(''),
  tags: text('tags').notNull().default('[]'),
  isTaxDeductible: integer('is_tax_deductible', { mode: 'boolean' }).notNull().default(false),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  toAccountId: integer('to_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  loanId: integer('loan_id').references(() => loans.id, { onDelete: 'set null' }),
  goalId: integer('goal_id').references(() => savingsGoals.id, { onDelete: 'set null' }),
  recurringId: integer('recurring_id').references(() => recurringTransactions.id, { onDelete: 'set null' }),
  profileId: integer('profile_id').notNull().default(1),
  createdAt: text('created_at').notNull(),
});

export const transactionSplits = sqliteTable('transaction_splits', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  transactionId: integer('transaction_id')
    .notNull()
    .references(() => transactions.id, { onDelete: 'cascade' }),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  amount: integer('amount').notNull(),
  note: text('note').notNull().default(''),
});

export const csvPresets = sqliteTable('csv_presets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  dateCol: integer('date_col').notNull().default(0),
  descCol: integer('desc_col').notNull().default(1),
  amountCol: integer('amount_col').notNull().default(2),
  createdAt: text('created_at').notNull(),
});

export const fxRates = sqliteTable('fx_rates', {
  currency: text('currency').primaryKey(),
  rateToBase: real('rate_to_base').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const holdings = sqliteTable('holdings', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  symbol: text('symbol').notNull(),
  name: text('name').notNull(),
  assetClass: text('asset_class').notNull().default('etf'),
  quantity: real('quantity').notNull().default(1),
  costBasis: integer('cost_basis').notNull().default(0),
  marketValue: integer('market_value').notNull().default(0),
  targetAllocationPct: real('target_allocation_pct').notNull().default(0),
  currency: text('currency').notNull().default(''),
  updatedAt: text('updated_at').notNull(),
});

export const netWorthSnapshots = sqliteTable('net_worth_snapshots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  month: text('month').notNull().unique(),
  totalAssets: integer('total_assets').notNull(),
  totalLiabilities: integer('total_liabilities').notNull(),
  netWorth: integer('net_worth').notNull(),
  savingsRatePct: real('savings_rate_pct').notNull().default(0),
  monthlyIncome: integer('monthly_income').notNull().default(0),
  monthlyExpenses: integer('monthly_expenses').notNull().default(0),
  createdAt: text('created_at').notNull(),
});

export const aiReports = sqliteTable('ai_reports', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  month: text('month').notNull(),
  reportType: text('report_type').notNull().default('monthly_breakdown'),
  model: text('model').notNull().default(''),
  payloadJson: text('payload_json').notNull(),
  responseJson: text('response_json'),
  rawMarkdown: text('raw_markdown').notNull(),
  createdAt: text('created_at').notNull(),
});

export const aiUsageLogs = sqliteTable('ai_usage_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  task: text('task').notNull(), // 'breakdown' | 'chat' | 'categorize' | 'receipt_ocr'
  model: text('model').notNull().default(''),
  promptTokens: integer('prompt_tokens').notNull().default(0),
  completionTokens: integer('completion_tokens').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  latencyMs: integer('latency_ms').notNull().default(0),
  status: text('status').notNull().default('ok'), // 'ok' | 'error'
  errorMessage: text('error_message').notNull().default(''),
  createdAt: text('created_at').notNull(),
});

export const syncTargets = sqliteTable('sync_targets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  targetType: text('target_type').notNull(), // 'local_folder' | 'webdav' | 's3'
  endpointUrl: text('endpoint_url').notNull().default(''),
  bucketOrPath: text('bucket_or_path').notNull().default(''),
  username: text('username').notNull().default(''),
  secret: text('secret').notNull().default(''),
  encryptBackup: integer('encrypt_backup', { mode: 'boolean' }).notNull().default(true),
  schedule: text('schedule').notNull().default('manual'), // 'manual' | 'daily' | 'weekly'
  lastSyncedAt: text('last_synced_at'),
  lastStatus: text('last_status').notNull().default('never'),
  lastError: text('last_error').notNull().default(''),
  createdAt: text('created_at').notNull(),
});

export const categorizationRules = sqliteTable('categorization_rules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  pattern: text('pattern').notNull(),
  matchType: text('match_type').notNull().default('contains'), // 'contains' | 'starts_with' | 'exact'
  txType: text('tx_type').notNull().default('any'), // 'any' | 'expense' | 'income'
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  tags: text('tags').notNull().default('[]'),
  priority: integer('priority').notNull().default(100),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const profiles = sqliteTable('profiles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  color: text('color').notNull().default('#0ea5e9'),
  icon: text('icon').notNull().default('user'),
  createdAt: text('created_at').notNull(),
});

export const ious = sqliteTable('ious', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  personName: text('person_name').notNull(),
  direction: text('direction').notNull().default('owed_to_me'), // 'owed_to_me' | 'i_owe'
  amount: integer('amount').notNull(),
  settledAmount: integer('settled_amount').notNull().default(0),
  description: text('description').notNull(),
  dueDate: text('due_date'),
  status: text('status').notNull().default('open'), // 'open' | 'partial' | 'settled'
  transactionId: integer('transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
  profileId: integer('profile_id').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
