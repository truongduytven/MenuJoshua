export interface Province {
  id: string;
  label: string;
}

export const DEFAULT_PROVINCE_ID = '79';

export const PROVINCES: Province[] = [
  { id: '01', label: 'Thành phố Hà Nội' },
  { id: '04', label: 'Tỉnh Cao Bằng' },
  { id: '08', label: 'Tỉnh Tuyên Quang' },
  { id: '11', label: 'Tỉnh Điện Biên' },
  { id: '12', label: 'Tỉnh Lai Châu' },
  { id: '14', label: 'Tỉnh Sơn La' },
  { id: '15', label: 'Tỉnh Lào Cai' },
  { id: '19', label: 'Tỉnh Thái Nguyên' },
  { id: '20', label: 'Tỉnh Lạng Sơn' },
  { id: '22', label: 'Tỉnh Quảng Ninh' },
  { id: '24', label: 'Tỉnh Bắc Ninh' },
  { id: '25', label: 'Tỉnh Phú Thọ' },
  { id: '31', label: 'Thành phố Hải Phòng' },
  { id: '33', label: 'Tỉnh Hưng Yên' },
  { id: '37', label: 'Tỉnh Ninh Bình' },
  { id: '38', label: 'Tỉnh Thanh Hóa' },
  { id: '40', label: 'Tỉnh Nghệ An' },
  { id: '42', label: 'Tỉnh Hà Tĩnh' },
  { id: '44', label: 'Tỉnh Quảng Trị' },
  { id: '46', label: 'Thành phố Huế' },
  { id: '48', label: 'Thành phố Đà Nẵng' },
  { id: '51', label: 'Tỉnh Quảng Ngãi' },
  { id: '52', label: 'Tỉnh Gia Lai' },
  { id: '56', label: 'Tỉnh Khánh Hòa' },
  { id: '66', label: 'Tỉnh Đắk Lắk' },
  { id: '68', label: 'Tỉnh Lâm Đồng' },
  { id: '75', label: 'Tỉnh Đồng Nai' },
  { id: '79', label: 'Thành phố Hồ Chí Minh' },
  { id: '80', label: 'Tỉnh Tây Ninh' },
  { id: '82', label: 'Tỉnh Đồng Tháp' },
  { id: '86', label: 'Tỉnh Vĩnh Long' },
  { id: '91', label: 'Tỉnh An Giang' },
  { id: '92', label: 'Thành phố Cần Thơ' },
  { id: '96', label: 'Tỉnh Cà Mau' },
];

const PROVINCE_BY_ID = new Map(PROVINCES.map((p) => [p.id, p]));

const HCM_ALIASES = new Set(['hcm', 'tphcm', 'tp hcm', 'tp.hcm', 'ho chi minh', 'hồ chí minh', 'sai gon', 'sài gòn']);

function normalizeText(input: string): string {
  return input
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/^(thành phố|tỉnh|tp\.?)\s+/i, '');
}

/**
 * Normalize an incoming province id or name to a valid province id, defaulting to TP.HCM ('79').
 */
export function normalizeProvinceId(value?: string | null): string {
  if (!value) return DEFAULT_PROVINCE_ID;
  const trimmed = String(value).normalize('NFC').trim();
  if (!trimmed) return DEFAULT_PROVINCE_ID;

  if (PROVINCE_BY_ID.has(trimmed)) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (HCM_ALIASES.has(lower)) {
    return DEFAULT_PROVINCE_ID;
  }

  const stripped = normalizeText(trimmed);
  for (const province of PROVINCES) {
    if (
      province.label.toLowerCase() === lower ||
      normalizeText(province.label) === stripped
    ) {
      return province.id;
    }
  }

  return DEFAULT_PROVINCE_ID;
}

/**
 * Get the display label for a province id (defaults to Thành phố Hồ Chí Minh).
 */
export function getProvinceLabel(provinceId?: string | null): string {
  const id = normalizeProvinceId(provinceId);
  return PROVINCE_BY_ID.get(id)?.label || 'Thành phố Hồ Chí Minh';
}
