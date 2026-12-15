import { pdf } from '@react-pdf/renderer';
import { SpendingReportDocument } from '@/components/pdf/SpendingReportDocument';
import type { SpendingReportData } from '@/lib/finance/spending-report';

export async function generateSpendingPdfBlob(report: SpendingReportData): Promise<Blob> {
  return pdf(SpendingReportDocument({ report })).toBlob();
}
