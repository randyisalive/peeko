import { desc } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { bugReports, featureRequests } from '@/db/schema';
import { buildFeatureInsights, formatFeedbackExportMarkdown } from '@/lib/app/feedback-export';
import { requireAdmin } from '@/lib/auth/admin';
import { handleApiError } from '@/lib/auth/session';

const exportTypeSchema = z.enum(['all', 'bugs', 'features']).default('all');
const exportFormatSchema = z.enum(['md', 'json']).default('md');

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    await ensureDbReady();

    const sp = req.nextUrl.searchParams;
    const typeParsed = exportTypeSchema.safeParse(sp.get('type') || 'all');
    const formatParsed = exportFormatSchema.safeParse(sp.get('format') || 'md');
    const exportType = typeParsed.success ? typeParsed.data : 'all';
    const exportFormat = formatParsed.success ? formatParsed.data : 'md';
    const statusFilter = (sp.get('status') || 'all').trim() || 'all';
    const areaFilter = (sp.get('area') || 'all').trim() || 'all';
    const download = sp.get('download') === '1' || sp.get('download') === 'true';

    const [allBugs, allFeatures] = await Promise.all([
      exportType === 'features'
        ? Promise.resolve([])
        : db.select().from(bugReports).orderBy(desc(bugReports.createdAt), desc(bugReports.id)),
      exportType === 'bugs'
        ? Promise.resolve([])
        : db
            .select()
            .from(featureRequests)
            .orderBy(desc(featureRequests.createdAt), desc(featureRequests.id)),
    ]);

    const filteredBugs =
      exportType === 'features'
        ? []
        : allBugs
            .filter((b) => statusFilter === 'all' || b.status === statusFilter)
            .map((b) => ({
              id: b.id,
              title: b.title,
              category: b.category,
              severity: b.severity,
              description: b.description,
              pagePath: b.pagePath,
              appVersion: b.appVersion,
              viewport: b.viewport,
              userAgent: b.userAgent,
              status: b.status,
              adminNotes: b.adminNotes,
              reporterEmail: b.reporterEmail,
              reporterName: b.reporterName,
              hasScreenshot: Boolean(b.screenshotStoredName),
              createdAt: b.createdAt,
            }));

    const filteredFeatures =
      exportType === 'bugs'
        ? []
        : allFeatures.filter(
            (f) =>
              (statusFilter === 'all' || f.status === statusFilter) &&
              (areaFilter === 'all' || f.area === areaFilter)
          );

    const exportedAt = new Date().toISOString();
    const dateStamp = exportedAt.slice(0, 10);

    if (exportFormat === 'json') {
      const payload = {
        exportedAt,
        filters: { type: exportType, status: statusFilter, area: areaFilter },
        summary: {
          bugCount: filteredBugs.length,
          featureCount: filteredFeatures.length,
          featureInsights: buildFeatureInsights(filteredFeatures),
        },
        bugReports: filteredBugs,
        featureRequests: filteredFeatures,
      };
      const headers: Record<string, string> = {
        'Content-Type': 'application/json; charset=utf-8',
      };
      if (download) {
        headers['Content-Disposition'] =
          `attachment; filename="nabungyuk-feedback-${exportType}-${dateStamp}.json"`;
      }
      return new NextResponse(JSON.stringify(payload, null, 2), { status: 200, headers });
    }

    const markdown = formatFeedbackExportMarkdown({
      bugs: filteredBugs,
      features: filteredFeatures,
      filters: { type: exportType, status: statusFilter, area: areaFilter },
      exportedAt,
    });

    const headers: Record<string, string> = {
      'Content-Type': 'text/markdown; charset=utf-8',
    };
    if (download) {
      headers['Content-Disposition'] =
        `attachment; filename="nabungyuk-feedback-${exportType}-${dateStamp}.md"`;
    }
    return new NextResponse(markdown, { status: 200, headers });
  } catch (err) {
    return handleApiError(err, 'GET /api/admin/feedback/export', 'Failed to export feedback');
  }
}
