import { NextRequest, NextResponse } from 'next/server';
import { extractPrivateKey, verifyPrivateKey } from '@/lib/auth';

/**
 * POST /api/verify-key - Verify user-entered confirmation password against PRIVATE_KEY.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const candidate = extractPrivateKey(req, body);
    const result = verifyPrivateKey(candidate);

    if (!result.valid) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 401 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Lỗi xác thực mật khẩu';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
