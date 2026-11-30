import { NextRequest, NextResponse } from 'next/server';
import { fetchNineRouterModels } from '@/lib/ai/nine-router';

export async function GET() {
  const result = await fetchNineRouterModels();
  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      baseUrl?: string;
      apiKey?: string;
    };
    const override: { baseUrl?: string; apiKey?: string } = {};
    if (body.baseUrl) override.baseUrl = body.baseUrl;
    if (body.apiKey !== undefined && !body.apiKey.includes('••••')) {
      override.apiKey = body.apiKey;
    }
    const result = await fetchNineRouterModels(override);
    return NextResponse.json(result);
  } catch (err) {
    console.error('POST /api/ai/models error:', err);
    return NextResponse.json(
      { ok: false, models: [], error: 'Failed to test 9Router connection' },
      { status: 500 }
    );
  }
}
