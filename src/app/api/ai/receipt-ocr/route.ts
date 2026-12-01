import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories } from '@/db/schema';
import { callNineRouterChat, extractJsonFromLlmText } from '@/lib/ai/nine-router';
import { buildReceiptOcrMessages } from '@/lib/ai/prompts';
import { handleApiError, requireUser } from '@/lib/auth/session';

const ocrSchema = z.object({
  imageDataUrl: z
    .string()
    .min(20)
    .max(12_000_000)
    .refine((v) => v.startsWith('data:image/'), 'Must be a valid image data URL'),
});

interface ParsedReceipt {
  merchant?: string;
  date?: string;
  totalAmount?: number;
  categoryId?: number | null;
  notes?: string;
  lineItems?: Array<{ name: string; amount: number; categoryId?: number | null }>;
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = ocrSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please upload a valid receipt image (PNG/JPEG/WebP).' },
        { status: 400 }
      );
    }

    const allCats = await db
      .select()
      .from(categories)
      .where(eq(categories.userId, user.id));
    const catList = allCats.map((c) => ({ id: c.id, name: c.name, type: c.type }));
    const validCatIds = new Set(allCats.map((c) => c.id));

    const messages = buildReceiptOcrMessages(parsed.data.imageDataUrl, catList);
    const aiRes = await callNineRouterChat({
      userId: user.id,
      messages,
      task: 'vision',
      usageTask: 'receipt_ocr',
      temperature: 0.1,
    });

    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: 502 });
    }

    const receipt = extractJsonFromLlmText<ParsedReceipt>(aiRes.content);
    if (!receipt) {
      return NextResponse.json(
        {
          error: 'Vision model could not extract structured JSON from the receipt.',
          raw: aiRes.content,
        },
        { status: 422 }
      );
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const validDate =
      receipt.date && /^\d{4}-\d{2}-\d{2}$/.test(receipt.date) ? receipt.date : todayStr;
    const catId =
      receipt.categoryId && validCatIds.has(receipt.categoryId) ? receipt.categoryId : null;

    return NextResponse.json({
      model: aiRes.model,
      receipt: {
        merchant: (receipt.merchant || 'Scanned Receipt').slice(0, 150),
        date: validDate,
        totalAmount:
          typeof receipt.totalAmount === 'number' && receipt.totalAmount > 0
            ? receipt.totalAmount
            : 0,
        categoryId: catId,
        notes: (receipt.notes || '').slice(0, 300),
        lineItems: Array.isArray(receipt.lineItems)
          ? receipt.lineItems.map((li) => ({
              name: String(li.name || 'Item').slice(0, 100),
              amount: Number(li.amount) || 0,
              categoryId:
                li.categoryId && validCatIds.has(li.categoryId) ? li.categoryId : catId,
            }))
          : [],
      },
    });
  } catch (err) {
    return handleApiError(err, 'POST /api/ai/receipt-ocr', 'Failed to scan receipt via 9Router');
  }
}
