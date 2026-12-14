import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { resolveRestaurantImageUrl } from '@/lib/cloudinary';
import { DEFAULT_PROVINCE_ID, normalizeProvinceId } from '@/lib/provinces';
import { isValidCategoryId, normalizeCategoryId } from '@/lib/categories';
import { classifyRestaurantWithGemini } from '@/lib/gemini';
import { requirePrivateKeyResponse } from '@/lib/auth';
import { resolveGoogleMapsInput } from '@/lib/maps-resolver';
import { Restaurant } from '@/types/restaurant';

// Helper to convert DB snake_case row to Restaurant type
export function mapRowToRestaurant(row: any): Restaurant {
  return {
    id: row.id,
    name: row.name,
    address: row.address || '',
    province: normalizeProvinceId(row.province),
    category: normalizeCategoryId(row.category),
    mapUrl: row.map_url || undefined,
    latitude: row.latitude != null ? Number(row.latitude) : undefined,
    longitude: row.longitude != null ? Number(row.longitude) : undefined,
    imageUrl: row.image_url || '',
    note: row.note || undefined,
    isFavorite: Boolean(row.is_favorite),
    eaten: Boolean(row.eaten),
    eatenAt: row.eaten_at ? new Date(row.eaten_at).toISOString() : undefined,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
  };
}

// Ensure table exists helper
async function ensureTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS restaurants (
      id VARCHAR(255) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      address TEXT DEFAULT '',
      province VARCHAR(16) NOT NULL DEFAULT '79',
      category VARCHAR(32) NOT NULL DEFAULT '',
      map_url TEXT DEFAULT '',
      latitude DOUBLE PRECISION,
      longitude DOUBLE PRECISION,
      image_url TEXT DEFAULT '',
      note TEXT,
      is_favorite BOOLEAN DEFAULT FALSE,
      eaten BOOLEAN DEFAULT FALSE,
      eaten_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;
  await sql`
    ALTER TABLE restaurants
    ADD COLUMN IF NOT EXISTS province VARCHAR(16) NOT NULL DEFAULT '79';
  `;
  await sql`
    ALTER TABLE restaurants
    ADD COLUMN IF NOT EXISTS category VARCHAR(32) NOT NULL DEFAULT '';
  `;
  await sql`
    ALTER TABLE restaurants
    ADD COLUMN IF NOT EXISTS map_url TEXT DEFAULT '';
  `;
  await sql`
    ALTER TABLE restaurants
    ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
  `;
  await sql`
    ALTER TABLE restaurants
    ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
  `;
}

// GET /api/restaurants
export async function GET() {
  try {
    await ensureTable();
    const rows = await sql`
      SELECT id, name, address, province, category, map_url, latitude, longitude, image_url, note, is_favorite, eaten, eaten_at, created_at 
      FROM restaurants 
      ORDER BY created_at DESC;
    `;
    const restaurants = rows.map(mapRowToRestaurant);
    return NextResponse.json({ success: true, data: restaurants });
  } catch (error: any) {
    console.error('Error fetching restaurants from DB:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Lỗi khi tải dữ liệu từ database' },
      { status: 500 }
    );
  }
}

