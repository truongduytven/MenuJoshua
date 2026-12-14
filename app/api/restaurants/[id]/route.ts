import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { resolveRestaurantImageUrl } from '@/lib/cloudinary';
import { normalizeProvinceId } from '@/lib/provinces';
import { normalizeCategoryId } from '@/lib/categories';
import { requirePrivateKeyResponse } from '@/lib/auth';
import { mapRowToRestaurant } from '../route';

// PUT or PATCH /api/restaurants/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const existing = await sql`SELECT * FROM restaurants WHERE id = ${id};`;
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Không tìm thấy quán' }, { status: 404 });
    }

    const current = existing[0];
    const name = body.name !== undefined ? body.name : current.name;
    const address = body.address !== undefined ? body.address : current.address;
    const province =
      body.province !== undefined
        ? normalizeProvinceId(body.province)
        : normalizeProvinceId(current.province);
    const category =
      body.category !== undefined
        ? normalizeCategoryId(body.category)
        : normalizeCategoryId(current.category);
    const mapUrl = body.mapUrl !== undefined ? (body.mapUrl || '') : (current.map_url || '');
    const latitude =
      body.latitude !== undefined
        ? body.latitude !== null
          ? Number(body.latitude)
          : null
        : current.latitude;
    const longitude =
      body.longitude !== undefined
        ? body.longitude !== null
          ? Number(body.longitude)
          : null
        : current.longitude;
    const imageUrl =
      body.imageUrl !== undefined
        ? await resolveRestaurantImageUrl(body.imageUrl, id)
        : current.image_url;
    const note = body.note !== undefined ? body.note : current.note;
    const isFavorite = body.isFavorite !== undefined ? Boolean(body.isFavorite) : current.is_favorite;
    const eaten = body.eaten !== undefined ? Boolean(body.eaten) : current.eaten;
    const eatenAt =
      body.eatenAt !== undefined
        ? body.eatenAt
          ? new Date(body.eatenAt).toISOString()
          : null
        : eaten && !current.eaten
        ? new Date().toISOString()
        : current.eaten_at;

    await sql`
      UPDATE restaurants SET
        name = ${name},
        address = ${address},
        province = ${province},
        category = ${category},
        map_url = ${mapUrl},
        latitude = ${latitude},
        longitude = ${longitude},
        image_url = ${imageUrl},
        note = ${note || null},
        is_favorite = ${isFavorite},
        eaten = ${eaten},
        eaten_at = ${eatenAt}
      WHERE id = ${id};
    `;

    const updated = await sql`SELECT * FROM restaurants WHERE id = ${id};`;
    return NextResponse.json({ success: true, data: mapRowToRestaurant(updated[0]) });
  } catch (error: any) {
    console.error('Error updating restaurant:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Lỗi khi cập nhật quán' },
      { status: 500 }
    );
  }
}

// DELETE /api/restaurants/[id] - requires PRIVATE_KEY
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await req.json().catch(() => ({}));
    const authError = requirePrivateKeyResponse(req, body);
    if (authError) return authError;

    const { id } = await params;
    await sql`DELETE FROM restaurants WHERE id = ${id};`;
    return NextResponse.json({ success: true, message: 'Đã xóa quán thành công' });
  } catch (error: any) {
    console.error('Error deleting restaurant:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Lỗi khi xóa quán' },
      { status: 500 }
    );
  }
}
