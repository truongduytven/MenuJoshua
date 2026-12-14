import {
  CATEGORIES,
  CategoryId,
  fallbackClassifyByKeywords,
  getCategoryMeta,
  isValidCategoryId,
  normalizeCategoryId,
} from '@/lib/categories';
import { getProvinceLabel, normalizeProvinceId } from '@/lib/provinces';
import {
  Restaurant,
  RouteStop,
  RouteStyle,
  RouteSuggestRequest,
  SuggestedRoute,
} from '@/types/restaurant';

const GEMINI_MODEL = 'gemini-2.5-flash';

export interface ClassifyRestaurantInput {
  name: string;
  address?: string;
  note?: string;
}

function buildCategoryGuide(): string {
  return CATEGORIES.map((c) => `- "${c.id}" (${c.label}): ${c.description}`).join('\n');
}

/**
 * Call Gemini API to classify a single restaurant into one of the defined CategoryId values.
 */
export async function classifyRestaurantWithGemini(
  input: ClassifyRestaurantInput
): Promise<CategoryId> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const name = (input.name || '').trim();
  const address = (input.address || '').trim();
  const note = (input.note || '').trim();

  if (!name) return 'khac';

  if (!apiKey) {
    console.warn('GEMINI_API_KEY is missing, using keyword fallback classification.');
    return fallbackClassifyByKeywords(name, address, note);
  }

  const prompt = [
    'Bạn là trợ lý phân loại địa điểm ăn uống / vui chơi tại Việt Nam.',
    'Hãy phân loại quán sau vào ĐÚNG 1 mã category trong danh sách bên dưới:',
    buildCategoryGuide(),
    '',
    'Thông tin quán:',
    `- Tên quán: ${name}`,
    address ? `- Địa chỉ: ${address}` : null,
    note ? `- Ghi chú: ${note}` : null,
    '',
    'Chỉ trả về JSON hợp lệ theo dạng: {"category": "<category_id>"}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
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
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText);
    const candidate = parsed?.category;

    if (isValidCategoryId(candidate)) {
      return candidate;
    }

    const normalized = normalizeCategoryId(candidate);
    if (normalized !== 'khac' || candidate === 'khac') {
      return normalized;
    }

    return fallbackClassifyByKeywords(name, address, note);
  } catch (error) {
    console.error('Gemini classification failed, falling back to keywords:', error);
    return fallbackClassifyByKeywords(name, address, note);
  }
}

const ROUTE_STYLE_GUIDE: Record<RouteStyle, { label: string; sequenceHint: string; categoryOrder: CategoryId[] }> = {
  'combo-day': {
    label: 'Ăn no → Nước/Ăn vặt → Vui chơi',
    sequenceHint:
      'Chặng đầu ưu tiên món ăn chính hoặc lẩu/nướng để ăn no; tiếp theo là quán nước hoặc ăn vặt tráng miệng; chặng cuối là quán vui chơi (hoặc nước/ăn vặt nếu thiếu quán vui chơi).',
    categoryOrder: ['mon-chinh', 'lau-nuong', 'quan-nuoc', 'an-vat', 'vui-choi'],
  },
  'food-tour': {
    label: 'Food Tour ăn vặt & đồ uống',
    sequenceHint:
      'Chuỗi nhiều quán ăn vặt đặc sắc xen kẽ quán nước mát giải khát nằm gần nhau để đi ăn liên hoàn không bị ngán.',
    categoryOrder: ['an-vat', 'quan-nuoc', 'an-vat', 'mon-chinh'],
  },
  'date-night': {
    label: 'Hẹn hò buổi tối',
    sequenceHint:
      'Bắt đầu bằng quán lẩu/nướng hoặc món ăn chính không gian ngon, tiếp nối bằng quán nước/rooftop/ăn vặt nhẹ hoặc vui chơi buổi tối.',
    categoryOrder: ['lau-nuong', 'mon-chinh', 'quan-nuoc', 'vui-choi', 'an-vat'],
  },
  'smart-random': {
    label: 'Ngẫu nhiên thuận đường',
    sequenceHint:
      'Phối hợp đa dạng giữa các phân loại khác nhau nhưng ưu tiên cao nhất là các địa chỉ nằm gần nhau (cùng quận/phường/tuyến đường).',
    categoryOrder: ['mon-chinh', 'quan-nuoc', 'an-vat', 'lau-nuong', 'vui-choi'],
  },
};

