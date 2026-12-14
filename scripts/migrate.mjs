import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const DEFAULT_PROVINCE_ID = '79'; // Thành phố Hồ Chí Minh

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

loadEnvFiles(process.cwd());

const databaseUrl =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_luew6niNLh7k@ep-hidden-darkness-a1mgznkm-pooler.ap-southeast-1.aws.neon.tech/MenuJoshua?sslmode=require&channel_binding=require';

const sql = neon(databaseUrl);

async function migrate() {
  const forceHcm = process.argv.includes('--force-hcm');
  console.log('Connecting to Neon PostgreSQL and migrating tables...');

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

  console.log('✓ Table "restaurants", columns "province", "category", "map_url", "latitude", "longitude" are ready!');

  // Backfill existing records with missing/empty province (or all records with --force-hcm) to TP.HCM ('79')
  const updatedRows = forceHcm
    ? await sql`
        UPDATE restaurants
        SET province = ${DEFAULT_PROVINCE_ID}
        RETURNING id;
      `
    : await sql`
        UPDATE restaurants
        SET province = ${DEFAULT_PROVINCE_ID}
        WHERE province IS NULL OR TRIM(province) = ''
        RETURNING id;
      `;

  console.log(`✓ Backfilled ${updatedRows.length} restaurant(s) to Thành phố Hồ Chí Minh (${DEFAULT_PROVINCE_ID}).`);

  const stats = await sql`
    SELECT
      count(*) AS total,
      count(*) FILTER (WHERE province = '79') AS hcm_count,
      count(*) FILTER (WHERE category IS NULL OR TRIM(category) = '') AS unclassified_count,
      count(*) FILTER (WHERE latitude IS NULL OR longitude IS NULL) AS ungeocoded_count
    FROM restaurants;
  `;
  console.log(
    `✓ Current restaurant count in DB: ${stats[0].total} (TP.HCM: ${stats[0].hcm_count}, Chưa phân loại: ${stats[0].unclassified_count}, Chưa có tọa độ: ${stats[0].ungeocoded_count})`
  );

  console.log('Migration completed successfully.');
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
