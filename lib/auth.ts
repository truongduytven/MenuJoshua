import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export function verifyPrivateKey(candidate?: string | null): {
  valid: boolean;
  error?: string;
} {
  const expected = process.env.PRIVATE_KEY;
  if (!expected) {
    return {
      valid: false,
      error: 'Server chưa cấu hình PRIVATE_KEY trong biến môi trường.',
    };
  }

  if (typeof candidate !== 'string' || !candidate) {
    return {
      valid: false,
      error: 'Vui lòng nhập mật khẩu xác nhận (PRIVATE_KEY).',
    };
  }

  const candidateBuf = Buffer.from(candidate, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (
    candidateBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(candidateBuf, expectedBuf)
  ) {
    return {
      valid: false,
      error: 'Mật khẩu xác nhận không khớp với PRIVATE_KEY.',
    };
  }

  return { valid: true };
}

export function extractPrivateKey(
  req: NextRequest,
  body?: Record<string, unknown> | null
): string | undefined {
  const headerKey = req.headers.get('x-private-key');
  if (headerKey) return headerKey;
  if (body && typeof body.privateKey === 'string') return body.privateKey;
  if (body && typeof body.password === 'string') return body.password;
  return undefined;
}

export function requirePrivateKeyResponse(
  req: NextRequest,
  body?: Record<string, unknown> | null
): NextResponse | null {
  const provided = extractPrivateKey(req, body);
  const check = verifyPrivateKey(provided);
  if (!check.valid) {
    return NextResponse.json(
      { success: false, error: check.error || 'Unauthorized' },
      { status: 401 }
    );
  }
  return null;
}
