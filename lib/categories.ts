export type CategoryId =
  | 'mon-chinh'
  | 'lau-nuong'
  | 'an-vat'
  | 'quan-nuoc'
  | 'vui-choi'
  | 'khac';

export interface CategoryDefinition {
  id: CategoryId;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
}

export const DEFAULT_CATEGORY_ID: CategoryId = 'khac';

export const CATEGORIES: CategoryDefinition[] = [
  {
    id: 'mon-chinh',
    label: 'Quán món ăn chính',
    shortLabel: 'Món ăn chính',
    description: 'Cơm, bún, phở, mì, hủ tiếu, bún đậu, gà rán, pizza, burger, ốc, đặc sản ăn no',
    badgeClass:
      'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  {
    id: 'lau-nuong',
    label: 'Quán lẩu & nướng',
    shortLabel: 'Lẩu & Nướng',
    description: 'Lẩu, đồ nướng BBQ, buffet lẩu nướng, bò nhúng giấm, bò sốt hàu',
    badgeClass:
      'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  },
  {
    id: 'an-vat',
    label: 'Quán ăn vặt',
    shortLabel: 'Ăn vặt',
    description: 'Bánh tráng, cá viên chiên, xiên nướng, chè, tàu hũ, bánh xếp, donut, bánh tiêu, flan, bánh ngọt',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  },
  {
    id: 'quan-nuoc',
    label: 'Quán nước',
    shortLabel: 'Quán nước',
    description: 'Trà sữa, cà phê, milo dầm, sữa đậu nành, nước ép, sinh tố, rooftop bar/pub uống nước',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  },
  {
    id: 'vui-choi',
    label: 'Quán vui chơi',
    shortLabel: 'Vui chơi',
    description: 'Rạp chiếu phim, boardgame cafe, phòng game, Nintendo Switch, studio chụp ảnh, giải trí',
    badgeClass:
      'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
  },
  {
    id: 'khac',
    label: 'Khác',
    shortLabel: 'Khác',
    description: 'Các địa điểm khác không thuộc các nhóm trên',
    badgeClass:
      'bg-stone-500/12 text-stone-700 dark:text-stone-300 border-stone-500/25',
  },
];

const CATEGORY_BY_ID = new Map<string, CategoryDefinition>(
  CATEGORIES.map((c) => [c.id, c])
);

/**
 * Check if a string matches a known CategoryId.
 */
export function isValidCategoryId(value?: string | null): value is CategoryId {
  return typeof value === 'string' && CATEGORY_BY_ID.has(value.trim());
}

/**
 * Normalize a category ID or Vietnamese label to a valid CategoryId.
 */
export function normalizeCategoryId(value?: string | null): CategoryId {
  if (!value) return DEFAULT_CATEGORY_ID;
  const trimmed = String(value).normalize('NFC').trim();
  if (!trimmed) return DEFAULT_CATEGORY_ID;

  if (CATEGORY_BY_ID.has(trimmed)) {
    return trimmed as CategoryId;
  }

  const lower = trimmed.toLowerCase();
  for (const cat of CATEGORIES) {
    if (
      cat.label.toLowerCase() === lower ||
      cat.shortLabel.toLowerCase() === lower
    ) {
      return cat.id;
    }
  }

  return DEFAULT_CATEGORY_ID;
}

/**
 * Get display metadata for a category ID.
 */
export function getCategoryMeta(categoryId?: string | null): CategoryDefinition {
  const normalized = normalizeCategoryId(categoryId);
  return CATEGORY_BY_ID.get(normalized) || CATEGORIES[CATEGORIES.length - 1];
}

/**
 * Lightweight deterministic keyword fallback if AI classification is unavailable.
 */
export function fallbackClassifyByKeywords(
  name: string,
  address = '',
  note = ''
): CategoryId {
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
