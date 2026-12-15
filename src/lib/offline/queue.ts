export interface OfflineTransactionPayload {
  profileId?: number;
  date: string;
  amount: number;
  type: 'income' | 'expense' | 'transfer';
  description: string;
  notes: string;
  tags: string[];
  isTaxDeductible?: boolean;
  categoryId: number | null;
  accountId: number | null;
  toAccountId: number | null;
  loanId: number | null;
  goalId: number | null;
  splits: Array<{ categoryId: number | null; amount: number; note: string }>;
}

export interface QueuedTransactionRecord {
  id?: number;
  createdAt: string;
  payload: OfflineTransactionPayload;
}

const DB_NAME = 'finsight_offline_v1';
const STORE_NAME = 'pending_transactions';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function enqueueOfflineTransaction(
  payload: OfflineTransactionPayload
): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).add({
      createdAt: new Date().toISOString(),
      payload,
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to queue transaction offline'));
  });
  db.close();
}

export async function listOfflineTransactions(): Promise<QueuedTransactionRecord[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openOfflineDb();
  const records = await new Promise<QueuedTransactionRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as QueuedTransactionRecord[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('Failed to list offline transactions'));
  });
  db.close();
  return records;
}

export async function getOfflineQueueCount(): Promise<number> {
  try {
    const items = await listOfflineTransactions();
    return items.length;
  } catch {
    return 0;
  }
}

export async function removeOfflineTransaction(id: number): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to remove queued transaction'));
  });
  db.close();
}

export async function flushOfflineQueue(): Promise<{
  syncedCount: number;
  remainingCount: number;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const remainingCount = await getOfflineQueueCount();
    return { syncedCount: 0, remainingCount };
  }

  let items: QueuedTransactionRecord[] = [];
  try {
    items = await listOfflineTransactions();
  } catch {
    return { syncedCount: 0, remainingCount: 0 };
  }

  let syncedCount = 0;
  for (const item of items) {
    try {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item.payload),
      });
      if (res.ok || res.status === 400) {
        if (typeof item.id === 'number') {
          await removeOfflineTransaction(item.id);
        }
        if (res.ok) syncedCount++;
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  const remainingCount = await getOfflineQueueCount();
  return { syncedCount, remainingCount };
}
