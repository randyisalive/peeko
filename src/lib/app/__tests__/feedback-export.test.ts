import { describe, expect, it } from 'vitest';
import {
  buildFeatureInsights,
  formatFeedbackExportMarkdown,
  type ExportableBugReport,
  type ExportableFeatureRequest,
} from '../feedback-export';

describe('Phase 10 product insights & AI-ready feedback export helpers', () => {
  const sampleBugs: ExportableBugReport[] = [
    {
      id: 1,
      title: 'Chart overlaps card edge on 360px phone',
      category: 'ui',
      severity: 'high',
      description: 'Cash flow bar label clips slightly on narrow Android viewport.',
      pagePath: '/analytics',
      appVersion: '1.6.0',
      viewport: '360x800',
      userAgent: 'Playwright',
      status: 'open',
      adminNotes: 'Check horizontal padding',
      reporterEmail: 'user1@example.com',
      reporterName: 'Alice',
      hasScreenshot: true,
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  const sampleFeatures: ExportableFeatureRequest[] = [
    {
      id: 10,
      title: 'Split expenses equally with housemates',
      area: 'budgeting',
      priority: 'must_have',
      useCase: 'Track shared utility bills cleanly without manually creating IOUs.',
      pagePath: '/transactions',
      appVersion: '1.6.0',
      status: 'planned',
      adminNotes: 'Target v1.7',
      requesterEmail: 'user1@example.com',
      requesterName: 'Alice',
      createdAt: '2026-12-01T11:00:00.000Z',
    },
    {
      id: 11,
      title: 'Weekly digest email summary',
      area: 'analytics',
      priority: 'important',
      useCase: 'Receive a concise Sunday recap.',
      pagePath: '/analytics',
      appVersion: '1.6.0',
      status: 'submitted',
      adminNotes: '',
      requesterEmail: 'user2@example.com',
      requesterName: 'Bob',
      createdAt: '2026-12-01T12:00:00.000Z',
    },
    {
      id: 12,
      title: 'Zero-based envelope carryover',
      area: 'budgeting',
      priority: 'nice_to_have',
      useCase: 'Roll every dollar into category envelopes.',
      pagePath: '/transactions',
      appVersion: '1.6.0',
      status: 'under_review',
      adminNotes: '',
      requesterEmail: 'user3@example.com',
      requesterName: 'Carol',
      createdAt: '2026-12-01T13:00:00.000Z',
    },
  ];

  it('aggregates counts by status, priority, and top requested product areas', () => {
    const insights = buildFeatureInsights(sampleFeatures);
    expect(insights.total).toBe(3);
    expect(insights.countsByStatus).toEqual({
      all: 3,
      submitted: 1,
      under_review: 1,
      planned: 1,
      shipped: 0,
      declined: 0,
    });
    expect(insights.countsByPriority).toEqual({
      nice_to_have: 1,
      important: 1,
      must_have: 1,
    });
    expect(insights.topAreas[0]).toEqual({ area: 'budgeting', count: 2 });
    expect(insights.topAreas[1]).toEqual({ area: 'analytics', count: 1 });
  });

  it('renders structured AI-ready Markdown containing filtered bug reports and feature requests', () => {
    const md = formatFeedbackExportMarkdown({
      bugs: sampleBugs,
      features: sampleFeatures,
      filters: { type: 'all', status: 'all', area: 'all' },
      exportedAt: '2026-12-01T15:00:00.000Z',
    });

    expect(md).toContain('# NabungYuk Feedback & Issue Triage Export (AI-Ready)');
    expect(md).toContain('**Included Bug Reports:** 1');
    expect(md).toContain('**Included Feature Requests:** 3');
    expect(md).toContain('**Top Requested Product Areas:** budgeting (2), analytics (1)');
    expect(md).toContain('### BUG-1: Chart overlaps card edge on 360px phone');
    expect(md).toContain('**Admin Triage Notes:** Check horizontal padding');
    expect(md).toContain('### FEAT-10: Split expenses equally with housemates');
    expect(md).toContain('**Admin Notes:** Target v1.7');
  });

  it('omits bugs section when type filter is features-only', () => {
    const md = formatFeedbackExportMarkdown({
      bugs: [],
      features: sampleFeatures,
      filters: { type: 'features', status: 'planned', area: 'budgeting' },
    });

    expect(md).not.toContain('## Bug Reports');
    expect(md).toContain('## Feature Requests (3)');
  });
});