function selectRouteCandidates(
  allRestaurants: Restaurant[],
  request: RouteSuggestRequest
): { candidates: Restaurant[]; relaxedFilterNote?: string } {
  const provincePool =
    request.province === 'all'
      ? allRestaurants
      : allRestaurants.filter((r) => normalizeProvinceId(r.province) === request.province);

  const provinceLabel =
    request.province === 'all' ? 'tất cả tỉnh thành' : getProvinceLabel(request.province);

  let preferredPool = provincePool;
  if (request.preference === 'uneaten') {
    preferredPool = provincePool.filter((r) => !r.eaten);
  } else if (request.preference === 'favorite') {
    preferredPool = provincePool.filter((r) => r.isFavorite);
  }

  if (preferredPool.length >= request.stopsCount) {
    return { candidates: preferredPool };
  }

  // Auto-relax preference within the same province when matches < stopsCount
  if (provincePool.length > preferredPool.length) {
    const prefText =
      request.preference === 'uneaten'
        ? 'quán chưa thử'
        : request.preference === 'favorite'
        ? 'quán yêu thích'
        : 'bộ lọc';
    const relaxedFilterNote =
      preferredPool.length === 0
        ? `Chưa có ${prefText} tại ${provinceLabel}, hệ thống đã mở rộng sang các quán khác cùng khu vực.`
        : `Chỉ có ${preferredPool.length} ${prefText} tại ${provinceLabel}, hệ thống đã bổ sung thêm các quán khác cùng khu vực để đủ ${Math.min(request.stopsCount, provincePool.length)} chặng.`;

    const preferredIds = new Set(preferredPool.map((r) => r.id));
    const extras = provincePool.filter((r) => !preferredIds.has(r.id));
    return {
      candidates: [...preferredPool, ...extras],
      relaxedFilterNote,
    };
  }

  // Final fallback if selected province itself has fewer than stopsCount restaurants
  if (provincePool.length < request.stopsCount && allRestaurants.length > provincePool.length) {
    const provinceIds = new Set(provincePool.map((r) => r.id));
    const extras = allRestaurants.filter((r) => !provinceIds.has(r.id));
    return {
      candidates: [...provincePool, ...extras],
      relaxedFilterNote: `${provinceLabel} hiện chỉ có ${provincePool.length} quán, hệ thống đã bổ sung thêm từ khu vực khác để đủ lộ trình.`,
    };
  }

  return { candidates: provincePool };
}

