import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const ITEMS = [
  { id: 'res-mwz9ew01cyphf', name: 'Chaiko Snack - Pizza Hamburger', mapUrl: 'https://maps.app.goo.gl/BeNB646MiLGGnZ6j7' },
  { id: 'res-mwyusiuqqv2rv', name: 'Xứ Nẫu - lẩu nướng - đồ ăn miền Trung', mapUrl: 'https://maps.app.goo.gl/fyZWT6vKxocitJdV6' },
  { id: 'res-mwyuaur3vc1mf', name: 'Damdakitchen - Bánh xếp, nem chua rán', mapUrl: 'https://maps.app.goo.gl/WUstBUBhPU6xNTZp8' },
  { id: 'res-mww00wrq8ne1s', name: 'Pizza Fast Feel', mapUrl: 'https://maps.app.goo.gl/P5GsAHcPQEDuHkb59' },
  { id: 'res-mwvzvvibpw589', name: 'Lẩu Bò Nhúng Giấm Thành Phát', mapUrl: 'https://maps.app.goo.gl/qpGa7L35mhhPva9s8' },
  { id: 'res-mwvxtpz9v031a', name: 'Bunsik Club', mapUrl: 'https://maps.app.goo.gl/rwuKkzQBPmJHGxwA8' },
  { id: 'res-mwvkx0dd4qp7q', name: 'Lấu & nướng 79k', mapUrl: 'https://maps.app.goo.gl/LAMDwNkXWV7MP9Vy7' },
  { id: 'res-mwuxeyabelaan', name: 'Lovely Donut', mapUrl: 'https://maps.app.goo.gl/rfWDRZR1CcJsF1DU9' },
  { id: 'res-mwuxdanba93vw', name: 'Bánh Xếp Chiên', mapUrl: 'https://maps.app.goo.gl/pEBsRdSLZ2xLVbYi9' },
  { id: 'res-mwux41w2mxwfx', name: 'Bon Chen - Bánh mỳ bơ - Xiên nướng Campuchia', mapUrl: 'https://maps.app.goo.gl/m4Vtku7hFpfroPNg7' },
  { id: 'res-mwrtv61mq9z7o', name: 'Bánh tiêu phô mai trứng chảy', mapUrl: 'https://maps.app.goo.gl/1ERphk2gSqNunoWE9' },
  { id: 'res-mwrtclfyft1yz', name: 'Nhà Gấu - Flan Kem Chanh', mapUrl: 'https://maps.app.goo.gl/DeLVnUqaq2msxzKo9' },
  { id: 'res-mwrp2ole9i6ef', name: 'Press & Play - Boardgame Cafe', mapUrl: 'https://maps.app.goo.gl/tzQSh4KcyfUBjWfK9' },
  { id: 'res-mwroyaoaot3gw', name: 'Ăn Vặt Heo Thỳ', mapUrl: 'https://maps.app.goo.gl/DT7joYnMfrUi6Vdg9' },
];

function loadEnvFiles(rootDir) {
  for (const filename of ['.env', '.env.local']) {
    const filePath = path.join(rootDir, filename);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;

      const key = line.slice(0, eqIdx).trim();
      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

function extractCoordsFromGoogleMapsUrl(url) {
  const isValid = (lat, lng) =>
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180;

  const pinMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) {
    const lat = Number.parseFloat(pinMatch[1]);
    const lng = Number.parseFloat(pinMatch[2]);
    if (isValid(lat, lng)) return { latitude: lat, longitude: lng };
  }

  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = Number.parseFloat(atMatch[1]);
    const lng = Number.parseFloat(atMatch[2]);
    if (isValid(lat, lng)) return { latitude: lat, longitude: lng };
  }

  try {
    const urlObj = new URL(url);
    if (urlObj.pathname.includes('/search/')) {
      const part = urlObj.pathname.split('/search/')[1]?.split('/')[0] || '';
      const decoded = decodeURIComponent(part.replace(/\+/g, ' ')).trim();
      const m = decoded.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
      if (m) {
        const lat = Number.parseFloat(m[1]);
        const lng = Number.parseFloat(m[2]);
        if (isValid(lat, lng)) return { latitude: lat, longitude: lng };
      }
    }
    const q = urlObj.searchParams.get('q') || urlObj.searchParams.get('query') || urlObj.searchParams.get('ll');
    if (q) {
      const m = decodeURIComponent(q.replace(/\+/g, ' ')).trim().match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
      if (m) {
        const lat = Number.parseFloat(m[1]);
        const lng = Number.parseFloat(m[2]);
        if (isValid(lat, lng)) return { latitude: lat, longitude: lng };
      }
    }
  } catch {
    // ignore URL parse error
  }

  return null;
}

async function resolveShortLinkCoords(shortUrl) {
  let currentUrl = shortUrl;
  for (let hop = 0; hop < 5; hop += 1) {
    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'Accept-Language': 'vi,en;q=0.9' },
    });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      currentUrl = new URL(location, currentUrl).toString();
      const coords = extractCoordsFromGoogleMapsUrl(currentUrl);
      if (coords) {
        return { resolvedUrl: currentUrl, ...coords };
      }
      continue;
    }
    break;
  }
  const coords = extractCoordsFromGoogleMapsUrl(currentUrl);
  return coords ? { resolvedUrl: currentUrl, ...coords } : null;
}

loadEnvFiles(process.cwd());

const databaseUrl =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_luew6niNLh7k@ep-hidden-darkness-a1mgznkm-pooler.ap-southeast-1.aws.neon.tech/MenuJoshua?sslmode=require&channel_binding=require';

const sql = neon(databaseUrl);

async function main() {
  const dryRun = process.argv.includes('--dry-run');

  if (!dryRun) {
    await sql`ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS map_url TEXT DEFAULT '';`;
    await sql`ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;`;
    await sql`ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;`;
  }

  let updated = 0;
  let failed = 0;

  for (let i = 0; i < ITEMS.length; i += 1) {
    const item = ITEMS[i];
    const resolved = await resolveShortLinkCoords(item.mapUrl);
    if (!resolved) {
      failed += 1;
      console.error(`✗ [${i + 1}/${ITEMS.length}] ${item.name} -> Không trích xuất được tọa độ từ ${item.mapUrl}`);
      continue;
    }

    if (dryRun) {
      updated += 1;
      console.log(
        `~ [${i + 1}/${ITEMS.length}] ${item.id} (${item.name}) -> (${resolved.latitude}, ${resolved.longitude}) | ${item.mapUrl}`
      );
      continue;
    }

    await sql`
      UPDATE restaurants
      SET
        map_url = ${item.mapUrl},
        latitude = ${resolved.latitude},
        longitude = ${resolved.longitude}
      WHERE id = ${item.id};
    `;

    updated += 1;
    console.log(
      `✓ [${i + 1}/${ITEMS.length}] ${item.id} (${item.name}) -> (${resolved.latitude}, ${resolved.longitude})`
    );
  }

  console.log(`\nDone! ${dryRun ? 'Previewed' : 'Updated'}: ${updated}/${ITEMS.length}, Failed: ${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('Failed:', err);
  process.exit(1);
});
