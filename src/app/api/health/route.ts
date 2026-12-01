import { NextResponse } from 'next/server';
import { pool } from '@/db';

export async function GET() {
  try {
    await pool.query('SELECT 1;');
    return NextResponse.json({ ok: true, database: 'postgresql' });
  } catch (err) {
    console.error('GET /api/health error:', err);
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }
}
