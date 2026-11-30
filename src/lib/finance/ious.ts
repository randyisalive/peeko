export interface IouLike {
  direction: string; // 'owed_to_me' | 'i_owe'
  amount: number;
  settledAmount: number;
  status?: string; // 'open' | 'partial' | 'settled'
}

export interface IouSummary {
  totalOwedToMe: number;
  totalIOwe: number;
  netReimbursable: number;
  openCount: number;
}

export function deriveIouStatus(
  amount: number,
  settledAmount: number
): 'open' | 'partial' | 'settled' {
  if (amount <= 0 || settledAmount >= amount) return 'settled';
  if (settledAmount > 0) return 'partial';
  return 'open';
}

export function computeIouSummary(ious: IouLike[]): IouSummary {
  let totalOwedToMe = 0;
  let totalIOwe = 0;
  let openCount = 0;

  for (const iou of ious) {
    const remaining = Math.max(0, iou.amount - iou.settledAmount);
    if (remaining <= 0 || iou.status === 'settled') continue;

    openCount += 1;
    if (iou.direction === 'i_owe') {
      totalIOwe += remaining;
    } else {
      totalOwedToMe += remaining;
    }
  }

  return {
    totalOwedToMe,
    totalIOwe,
    netReimbursable: totalOwedToMe - totalIOwe,
    openCount,
  };
}