// Resolve ID, map coordinates/address, timestamps, AI category classification, and upload base64 imageUrl to Cloudinary if needed
async function prepareRestaurantForDb(item: Restaurant) {
  const id = item.id || `res_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const name = (item.name || '').trim();
  let address = (item.address || '').trim();
  let mapUrl = (item.mapUrl || '').trim();
  let latitude =
    typeof item.latitude === 'number' && Number.isFinite(item.latitude)
      ? item.latitude
      : null;
  let longitude =
    typeof item.longitude === 'number' && Number.isFinite(item.longitude)
      ? item.longitude
      : null;
  let provinceInput = item.province;

  if (mapUrl && (!address || latitude === null || longitude === null)) {
    try {
      const resolved = await resolveGoogleMapsInput(mapUrl);
      mapUrl = resolved.mapUrl || mapUrl;
      if (!address && resolved.address) address = resolved.address;
      if (latitude === null && resolved.latitude !== undefined) latitude = resolved.latitude;
      if (longitude === null && resolved.longitude !== undefined) longitude = resolved.longitude;
      if (!provinceInput && resolved.province) provinceInput = resolved.province;
    } catch (err) {
      console.warn('Could not auto-resolve mapUrl in prepareRestaurantForDb:', err);
    }
  }

  const note = item.note ? item.note.trim() : null;
  const imageUrl = await resolveRestaurantImageUrl(item.imageUrl, id);
  const province = normalizeProvinceId(provinceInput || DEFAULT_PROVINCE_ID);
  const category = isValidCategoryId(item.category)
    ? item.category
    : await classifyRestaurantWithGemini({ name, address, note: note || '' });
  const createdAt = item.createdAt ? new Date(item.createdAt).toISOString() : new Date().toISOString();
  const eatenAt = item.eatenAt
    ? new Date(item.eatenAt).toISOString()
    : item.eaten
    ? new Date().toISOString()
    : null;

  return {
    id,
    name,
    address,
    province,
    category,
    mapUrl,
    latitude,
    longitude,
    imageUrl,
    note,
    isFavorite: Boolean(item.isFavorite),
    eaten: Boolean(item.eaten),
    eatenAt,
    createdAt,
  };
}

// POST /api/restaurants (create one or bulk insert / replace)
export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const body = await req.json();

    // Mode: 'bulk-replace' (replace entire list) - requires PRIVATE_KEY
    if (body.mode === 'replace' && Array.isArray(body.items)) {
      const authError = requirePrivateKeyResponse(req, body);
      if (authError) return authError;

      const items: Restaurant[] = body.items;
      // Upload any base64 images before deleting existing rows so failures don't wipe data
      const preparedItems = [];
      for (const item of items) {
        preparedItems.push(await prepareRestaurantForDb(item));
      }

      await sql`DELETE FROM restaurants;`;

      for (const prepared of preparedItems) {
        await sql`
          INSERT INTO restaurants (id, name, address, province, category, map_url, latitude, longitude, image_url, note, is_favorite, eaten, eaten_at, created_at)
          VALUES (
            ${prepared.id},
            ${prepared.name},
            ${prepared.address},
            ${prepared.province},
            ${prepared.category},
            ${prepared.mapUrl},
            ${prepared.latitude},
            ${prepared.longitude},
            ${prepared.imageUrl},
            ${prepared.note},
            ${prepared.isFavorite},
            ${prepared.eaten},
            ${prepared.eatenAt},
            ${prepared.createdAt}
          );
        `;
      }

      const rows = await sql`SELECT * FROM restaurants ORDER BY created_at DESC;`;
      return NextResponse.json({ success: true, data: rows.map(mapRowToRestaurant) });
    }

    // Mode: 'bulk-append' (append multiple items)
    if (body.mode === 'append' && Array.isArray(body.items)) {
      const items: Restaurant[] = body.items;
      for (const item of items) {
        const prepared = await prepareRestaurantForDb(item);
        await sql`
          INSERT INTO restaurants (id, name, address, province, category, map_url, latitude, longitude, image_url, note, is_favorite, eaten, eaten_at, created_at)
          VALUES (
            ${prepared.id},
            ${prepared.name},
            ${prepared.address},
            ${prepared.province},
            ${prepared.category},
            ${prepared.mapUrl},
            ${prepared.latitude},
            ${prepared.longitude},
            ${prepared.imageUrl},
            ${prepared.note},
            ${prepared.isFavorite},
            ${prepared.eaten},
            ${prepared.eatenAt},
            ${prepared.createdAt}
          )
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            address = EXCLUDED.address,
            province = EXCLUDED.province,
            category = EXCLUDED.category,
            map_url = EXCLUDED.map_url,
            latitude = EXCLUDED.latitude,
            longitude = EXCLUDED.longitude,
            image_url = EXCLUDED.image_url,
            note = EXCLUDED.note,
            is_favorite = EXCLUDED.is_favorite,
            eaten = EXCLUDED.eaten,
            eaten_at = EXCLUDED.eaten_at;
        `;
      }

      const rows = await sql`SELECT * FROM restaurants ORDER BY created_at DESC;`;
      return NextResponse.json({ success: true, data: rows.map(mapRowToRestaurant) });
    }

    // Single item create / upsert
    const item: Restaurant = body;
    if (!item.name || !item.name.trim()) {
      return NextResponse.json({ success: false, error: 'Tên quán ăn là bắt buộc' }, { status: 400 });
    }

    const prepared = await prepareRestaurantForDb(item);

    await sql`
      INSERT INTO restaurants (id, name, address, province, category, map_url, latitude, longitude, image_url, note, is_favorite, eaten, eaten_at, created_at)
      VALUES (
        ${prepared.id},
        ${prepared.name},
        ${prepared.address},
        ${prepared.province},
        ${prepared.category},
        ${prepared.mapUrl},
        ${prepared.latitude},
        ${prepared.longitude},
        ${prepared.imageUrl},
        ${prepared.note},
        ${prepared.isFavorite},
        ${prepared.eaten},
        ${prepared.eatenAt},
        ${prepared.createdAt}
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        address = EXCLUDED.address,
        province = EXCLUDED.province,
        category = EXCLUDED.category,
        map_url = EXCLUDED.map_url,
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        image_url = EXCLUDED.image_url,
        note = EXCLUDED.note,
        is_favorite = EXCLUDED.is_favorite,
        eaten = EXCLUDED.eaten,
        eaten_at = EXCLUDED.eaten_at;
    `;

    const savedRows = await sql`SELECT * FROM restaurants WHERE id = ${prepared.id};`;
    return NextResponse.json({
      success: true,
      data: savedRows[0] ? mapRowToRestaurant(savedRows[0]) : null,
    });
  } catch (error: any) {
    console.error('Error inserting restaurant into DB:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Lỗi khi lưu quán ăn vào database' },
      { status: 500 }
    );
  }
}

// DELETE /api/restaurants (bulk delete or delete all) - requires PRIVATE_KEY
export async function DELETE(req: NextRequest) {
  try {
    await ensureTable();
    const body = await req.json().catch(() => ({}));

    const authError = requirePrivateKeyResponse(req, body);
    if (authError) return authError;

    if (body.all) {
      await sql`DELETE FROM restaurants;`;
      return NextResponse.json({ success: true, message: 'Đã xóa toàn bộ quán ăn' });
    }

    if (Array.isArray(body.ids) && body.ids.length > 0) {
      for (const id of body.ids) {
        await sql`DELETE FROM restaurants WHERE id = ${id};`;
      }
      return NextResponse.json({ success: true, message: `Đã xóa ${body.ids.length} quán ăn` });
    }

    return NextResponse.json({ success: false, error: 'Thiếu danh sách id cần xóa' }, { status: 400 });
  } catch (error: any) {
    console.error('Error deleting restaurants:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Lỗi khi xóa dữ liệu' },
      { status: 500 }
    );
  }
}
