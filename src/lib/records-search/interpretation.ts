import type { SpendingFilters } from '@/lib/finance/spending-filters';
import type { EditableTransaction } from '@/components/TransactionModal';

export type RecordFilters = Omit<SpendingFilters, 'matchFilters'> & {
  from: string;
  to: string;
  previewPartialRefund?: true;
};

export const emptyRecordFilters: RecordFilters = {
  search: '', from: '', to: '', categoryId: 'all', accountId: 'all', type: 'all', receiptFilter: 'all',
};

export type Interpretation =
  | { kind: 'unavailable' }
  | { kind: 'intent'; filters: RecordFilters }
  | { kind: 'clarify'; prompt: string; choices: Array<{ label: string; filters: RecordFilters }> };

export type InterpretRecordsQuestion = (question: string, signal: AbortSignal) => Promise<Interpretation>;

export const interpretRecordsQuestion: InterpretRecordsQuestion = async () => ({ kind: 'unavailable' });

export type RecordMatch = Omit<EditableTransaction, 'splits'> & {
  id: number;
  accountName: string;
  categoryName: string;
  accountCurrency: string;
  isTaxDeductible?: boolean;
  splits?: Array<NonNullable<EditableTransaction['splits']>[number] & { categoryName: string }>;
  refundOfTransactionId?: number | null;
};