function fallbackBuildRoute(
  candidates: Restaurant[],
  request: RouteSuggestRequest,
  relaxedFilterNote?: string
): SuggestedRoute {
  const targetCount = Math.min(request.stopsCount, candidates.length);
  const styleMeta = ROUTE_STYLE_GUIDE[request.style] || ROUTE_STYLE_GUIDE['combo-day'];
  const picked: Restaurant[] = [];
  const usedIds = new Set<string>();

  for (let idx = 0; idx < targetCount; idx += 1) {
    const desiredCat = styleMeta.categoryOrder[idx % styleMeta.categoryOrder.length];
    const match =
      candidates.find((c) => !usedIds.has(c.id) && normalizeCategoryId(c.category) === desiredCat) ||
      candidates.find((c) => !usedIds.has(c.id));

    if (match) {
      usedIds.add(match.id);
      picked.push(match);
    }
  }

  const defaultTimeSlots = ['18:00 - 19:30', '19:45 - 20:45', '21:00 - 22:15', '22:30 - 23:30'];

  const stops: RouteStop[] = picked.map((res, idx) => {
    const catMeta = getCategoryMeta(res.category);
    return {
      stepOrder: idx + 1,
      restaurantId: res.id,
      roleLabel: catMeta.label,
      suggestedTime: defaultTimeSlots[idx] || `Chặng ${idx + 1}`,
      reason: `Phù hợp cho chặng ${idx + 1} (${catMeta.shortLabel})${res.address ? ` tại ${res.address}` : ''}.`,
      travelTip: idx < picked.length - 1 ? 'Di chuyển sang điểm tiếp theo bằng xe máy.' : undefined,
    };
  });

  return {
    title: `Lộ trình ${styleMeta.label}`,
    summary: `Gợi ý ${stops.length} điểm dừng được sắp xếp theo phong cách ${styleMeta.label.toLowerCase()}.`,
    ...(relaxedFilterNote ? { relaxedFilterNote } : {}),
    createdAt: new Date().toISOString(),
    request,
    stops,
  };
}

/**
 * Use Gemini AI to curate a multi-stop route from the user's saved restaurants.
 */
