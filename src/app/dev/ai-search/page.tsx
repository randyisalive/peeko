import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function AiSearchPreviewPage() {
  if (process.env.NODE_ENV === 'development') {
    const { RecordsSearchPreview } = await import('./RecordsSearchPreview');
    return <RecordsSearchPreview />;
  }
  notFound();
}
