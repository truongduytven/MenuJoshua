import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const USER_AGENT = 'MenuJoshuaGeocoder/1.0 (+https://menu-food.joshuatools.dev)';

const PROVINCE_CENTERS = {
  '01': { lat: 21.0285, lon: 105.8542, label: 'Thành phố Hà Nội' },
  '04': { lat: 22.6663, lon: 106.2522, label: 'Tỉnh Cao Bằng' },
  '08': { lat: 21.8233, lon: 105.218, label: 'Tỉnh Tuyên Quang' },
  '11': { lat: 21.386, lon: 103.016, label: 'Tỉnh Điện Biên' },
  '12': { lat: 22.3964, lon: 103.4582, label: 'Tỉnh Lai Châu' },
  '14': { lat: 21.3256, lon: 103.9188, label: 'Tỉnh Sơn La' },
  '15': { lat: 22.4809, lon: 103.9755, label: 'Tỉnh Lào Cai' },
  '19': { lat: 21.5672, lon: 105.8252, label: 'Tỉnh Thái Nguyên' },
  '20': { lat: 21.8537, lon: 106.7615, label: 'Tỉnh Lạng Sơn' },
  '22': { lat: 20.9599, lon: 107.0425, label: 'Tỉnh Quảng Ninh' },
  '24': { lat: 21.1861, lon: 106.0763, label: 'Tỉnh Bắc Ninh' },
  '25': { lat: 21.3227, lon: 105.402, label: 'Tỉnh Phú Thọ' },
  '31': { lat: 20.8449, lon: 106.6881, label: 'Thành phố Hải Phòng' },
  '33': { lat: 20.6464, lon: 106.0511, label: 'Tỉnh Hưng Yên' },
  '37': { lat: 20.2506, lon: 105.9745, label: 'Tỉnh Ninh Bình' },
  '38': { lat: 19.8067, lon: 105.7852, label: 'Tỉnh Thanh Hóa' },
  '40': { lat: 18.6796, lon: 105.6813, label: 'Tỉnh Nghệ An' },
  '42': { lat: 18.3559, lon: 105.8877, label: 'Tỉnh Hà Tĩnh' },
  '44': { lat: 16.8163, lon: 107.1003, label: 'Tỉnh Quảng Trị' },
  '46': { lat: 16.4637, lon: 107.5909, label: 'Thành phố Huế' },
  '48': { lat: 16.0544, lon: 108.2022, label: 'Thành phố Đà Nẵng' },
  '51': { lat: 15.1214, lon: 108.8044, label: 'Tỉnh Quảng Ngãi' },
  '52': { lat: 13.9833, lon: 108.0, label: 'Tỉnh Gia Lai' },
  '56': { lat: 12.2388, lon: 109.1967, label: 'Tỉnh Khánh Hòa' },
  '66': { lat: 12.6667, lon: 108.05, label: 'Tỉnh Đắk Lắk' },
  '68': { lat: 11.9404, lon: 108.4583, label: 'Tỉnh Lâm Đồng' },
  '75': { lat: 10.9465, lon: 106.8427, label: 'Tỉnh Đồng Nai' },
  '79': { lat: 10.7769, lon: 106.7009, label: 'Thành phố Hồ Chí Minh' },
  '80': { lat: 11.3352, lon: 106.1099, label: 'Tỉnh Tây Ninh' },
  '82': { lat: 10.4602, lon: 105.6329, label: 'Tỉnh Đồng Tháp' },
  '86': { lat: 10.2537, lon: 105.9722, label: 'Tỉnh Vĩnh Long' },
  '91': { lat: 10.3864, lon: 105.4352, label: 'Tỉnh An Giang' },
  '92': { lat: 10.0452, lon: 105.7469, label: 'Thành phố Cần Thơ' },
  '96': { lat: 9.1768, lon: 105.1524, label: 'Tỉnh Cà Mau' },
};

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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function cleanVietnameseAddress(raw) {
  return String(raw || '')
    .normalize('NFC')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(tầng|lầu|gần|đối diện|sát bên|dưới chung cư)\b[^,]*/gi, ' ')
    .replace(/\b\d{5,6}\b/g, ' ')
    .replace(/\b(việt nam|vietnam)\b/gi, ' ')
    .replace(/\s*,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .trim();
}

function extractLocationTokens(text) {
  return text
    .normalize('NFC')
    .toLowerCase()
    .split(/[\s,.\-/]+/)
    .map((t) => t.trim())
    .filter(
      (t) =>
        t.length >= 2 &&
        !['phường', 'quận', 'thành', 'phố', 'tỉnh', 'đường', 'hẻm', 'số', 'việt', 'nam', 'tp', 'hcm'].includes(
          t
        )
    );
}

function scoreCandidate(candidateText, queryTokens) {
  const hay = candidateText.normalize('NFC').toLowerCase();
  let score = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) score += 1;
  }
  return score;
}

