import { NextRequest, NextResponse } from 'next/server';
import { resolveGoogleMapsInput } from '@/lib/maps-resolver';

/**
 * POST /api/maps/resolve - Extract coordinates, text address, and province from a Google Maps URL.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawMapUrl = typeof body?.mapUrl === 'string' ? body.mapUrl.trim() : '';

    if (!rawMapUrl) {
      return NextResponse.json(
        { success: false, error: 'Vui lòng nhập link Google Maps.' },
        { status: 400 }
      );
    }

    const data = await resolveGoogleMapsInput(rawMapUrl);
    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    console.error('Error resolving Google Maps link:', error);
    const message =
      error instanceof Error ? error.message : 'Không thể phân tích link Google Maps.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