export async function suggestRouteWithGemini(
  allRestaurants: Restaurant[],
  request: RouteSuggestRequest
): Promise<SuggestedRoute> {
  const { candidates, relaxedFilterNote } = selectRouteCandidates(allRestaurants, request);

  if (candidates.length === 0) {
    throw new Error('Danh sách quán ăn hiện đang trống, hãy thêm ít nhất 2 quán trước nhé.');
  }

  const targetCount = Math.min(request.stopsCount, candidates.length);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return fallbackBuildRoute(candidates, request, relaxedFilterNote);
  }

  const styleMeta = ROUTE_STYLE_GUIDE[request.style] || ROUTE_STYLE_GUIDE['combo-day'];
  const candidateMap = new Map(candidates.map((c) => [c.id, c]));

  // Cap payload size cleanly while keeping variety
  const compactCandidates = candidates.slice(0, 80).map((c) => ({
    id: c.id,
    name: c.name,
    address: c.address,
    ...(typeof c.latitude === 'number' && typeof c.longitude === 'number'
      ? { latitude: c.latitude, longitude: c.longitude }
      : {}),
    category: getCategoryMeta(c.category).id,
    eaten: c.eaten,
    isFavorite: Boolean(c.isFavorite),
    note: c.note || '',
  }));

  const prompt = [
    'Bạn là trợ lý lên lịch trình ăn uống & vui chơi thông minh tại Việt Nam.',
    `Hãy chọn ĐÚNG ${targetCount} quán KHÁC NHAU từ danh sách JSON dưới đây để tạo thành 1 lộ trình đi chơi liên tiếp hợp lý nhất.`,
    '',
    'Yêu cầu của người dùng:',
    `- Phong cách lộ trình: ${styleMeta.label} (${styleMeta.sequenceHint})`,
    `- Ưu tiên quán: ${request.preference === 'uneaten' ? 'Ưu tiên quán chưa thử (eaten=false)' : request.preference === 'favorite' ? 'Ưu tiên quán yêu thích (isFavorite=true)' : 'Linh hoạt tất cả quán'}`,
    request.note?.trim() ? `- Ghi chú / khu vực mong muốn: ${request.note.trim()}` : null,
    '',
    'Nguyên tắc bắt buộc:',
    '1. CHỈ sử dụng `id` có trong danh sách bên dưới, tuyệt đối không tự tạo id hoặc quán mới.',
    '2. Chọn các quán có địa chỉ nằm GẦN NHAU (cùng quận/huyện/phường/TP. Thủ Đức hoặc cùng tuyến đường) để di chuyển xe máy thuận tiện.',
    '3. Sắp xếp theo đúng trình tự hợp lý (ăn chính/lẩu nướng -> ăn vặt/nước -> vui chơi), tránh cho 2 quán giống hệt nhau liền kề trừ khi là Food Tour.',
    '4. Viết lý do (reason) ngắn gọn tự nhiên (1 câu), gợi ý khung giờ (suggestedTime, vd "18:00 - 19:30") và mẹo di chuyển giữa các chặng (travelTip).',
    '',
    'Danh sách quán ứng viên:',
    JSON.stringify(compactCandidates),
    '',
    'Trả về JSON hợp lệ theo đúng cấu trúc:',
    '{',
    '  "title": "Tên lộ trình hấp dẫn ngắn gọn",',
    '  "summary": "Tóm tắt 1-2 câu về khu vực và lý do ghép lộ trình này",',
    '  "stops": [',
    '    {',
    '      "stepOrder": 1,',
    '      "restaurantId": "<id chính xác từ danh sách>",',
    '      "roleLabel": "Ví dụ: Khai vị ăn chính / Cà phê chill / Giải trí",',
    '      "suggestedTime": "18:00 - 19:30",',
    '      "reason": "Lý do chọn quán này cho chặng 1",',
    '      "travelTip": "Gợi ý di chuyển sang chặng tiếp theo (hoặc rỗng ở chặng cuối)"',
    '    }',
    '  ]',
    '}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.55,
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
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText);

    const validStops: RouteStop[] = [];
    const seenIds = new Set<string>();

    if (Array.isArray(parsed?.stops)) {
      for (const item of parsed.stops) {
        const resId = typeof item?.restaurantId === 'string' ? item.restaurantId.trim() : '';
        if (!resId || !candidateMap.has(resId) || seenIds.has(resId)) continue;
        seenIds.add(resId);
        const resObj = candidateMap.get(resId)!;
        validStops.push({
          stepOrder: validStops.length + 1,
          restaurantId: resId,
          roleLabel:
            typeof item.roleLabel === 'string' && item.roleLabel.trim()
              ? item.roleLabel.trim()
              : getCategoryMeta(resObj.category).label,
          suggestedTime:
            typeof item.suggestedTime === 'string' && item.suggestedTime.trim()
              ? item.suggestedTime.trim()
              : `Chặng ${validStops.length + 1}`,
          reason:
            typeof item.reason === 'string' && item.reason.trim()
              ? item.reason.trim()
              : `Phù hợp cho chặng ${validStops.length + 1}.`,
          travelTip:
            typeof item.travelTip === 'string' && item.travelTip.trim()
              ? item.travelTip.trim()
              : undefined,
        });
        if (validStops.length >= targetCount) break;
      }
    }

    // Top up if Gemini returned fewer valid unique stops than requested
    if (validStops.length < targetCount) {
      const backup = fallbackBuildRoute(
        candidates.filter((c) => !seenIds.has(c.id)),
        { ...request, stopsCount: (targetCount - validStops.length) as 2 | 3 | 4 },
        relaxedFilterNote
      );
      for (const extraStop of backup.stops) {
        validStops.push({
          ...extraStop,
          stepOrder: validStops.length + 1,
        });
        if (validStops.length >= targetCount) break;
      }
    }

    if (validStops.length === 0) {
      return fallbackBuildRoute(candidates, request, relaxedFilterNote);
    }

    return {
      title:
        typeof parsed?.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : `Lộ trình ${styleMeta.label}`,
      summary:
        typeof parsed?.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : `Gợi ý ${validStops.length} điểm dừng thuận đường.`,
      ...(relaxedFilterNote ? { relaxedFilterNote } : {}),
      createdAt: new Date().toISOString(),
      request,
      stops: validStops,
    };
  } catch (error) {
    console.error('Gemini route suggestion failed, falling back:', error);
    return fallbackBuildRoute(candidates, request, relaxedFilterNote);
  }
}
