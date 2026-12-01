import { NextRequest, NextResponse } from 'next/server';
import { fetchNineRouterModels } from '@/lib/ai/nine-router';
import { handleApiError, isUnauthorizedError, requireUser, unauthorizedResponse } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const result = await fetchNineRouterModels(user.id);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, 'GET /api/ai/models', 'Failed to fetch 9Router models');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = (await req.json().catch(() => ({}))) as {
      baseUrl?: string;
      apiKey?: string;
    };
    const override: { baseUrl?: string; apiKey?: string } = {};
    if (body.baseUrl) override.baseUrl = body.baseUrl;
    if (body.apiKey !== undefined && !body.apiKey.includes('••••')) {
      override.apiKey = body.apiKey;
    }
    const result = await fetchNineRouterModels(user.id, override);
    return NextResponse.json(result);
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return unauthorizedResponse(err.message);
    }
    console.error('POST /api/ai/models error:', err);
    return NextResponse.json(
      { ok: false, models: [], error: 'Failed to test 9Router connection' },
      { status: 500 }
    );
  }
}
