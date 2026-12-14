import { NextRequest, NextResponse } from 'next/server';
import { classifyRestaurantWithGemini } from '@/lib/gemini';
import { getCategoryMeta } from '@/lib/categories';

/**
 * POST /api/classify - Classify a restaurant into a category using Gemini AI.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const address = typeof body?.address === 'string' ? body.address.trim() : '';
    const note = typeof body?.note === 'string' ? body.note.trim() : '';

    if (!name) {
      return NextResponse.json(
        { success: false, error: 'Tên quán ăn là bắt buộc để phân loại' },
        { status: 400 }
      );
    }

    const category = await classifyRestaurantWithGemini({ name, address, note });
    const meta = getCategoryMeta(category);

    return NextResponse.json({
      success: true,
      data: {
        category,
        label: meta.label,
      },
    });
  } catch (error: unknown) {
    console.error('Error classifying restaurant:', error);
    const message = error instanceof Error ? error.message : 'Lỗi khi phân loại quán ăn';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
