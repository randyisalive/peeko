import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { openNineRouterChatStream, recordAiUsage } from '@/lib/ai/nine-router';
import { buildAdvisorChatMessages } from '@/lib/ai/prompts';
import { buildFinancialSummaryForMonth } from '@/lib/ai/summary-builder';
import { handleApiError, requireUser } from '@/lib/auth/session';

const chatSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  model: z.string().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(4000),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const json = await req.json();
    const parsed = chatSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid chat payload' }, { status: 400 });
    }

    const { summary } = await buildFinancialSummaryForMonth(user.id, parsed.data.month);
    const messages = buildAdvisorChatMessages(summary, parsed.data.messages);
    const started = Date.now();

    const streamRes = await openNineRouterChatStream({
      userId: user.id,
      messages,
      model: parsed.data.model,
      task: 'reasoning',
    });

    if (!streamRes.ok) {
      await recordAiUsage({
        userId: user.id,
        task: 'chat',
        model: parsed.data.model || '(reasoning)',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs: Date.now() - started,
        status: 'error',
        errorMessage: streamRes.error,
      });
      return NextResponse.json({ error: streamRes.error }, { status: 502 });
    }

    const contentType = streamRes.response.headers.get('content-type') || '';
    if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
      const data = (await streamRes.response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data?.choices?.[0]?.message?.content ?? '';
      const completionTokens = Math.ceil(text.length / 4);
      await recordAiUsage({
        userId: user.id,
        task: 'chat',
        model: streamRes.model,
        promptTokens: streamRes.estimatedPromptTokens,
        completionTokens,
        totalTokens: streamRes.estimatedPromptTokens + completionTokens,
        latencyMs: Date.now() - started,
        status: 'ok',
      });
      const encoder = new TextEncoder();
      const singleStream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`)
          );
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        },
      });
      return new NextResponse(singleStream, {
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      });
    }

    const upstreamBody = streamRes.response.body;
    if (!upstreamBody) {
      return NextResponse.json({ error: 'Empty stream from 9Router' }, { status: 502 });
    }

    const reader = upstreamBody.getReader();
    const decoder = new TextDecoder();
    let completionChars = 0;

    const teeStream = new ReadableStream({
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) {
          const completionTokens = Math.ceil(completionChars / 4);
          void recordAiUsage({
            userId: user.id,
            task: 'chat',
            model: streamRes.model,
            promptTokens: streamRes.estimatedPromptTokens,
            completionTokens,
            totalTokens: streamRes.estimatedPromptTokens + completionTokens,
            latencyMs: Date.now() - started,
            status: 'ok',
          });
          controller.close();
          return;
        }
        completionChars += decoder.decode(value, { stream: true }).length / 2;
        controller.enqueue(value);
      },
      cancel() {
        void reader.cancel();
      },
    });

    return new NextResponse(teeStream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return handleApiError(err, 'POST /api/ai/chat', 'Failed to stream chat from 9Router');
  }
}
