export interface ExportableBugReport {
  id: number;
  title: string;
  category: string;
  severity: string;
  description: string;
  pagePath: string;
  appVersion: string;
  viewport: string;
  userAgent: string;
  status: string;
  adminNotes: string;
  reporterEmail: string;
  reporterName: string;
  hasScreenshot?: boolean;
  createdAt: string;
}

export interface ExportableFeatureRequest {
  id: number;
  title: string;
  area: string;
  priority: string;
  useCase: string;
  pagePath: string;
  appVersion: string;
  status: string;
  adminNotes: string;
  requesterEmail: string;
  requesterName: string;
  createdAt: string;
}

export interface FeatureInsights {
  total: number;
  countsByStatus: {
    all: number;
    submitted: number;
    under_review: number;
    planned: number;
    shipped: number;
    declined: number;
  };
  countsByArea: Record<string, number>;
  countsByPriority: {
    nice_to_have: number;
    important: number;
    must_have: number;
  };
  topAreas: Array<{ area: string; count: number }>;
}

/**
 * Computes status, area, and priority aggregates from feature requests so admins can spot user demand.
 */
export function buildFeatureInsights(features: ReadonlyArray<ExportableFeatureRequest>): FeatureInsights {
  const countsByStatus = {
    all: features.length,
    submitted: 0,
    under_review: 0,
    planned: 0,
    shipped: 0,
    declined: 0,
  };
  const countsByArea: Record<string, number> = {};
  const countsByPriority = {
    nice_to_have: 0,
    important: 0,
    must_have: 0,
  };

  for (const item of features) {
    if (item.status === 'submitted') countsByStatus.submitted += 1;
    else if (item.status === 'under_review') countsByStatus.under_review += 1;
    else if (item.status === 'planned') countsByStatus.planned += 1;
    else if (item.status === 'shipped') countsByStatus.shipped += 1;
    else if (item.status === 'declined') countsByStatus.declined += 1;

    const areaKey = item.area || 'general';
    countsByArea[areaKey] = (countsByArea[areaKey] || 0) + 1;

    if (item.priority === 'must_have') countsByPriority.must_have += 1;
    else if (item.priority === 'important') countsByPriority.important += 1;
    else countsByPriority.nice_to_have += 1;
  }

  const topAreas = Object.entries(countsByArea)
    .map(([area, count]) => ({ area, count }))
    .sort((a, b) => b.count - a.count || a.area.localeCompare(b.area));

  return {
    total: features.length,
    countsByStatus,
    countsByArea,
    countsByPriority,
    topAreas,
  };
}

/**
 * Formats filtered bug reports and feature requests into structured, prompt-ready Markdown for an AI coding agent.
 */
export function formatFeedbackExportMarkdown(params: {
  bugs: ReadonlyArray<ExportableBugReport>;
  features: ReadonlyArray<ExportableFeatureRequest>;
  filters: {
    type: 'all' | 'bugs' | 'features';
    status?: string;
    area?: string;
  };
  exportedAt?: string;
}): string {
  const exportedAt = params.exportedAt || new Date().toISOString();
  const insights = buildFeatureInsights(params.features);
  const lines: string[] = [];

  lines.push('# NabungYuk Feedback & Issue Triage Export (AI-Ready)');
  lines.push('');
  lines.push(`- **Exported at:** ${exportedAt}`);
  lines.push(
    `- **Filters:** type=${params.filters.type}, status=${params.filters.status || 'all'}, area=${params.filters.area || 'all'}`
  );
  lines.push(`- **Included Bug Reports:** ${params.bugs.length}`);
  lines.push(`- **Included Feature Requests:** ${params.features.length}`);
  if (params.features.length > 0 && insights.topAreas.length > 0) {
    const areaSummary = insights.topAreas
      .slice(0, 5)
      .map((a) => `${a.area} (${a.count})`)
      .join(', ');
    lines.push(`- **Top Requested Product Areas:** ${areaSummary}`);
  }
  lines.push('');
  lines.push('## Suggested Instructions for AI Agent');
  lines.push(
    'Analyze the bug reports and feature requests below, prioritize high/critical bugs and must-have/planned features, identify root-cause files, and propose or implement targeted fixes without breaking existing flows.'
  );

  if (params.filters.type === 'all' || params.filters.type === 'bugs') {
    lines.push('');
    lines.push(`## Bug Reports (${params.bugs.length})`);
    if (params.bugs.length === 0) {
      lines.push('');
      lines.push('_No bug reports match the selected filters._');
    } else {
      for (const bug of params.bugs) {
        lines.push('');
        lines.push(`### BUG-${bug.id}: ${bug.title}`);
        lines.push(
          `- **Status:** ${bug.status} | **Severity:** ${bug.severity} | **Category:** ${bug.category}`
        );
        lines.push(
          `- **Context:** route=\`${bug.pagePath || '/'}\`, viewport=\`${bug.viewport || 'unknown'}\`, version=\`${bug.appVersion ? `v${bug.appVersion}` : 'unknown'}\``
        );
        lines.push(
          `- **Reporter:** ${bug.reporterName ? `${bug.reporterName} (${bug.reporterEmail})` : bug.reporterEmail} | **Created:** ${bug.createdAt}`
        );
        if (bug.userAgent) {
          lines.push(`- **User-Agent:** \`${bug.userAgent}\``);
        }
        if (bug.hasScreenshot) {
          lines.push('- **Screenshot:** Attached in NabungYuk admin inbox');
        }
        lines.push('');
        lines.push('**Reproduction / Description:**');
        lines.push(bug.description);
        if (bug.adminNotes) {
          lines.push('');
          lines.push(`**Admin Triage Notes:** ${bug.adminNotes}`);
        }
      }
    }
  }

  if (params.filters.type === 'all' || params.filters.type === 'features') {
    lines.push('');
    lines.push(`## Feature Requests (${params.features.length})`);
    if (params.features.length === 0) {
      lines.push('');
      lines.push('_No feature requests match the selected filters._');
    } else {
      for (const req of params.features) {
        lines.push('');
        lines.push(`### FEAT-${req.id}: ${req.title}`);
        lines.push(
          `- **Status:** ${req.status} | **Priority:** ${req.priority} | **Area:** ${req.area}`
        );
        lines.push(
          `- **Context:** route=\`${req.pagePath || '/'}\`, version=\`${req.appVersion ? `v${req.appVersion}` : 'unknown'}\``
        );
        lines.push(
          `- **Requester:** ${req.requesterName ? `${req.requesterName} (${req.requesterEmail})` : req.requesterEmail} | **Created:** ${req.createdAt}`
        );
        lines.push('');
        lines.push('**Use Case / Problem Solved:**');
        lines.push(req.useCase);
        if (req.adminNotes) {
          lines.push('');
          lines.push(`**Admin Notes:** ${req.adminNotes}`);
        }
      }
    }
  }

  lines.push('');
  return lines.join('\n');
}
