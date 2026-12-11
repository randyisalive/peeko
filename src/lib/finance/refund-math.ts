export function refundAmounts(original: number, refunds: readonly { amount: number; deletedAt: string | null }[]) {
  let reserved = 0;
  let refunded = 0;
  for (const refund of refunds) {
    reserved += refund.amount;
    if (!refund.deletedAt) refunded += refund.amount;
  }
  return { original, reserved, refunded, netPaid: original - refunded };
}