async function geocodeRestaurant(row) {
  const prov = PROVINCE_CENTERS[row.province] || PROVINCE_CENTERS['79'];
  const cleanedAddress = cleanVietnameseAddress(row.address);
  const cleanedName = cleanVietnameseAddress(row.name);

  const queries = Array.from(
    new Set(
      [
        cleanedAddress ? `${cleanedAddress}, ${prov.label}` : '',
        cleanedAddress,
        cleanedName && cleanedAddress ? `${cleanedName}, ${cleanedAddress}` : '',
        cleanedName ? `${cleanedName}, ${prov.label}` : '',
      ].filter((q) => q.length >= 3)
    )
  );

  const tokens = extractLocationTokens(`${cleanedAddress} ${cleanedName}`);

  // 1. Photon with province center bias
  for (const query of queries) {
    try {
      const res = await fetch(
        `https://photon.komoot.io/api/?limit=5&lat=${prov.lat}&lon=${prov.lon}&q=${encodeURIComponent(
          query
        )}`,
        { headers: { 'User-Agent': USER_AGENT } }
      );
      if (res.ok) {
        const data = await res.json();
        const features = (data?.features || []).filter(
          (f) =>
            !f?.properties?.countrycode ||
            String(f.properties.countrycode).toUpperCase() === 'VN'
        );
        if (features.length > 0) {
          let best = features[0];
          let bestScore = -1;
          for (const feat of features) {
            const p = feat.properties || {};
            const text = `${p.housenumber || ''} ${p.name || ''} ${p.street || ''} ${p.locality || ''} ${p.district || ''} ${p.city || ''}`;
            const score = scoreCandidate(text, tokens);
            if (score > bestScore) {
              bestScore = score;
              best = feat;
            }
          }
          const coords = best?.geometry?.coordinates;
          if (Array.isArray(coords) && coords.length >= 2) {
            const longitude = Number(coords[0]);
            const latitude = Number(coords[1]);
            if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
              return {
                latitude,
                longitude,
                mapUrl: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
                source: 'photon',
              };
            }
          }
        }
      }
    } catch {
      // Try next query
    }
    await sleep(250);
  }

  // 2. Nominatim fallback
  for (const query of queries) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&limit=5&accept-language=vi&q=${encodeURIComponent(
          query
        )}`,
        { headers: { 'User-Agent': USER_AGENT } }
      );
      if (res.ok) {
        const results = await res.json();
        if (Array.isArray(results) && results.length > 0) {
          let best = results[0];
          let bestScore = -1;
          for (const item of results) {
            const score = scoreCandidate(String(item.display_name || ''), tokens);
            if (score > bestScore) {
              bestScore = score;
              best = item;
            }
          }
          const latitude = Number.parseFloat(best.lat);
          const longitude = Number.parseFloat(best.lon);
          if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
            return {
              latitude,
              longitude,
              mapUrl: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
              source: 'nominatim',
            };
          }
        }
      }
    } catch {
      // Try next
    }
    await sleep(1050);
  }

  return null;
}

loadEnvFiles(process.cwd());

const databaseUrl =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_luew6niNLh7k@ep-hidden-darkness-a1mgznkm-pooler.ap-southeast-1.aws.neon.tech/MenuJoshua?sslmode=require&channel_binding=require';

const sql = neon(databaseUrl);

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const forceAll = process.argv.includes('--force');
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Number.parseInt(limitArg.slice('--limit='.length), 10) : Infinity;

  console.log('Connecting to Neon Postgres DB...');

  if (!dryRun) {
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

  let rows;
  try {
    rows = await sql`
      SELECT id, name, address, province, map_url, latitude, longitude
      FROM restaurants
      ORDER BY created_at DESC;
    `;
  } catch (err) {
    if (dryRun) {
      rows = await sql`
        SELECT id, name, address, province, ''::text AS map_url, NULL::double precision AS latitude, NULL::double precision AS longitude
        FROM restaurants
        ORDER BY created_at DESC;
      `;
    } else {
      throw err;
    }
  }

  let targets = forceAll
    ? rows
    : rows.filter(
        (r) =>
          r.latitude == null ||
          r.longitude == null ||
          !r.map_url ||
          !String(r.map_url).trim()
      );

  if (Number.isFinite(limit) && limit > 0) {
    targets = targets.slice(0, limit);
  }

  console.log(`Total restaurants: ${rows.length} | To geocode: ${targets.length}`);
  if (targets.length === 0) {
    console.log('All restaurants already have coordinates and map links.');
    return;
  }

  let succeeded = 0;
  let failed = 0;

  for (let i = 0; i < targets.length; i += 1) {
    const row = targets[i];
    const label = `[${i + 1}/${targets.length}] ${row.name}`;

    const geo = await geocodeRestaurant(row);
    if (!geo) {
      failed += 1;
      console.log(`✗ ${label} -> Không tìm thấy tọa độ (${row.address || 'không có địa chỉ'})`);
      continue;
    }

    const finalMapUrl =
      row.map_url && String(row.map_url).trim() ? String(row.map_url).trim() : geo.mapUrl;

    if (dryRun) {
      succeeded += 1;
      console.log(
        `~ ${label} -> [${geo.source}] (${geo.latitude}, ${geo.longitude}) | ${finalMapUrl}`
      );
      continue;
    }

    await sql`
      UPDATE restaurants
      SET
        latitude = ${geo.latitude},
        longitude = ${geo.longitude},
        map_url = ${finalMapUrl}
      WHERE id = ${row.id};
    `;

    succeeded += 1;
    console.log(
      `✓ ${label} -> [${geo.source}] (${geo.latitude}, ${geo.longitude}) | ${finalMapUrl}`
    );
  }

  console.log(`\nDone! Succeeded: ${succeeded}, Failed: ${failed}`);
}

main().catch((err) => {
  console.error('Geocode script failed:', err);
  process.exit(1);
});
