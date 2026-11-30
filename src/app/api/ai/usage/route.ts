import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { aiUsageLogs } from '@/db/schema';

export async function GET() {
  try {
    await ensureDbReady();
    const logs = await db
      .select()
      .from(aiUsageLogs)
      .orderBy(desc(aiUsageLogs.id))
      .limit(100);

    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let totalTokens = 0;
    let totalLatency = 0;
    let errorCount = 0;

    const byTask = new Map<
      string,
      { task: string; calls: number; totalTokens: number; avgLatencyMs: number; _latSum: number }
    >();

    for (const row of logs) {
      totalPromptTokens += row.promptTokens;
      totalCompletionTokens += row.completionTokens;
      totalTokens += row.totalTokens;
      totalLatency += row.latencyMs;
      if (row.status === 'error') errorCount++;

      const entry = byTask.get(row.task) ?? {
        task: row.task,
        calls: 0,
        totalTokens: 0,
        avgLatencyMs: 0,
        _latSum: 0,
      };
      entry.calls++;
      entry.totalTokens += row.totalTokens;
      entry._latSum += row.latencyMs;
      entry.avgLatencyMs = Math.round(entry._latSum / entry.calls);
      byTask.set(row.task, entry);
    }

    return NextResponse.json({
      summary: {
        totalCalls: logs.length,
        errorCount,
        totalPromptTokens,
        totalCompletionTokens,
        totalTokens,
        avgLatencyMs: logs.length > 0 ? Math.round(totalLatency / logs.length) : 0,
        byTask: Array.from(byTask.values()).map(({ _latSum, ...rest }) => {
          void _latSum;
          return rest;
        }),
      },
      logs: logs.slice(0, 50),
    });
  } catch (err) {
    console.error('GET /api/ai/usage error:', err);
    return NextResponse.json({ error: 'Failed to load AI usage logs' }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    await ensureDbReady();
    await db.delete(aiUsageLogs);
    return NextResponse.json({ cleared: true });
  } catch (err) {
    console.error('DELETE /api/ai/usage error:', err);
    return NextResponse.json({ error: 'Failed to clear AI usage logs' }, { status: 500 });
  }
}
