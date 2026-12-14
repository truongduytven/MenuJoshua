import { parseGoogleMapsUrl } from '@/lib/gmaps-parser';
import { DEFAULT_PROVINCE_ID, getProvinceLabel, normalizeProvinceId } from '@/lib/provinces';

const USER_AGENT = 'MenuJoshuaApp/1.0 (+https://menu-food.joshuatools.dev)';

export const PROVINCE_CENTERS: Record<string, { lat: number; lon: number }> = {
  '01': { lat: 21.0285, lon: 105.8542 },
  '04': { lat: 22.6663, lon: 106.2522 },
  '08': { lat: 21.8233, lon: 105.218 },
  '11': { lat: 21.386, lon: 103.016 },
  '12': { lat: 22.3964, lon: 103.4582 },
  '14': { lat: 21.3256, lon: 103.9188 },
  '15': { lat: 22.4809, lon: 103.9755 },
  '19': { lat: 21.5672, lon: 105.8252 },
  '20': { lat: 21.8537, lon: 106.7615 },
  '22': { lat: 20.9599, lon: 107.0425 },
  '24': { lat: 21.1861, lon: 106.0763 },
  '25': { lat: 21.3227, lon: 105.402 },
  '31': { lat: 20.8449, lon: 106.6881 },
  '33': { lat: 20.6464, lon: 106.0511 },
  '37': { lat: 20.2506, lon: 105.9745 },
  '38': { lat: 19.8067, lon: 105.7852 },
  '40': { lat: 18.6796, lon: 105.6813 },
  '42': { lat: 18.3559, lon: 105.8877 },
  '44': { lat: 16.8163, lon: 107.1003 },
  '46': { lat: 16.4637, lon: 107.5909 },
  '48': { lat: 16.0544, lon: 108.2022 },
  '51': { lat: 15.1214, lon: 108.8044 },
  '52': { lat: 13.9833, lon: 108.0 },
  '56': { lat: 12.2388, lon: 109.1967 },
  '66': { lat: 12.6667, lon: 108.05 },
  '68': { lat: 11.9404, lon: 108.4583 },
  '75': { lat: 10.9465, lon: 106.8427 },
  '79': { lat: 10.7769, lon: 106.7009 },
  '80': { lat: 11.3352, lon: 106.1099 },
  '82': { lat: 10.4602, lon: 105.6329 },
  '86': { lat: 10.2537, lon: 105.9722 },
  '91': { lat: 10.3864, lon: 105.4352 },
  '92': { lat: 10.0452, lon: 105.7469 },
  '96': { lat: 9.1768, lon: 105.1524 },
};

export interface ResolvedMapInfo {
  mapUrl: string;
  address: string;
  latitude?: number;
  longitude?: number;
  province?: string;
  suggestedName?: string;
}

function cleanVietnameseAddressForGeocode(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(tầng|lầu|gần|đối diện|sát bên|ngã\s*\d+|cuối đường|dưới chung cư)\b[^,]*/gi, ' ')
    .replace(/\b\d{5,6}\b/g, ' ')
    .replace(/\b(việt nam|vietnam)\b/gi, ' ')
    .replace(/\s*,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .trim();
}

function extractLocationTokens(text: string): string[] {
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

function scoreCandidate(candidateText: string, queryTokens: string[]): number {
  const hay = candidateText.normalize('NFC').toLowerCase();
  let score = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) score += 1;
  }
  return score;
}

function formatReverseAddress(data: any): { address: string; province?: string } {
  const addr = data?.address || {};
  const roadPart = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
  const wardPart = addr.suburb || addr.quarter || addr.village || addr.town || '';
  const districtPart = addr.city_district || addr.county || '';
  const cityPart = addr.city || addr.state || addr.province || '';

  const parts = [roadPart, wardPart, districtPart, cityPart]
    .map((p) => String(p || '').trim())
    .filter(Boolean);

  // Deduplicate adjacent identical labels
  const deduped: string[] = [];
  for (const p of parts) {
    if (!deduped.some((existing) => existing.toLowerCase() === p.toLowerCase())) {
      deduped.push(p);
    }
  }

  const formatted =
    deduped.length > 0
      ? deduped.join(', ')
      : String(data?.display_name || '')
          .replace(/,\s*\d{5,6}\s*,/g, ',')
          .replace(/,\s*Việt Nam$/i, '')
          .trim();

  const provinceSource = cityPart || addr.state || addr.province;
  const province = provinceSource ? normalizeProvinceId(provinceSource) : undefined;

  return { address: formatted, province };
}

/**
 * Reverse geocode (lat, lng) into a clean Vietnamese text address and province ID.
 */
