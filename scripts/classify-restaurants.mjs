import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const GEMINI_MODEL = 'gemini-2.5-flash';
const BATCH_SIZE = 15;

const CATEGORIES = [
  {
    id: 'mon-chinh',
    label: 'Quán món ăn chính',
    description: 'Cơm, bún, phở, mì, hủ tiếu, bún đậu, gà rán, pizza, burger, ốc, đặc sản ăn no',
  },
  {
    id: 'lau-nuong',
    label: 'Quán lẩu & nướng',
    description: 'Lẩu, đồ nướng BBQ, buffet lẩu nướng, bò nhúng giấm, bò sốt hàu',
  },
  {
    id: 'an-vat',
    label: 'Quán ăn vặt',
    description:
      'Bánh tráng, cá viên chiên, xiên nướng, chè, tàu hũ, bánh xếp, donut, bánh tiêu, flan, bánh ngọt',
  },
  {
    id: 'quan-nuoc',
    label: 'Quán nước',
    description: 'Trà sữa, cà phê, milo dầm, sữa đậu nành, nước ép, sinh tố, rooftop bar/pub uống nước',
  },
  {
    id: 'vui-choi',
    label: 'Quán vui chơi',
    description: 'Rạp chiếu phim, boardgame cafe, phòng game, Nintendo Switch, studio chụp ảnh, giải trí',
  },
  {
    id: 'khac',
    label: 'Khác',
    description: 'Các địa điểm khác không thuộc các nhóm trên',
  },
];

const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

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

function fallbackClassifyByKeywords(name, address = '', note = '') {
  const text = `${name} ${address} ${note}`.normalize('NFC').toLowerCase();

  if (
    /(game|nintendo|switch|boardgame|galaxy|cgv|lotte cinema|rạp|karaoke|billiards|bi-a|studio|photobooth|vui chơi)/.test(
      text
    )
  ) {
    return 'vui-choi';
  }
  if (
    /(lẩu|lấu|nướng|bbq|sốt hàu|nhúng giấm)/.test(text) &&
    !/(xiên nướng|xiên thịt nướng)/.test(text)
  ) {
    return 'lau-nuong';
  }
  if (
    /(trà sữa|tea|coffee|cà phê|cafe|milo|sữa đậu nành|rooftop|matcha|sinh tố|nước ép)/.test(
      text
    ) &&
    !/(boardgame|flan|ăn vặt)/.test(text)
  ) {
    return 'quan-nuoc';
  }
  if (
    /(ăn vặt|cá viên|xiên|bánh tráng|bánh tiêu|bánh xếp|bánh bò|bánh trứng|bánh bèo|donut|flan|chè|tàu hũ|tàu hủ|hoành thánh|nem chua|chả lụi|sầu riêng|snack|mini food)/.test(
      text
    )
  ) {
    return 'an-vat';
  }
  if (
    /(bún|phở|cơm|mì|hủ tiếu|gà rán|chicken|pizza|hamburger|ốc|omurice|món nhật|đặc sản|cá tai tượng|bunsik|chú em quán|bánh mì)/.test(
      text
    )
  ) {
    return 'mon-chinh';
  }

  return 'khac';
}

async function classifyBatchWithGemini(items, apiKey) {
  const categoryGuide = CATEGORIES.map((c) => `- "${c.id}" (${c.label}): ${c.description}`).join('\n');
  const serializedItems = items.map((item) => ({
    id: item.id,
    name: item.name,
    address: item.address || '',
    note: item.note || '',
  }));

  const prompt = [
    'Bạn là trợ lý phân loại địa điểm ăn uống / vui chơi tại Việt Nam.',
    'Hãy phân loại TỪNG quán trong danh sách JSON bên dưới vào ĐÚNG 1 mã category:',
    categoryGuide,
    '',
    'Danh sách quán:',
    JSON.stringify(serializedItems, null, 2),
    '',
    'Chỉ trả về JSON array hợp lệ theo đúng cấu trúc: [{"id": "<id>", "category": "<category_id>"}]',
  ].join('\n');

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
  const parsed = JSON.parse(rawText);
  const resultMap = new Map();

  if (Array.isArray(parsed)) {
    for (const entry of parsed) {
      if (entry && typeof entry.id === 'string' && CATEGORY_MAP.has(entry.category)) {
        resultMap.set(entry.id, entry.category);
      }
    }
  }

  return resultMap;
}

loadEnvFiles(process.cwd());

const databaseUrl =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_luew6niNLh7k@ep-hidden-darkness-a1mgznkm-pooler.ap-southeast-1.aws.neon.tech/MenuJoshua?sslmode=require&channel_binding=require';

const sql = neon(databaseUrl);

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const forceAll = process.argv.includes('--force');
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error('Missing GEMINI_API_KEY in .env or .env.local');
  }

  console.log('Connecting to Neon Postgres DB...');

  if (!dryRun) {
    await sql`
      ALTER TABLE restaurants
      ADD COLUMN IF NOT EXISTS category VARCHAR(32) NOT NULL DEFAULT '';
    `;
  }

  let rows;
  try {
    rows = await sql`
      SELECT id, name, address, note, category
      FROM restaurants
      ORDER BY created_at DESC;
    `;
  } catch (err) {
    if (dryRun) {
      rows = await sql`
        SELECT id, name, address, note, NULL::varchar AS category
        FROM restaurants
        ORDER BY created_at DESC;
      `;
    } else {
      throw err;
    }
  }

  const targets = forceAll
    ? rows
    : rows.filter((r) => !r.category || !CATEGORY_MAP.has(String(r.category).trim()));

  console.log(`Total restaurants: ${rows.length} | To classify: ${targets.length}`);
  if (targets.length === 0) {
    console.log('All restaurants are already classified. Use --force to re-classify.');
    return;
  }

  let updated = 0;

  for (let start = 0; start < targets.length; start += BATCH_SIZE) {
    const batch = targets.slice(start, start + BATCH_SIZE);
    console.log(
      `\nClassifying batch ${Math.floor(start / BATCH_SIZE) + 1}/${Math.ceil(targets.length / BATCH_SIZE)} (${batch.length} items) with ${GEMINI_MODEL}...`
    );

    let batchMap = new Map();
    try {
      batchMap = await classifyBatchWithGemini(batch, apiKey);
    } catch (err) {
      console.error('Batch Gemini call failed, falling back to keywords for this batch:', err.message);
    }

    for (let i = 0; i < batch.length; i += 1) {
      const row = batch[i];
      const idx = start + i + 1;
      const category =
        batchMap.get(row.id) || fallbackClassifyByKeywords(row.name, row.address, row.note);
      const label = CATEGORY_MAP.get(category)?.label || category;

      if (dryRun) {
        console.log(`~ [${idx}/${targets.length}] ${row.name} -> ${category} (${label})`);
        updated += 1;
        continue;
      }

      await sql`
        UPDATE restaurants
        SET category = ${category}
        WHERE id = ${row.id};
      `;

      updated += 1;
      console.log(`✓ [${idx}/${targets.length}] ${row.name} -> ${category} (${label})`);
    }
  }

  console.log(`\n✓ Done! ${dryRun ? 'Previewed' : 'Classified & updated'} ${updated}/${targets.length} restaurant(s).`);
}

main().catch((err) => {
  console.error('Classification failed:', err);
  process.exit(1);
});
