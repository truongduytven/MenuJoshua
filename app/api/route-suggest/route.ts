import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { mapRowToRestaurant } from '@/app/api/restaurants/route';
import { suggestRouteWithGemini } from '@/lib/gemini';
import { normalizeProvinceId } from '@/lib/provinces';
import { RoutePreference, RouteStyle, RouteSuggestRequest } from '@/types/restaurant';

const VALID_STYLES = new Set<RouteStyle>(['combo-day', 'food-tour', 'date-night', 'smart-random']);
const VALID_PREFERENCES = new Set<RoutePreference>(['all', 'uneaten', 'favorite']);

/**
 * POST /api/route-suggest - Curate a multi-stop route from saved restaurants using Gemini AI.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    const rawStops = Number(body?.stopsCount);
    const stopsCount: 2 | 3 | 4 = rawStops === 2 || rawStops === 4 ? rawStops : 3;

    const province =
      body?.province === 'all' ? 'all' : normalizeProvinceId(body?.province || '79');

    const style: RouteStyle = VALID_STYLES.has(body?.style) ? body.style : 'combo-day';
    const preference: RoutePreference = VALID_PREFERENCES.has(body?.preference)
      ? body.preference
      : 'all';
    const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 300) : undefined;

    const request: RouteSuggestRequest = {
      province,
      stopsCount,
      style,
      preference,
      ...(note ? { note } : {}),
    };

    const rows = await sql`
      SELECT id, name, address, province, category, map_url, latitude, longitude, image_url, note, is_favorite, eaten, eaten_at, created_at
      FROM restaurants
      ORDER BY created_at DESC;
    `;
    const restaurants = rows.map(mapRowToRestaurant);

    if (restaurants.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Chưa có quán ăn nào trong danh sách để đề xuất lộ trình.' },
        { status: 400 }
      );
    }

    const suggestedRoute = await suggestRouteWithGemini(restaurants, request);
    return NextResponse.json({ success: true, data: suggestedRoute });
  } catch (error: unknown) {
    console.error('Error suggesting route:', error);
    const message =
      error instanceof Error ? error.message : 'Lỗi khi tạo đề xuất lộ trình';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