export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number
): Promise<{ address: string; province?: string }> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        latitude
      )}&lon=${encodeURIComponent(longitude)}&accept-language=vi`,
      {
        headers: { 'User-Agent': USER_AGENT },
      }
    );
    if (!res.ok) return { address: '' };
    const data = await res.json();
    return formatReverseAddress(data);
  } catch (err) {
    console.warn('Reverse geocode failed:', err);
    return { address: '' };
  }
}

/**
 * Forward geocode a Vietnamese address/name into coordinates and Google Maps link.
 */
export async function geocodeAddressToCoords(input: {
  name?: string;
  address?: string;
  province?: string;
}): Promise<{ latitude: number; longitude: number; mapUrl: string } | null> {
  const provinceId = normalizeProvinceId(input.province || DEFAULT_PROVINCE_ID);
  const center = PROVINCE_CENTERS[provinceId] || PROVINCE_CENTERS[DEFAULT_PROVINCE_ID];
  const provinceLabel = getProvinceLabel(provinceId);

  const cleanedAddress = cleanVietnameseAddressForGeocode(input.address || '');
  const cleanedName = cleanVietnameseAddressForGeocode(input.name || '');

  const candidateQueries = Array.from(
    new Set(
      [
        cleanedAddress ? `${cleanedAddress}, ${provinceLabel}` : '',
        cleanedAddress,
        cleanedName && cleanedAddress ? `${cleanedName}, ${cleanedAddress}` : '',
        cleanedName ? `${cleanedName}, ${provinceLabel}` : '',
      ].filter((q) => q.length >= 3)
    )
  );

  const tokens = extractLocationTokens(`${cleanedAddress} ${cleanedName}`);

  // 1. Try Photon with province center bias first
  for (const query of candidateQueries) {
    try {
      const res = await fetch(
        `https://photon.komoot.io/api/?limit=5&lat=${center.lat}&lon=${center.lon}&q=${encodeURIComponent(
          query
        )}`,
        { headers: { 'User-Agent': USER_AGENT } }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      const vnFeatures = features.filter(
        (f: any) =>
          !f?.properties?.countrycode ||
          String(f.properties.countrycode).toUpperCase() === 'VN'
      );
      if (vnFeatures.length === 0) continue;

      let best = vnFeatures[0];
      let bestScore = -1;
      for (const feat of vnFeatures) {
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
          };
        }
      }
    } catch {
      // Fall through to next query / Nominatim
    }
  }

  // 2. Fallback to Nominatim with candidate scoring
  for (const query of candidateQueries) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&limit=5&accept-language=vi&q=${encodeURIComponent(
          query
        )}`,
        { headers: { 'User-Agent': USER_AGENT } }
      );
      if (!res.ok) continue;
      const results = await res.json();
      if (!Array.isArray(results) || results.length === 0) continue;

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
        };
      }
    } catch {
      // Try next query
    }
  }

  return null;
}

/**
 * Resolve any Google Maps URL (including shortened maps.app.goo.gl links) or coordinate string
 * into coordinates, clean Vietnamese text address, province, and optional place name.
 */
export async function resolveGoogleMapsInput(rawInput: string): Promise<ResolvedMapInfo> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập link Google Maps hoặc tọa độ.');
  }

  let resolvedUrl = trimmed;
  let parsed = parseGoogleMapsUrl(trimmed);

  // Follow redirects for shortened / web Google Maps URLs if coordinates are not yet extracted
  if (
    /^https?:\/\//i.test(trimmed) &&
    (parsed.latitude === undefined || parsed.longitude === undefined)
  ) {
    try {
      let currentUrl = trimmed;
      let finalHtml = '';

      // Follow up to 5 redirect hops without a browser User-Agent so maps.app.goo.gl returns 302 location directly
      for (let hop = 0; hop < 5; hop += 1) {
        const res = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          headers: { 'Accept-Language': 'vi,en;q=0.9' },
        });
        const location = res.headers.get('location');
        if (res.status >= 300 && res.status < 400 && location) {
          currentUrl = new URL(location, currentUrl).toString();
          resolvedUrl = currentUrl;
          parsed = parseGoogleMapsUrl(currentUrl);
          if (parsed.latitude !== undefined && parsed.longitude !== undefined) {
            break;
          }
          continue;
        }
        if (res.url && res.url !== currentUrl) {
          resolvedUrl = res.url;
          parsed = parseGoogleMapsUrl(res.url);
        }
        if (parsed.latitude === undefined || parsed.longitude === undefined) {
          finalHtml = await res.text().catch(() => '');
        }
        break;
      }

      // If coordinates still aren't in URL, inspect HTML meta/pin patterns
      if (parsed.latitude === undefined || parsed.longitude === undefined) {
        const html = finalHtml;
        const pinInHtml =
          html.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ||
          html.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
          html.match(/center=(-?\d+\.\d+)%2C(-?\d+\.\d+)/);
        if (pinInHtml) {
          const lat = Number.parseFloat(pinInHtml[1]);
          const lng = Number.parseFloat(pinInHtml[2]);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            parsed.latitude = lat;
            parsed.longitude = lng;
          }
        }
        if (!parsed.name) {
          const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
          if (ogTitle?.[1] && !/google maps/i.test(ogTitle[1])) {
            parsed.name = ogTitle[1].split('·')[0].trim();
          }
        }
      }
    } catch (err) {
      console.warn('Could not follow Google Maps URL redirect:', err);
    }
  }

  let latitude = parsed.latitude;
  let longitude = parsed.longitude;
  let address = parsed.address || '';
  let province: string | undefined;

  if (latitude !== undefined && longitude !== undefined) {
    const reversed = await reverseGeocodeCoords(latitude, longitude);
    if (reversed.address) {
      address = reversed.address;
    }
    if (reversed.province) {
      province = reversed.province;
    }
  } else if (parsed.name || parsed.address) {
    const geocoded = await geocodeAddressToCoords({
      name: parsed.name,
      address: parsed.address,
    });
    if (geocoded) {
      latitude = geocoded.latitude;
      longitude = geocoded.longitude;
      const reversed = await reverseGeocodeCoords(latitude, longitude);
      if (reversed.address && !address) {
        address = reversed.address;
      }
      if (reversed.province) {
        province = reversed.province;
      }
    }
  }

  if (latitude === undefined && longitude === undefined && !address && !parsed.name) {
    throw new Error(
      'Không trích xuất được tọa độ hoặc địa chỉ từ link Google Maps này. Vui lòng thử link đầy đủ hoặc tọa độ.'
    );
  }

  return {
    mapUrl: /^https?:\/\//i.test(resolvedUrl) ? resolvedUrl : parsed.cleanUrl,
    address,
    latitude,
    longitude,
    province,
    suggestedName: parsed.name,
  };
}
