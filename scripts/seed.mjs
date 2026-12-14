import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const DEFAULT_PROVINCE_ID = '79';
const DEFAULT_PROVINCE_LABEL = 'Thành phố Hồ Chí Minh';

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

async function seedProvinceForExistingRows() {
  const dryRun = process.argv.includes('--dry-run');
  const forceAll = process.argv.includes('--force');

  console.log('Connecting to Neon Postgres DB...');

  if (!dryRun) {
    await sql`
      ALTER TABLE restaurants
      ADD COLUMN IF NOT EXISTS province VARCHAR(16) NOT NULL DEFAULT '79';
    `;
  }

  let rows;
  try {
    rows = await sql`
      SELECT id, name, address, province
      FROM restaurants
      ORDER BY created_at DESC;
    `;
  } catch (err) {
    // Fallback if province column does not exist yet during --dry-run
    if (dryRun) {
      rows = await sql`
        SELECT id, name, address, NULL::varchar AS province
        FROM restaurants
        ORDER BY created_at DESC;
      `;
    } else {
      throw err;
    }
  }

  console.log(`Found ${rows.length} existing restaurant row(s). Processing row by row...`);

  let updatedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const currentProvince = typeof row.province === 'string' ? row.province.trim() : '';
    const needsUpdate = forceAll || !currentProvince;
    const prefix = `[${i + 1}/${rows.length}] ${row.id} (${row.name})`;

    if (!needsUpdate) {
      skippedCount += 1;
      console.log(`- ${prefix} -> already has province=${currentProvince}, skipped`);
      continue;
    }

    if (dryRun) {
      updatedCount += 1;
      console.log(`~ ${prefix} -> [DRY RUN] would set province=${DEFAULT_PROVINCE_ID} (${DEFAULT_PROVINCE_LABEL})`);
      continue;
    }

    await sql`
      UPDATE restaurants
      SET province = ${DEFAULT_PROVINCE_ID}
      WHERE id = ${row.id};
    `;

    updatedCount += 1;
    console.log(`✓ ${prefix} -> province=${DEFAULT_PROVINCE_ID} (${DEFAULT_PROVINCE_LABEL})`);
  }

  console.log(
    `\n✓ Complete! Total: ${rows.length} | Updated: ${updatedCount} | Skipped: ${skippedCount}`
  );
}

seedProvinceForExistingRows().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
