/**
 * Parse restaurant name, address, and coordinates from Google Maps URLs or plain "lat, lng" text.
 */
export function parseGoogleMapsUrl(url: string): {
  name?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  cleanUrl: string;
} {
  const trimmed = url.trim();
  if (!trimmed) {
    return { cleanUrl: '' };
  }

  let name: string | undefined;
  let address: string | undefined;
  let latitude: number | undefined;
  let longitude: number | undefined;

  const isValidCoords = (lat: number, lng: number) =>
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180;

  // Handle plain "lat, lng" coordinate input
  const plainCoordsMatch = trimmed.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (plainCoordsMatch) {
    const lat = Number.parseFloat(plainCoordsMatch[1]);
    const lng = Number.parseFloat(plainCoordsMatch[2]);
    if (isValidCoords(lat, lng)) {
      return {
        latitude: lat,
        longitude: lng,
        cleanUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      };
    }
  }

  // Prefer exact pin coordinates (!3d...!4d...) over viewport center (@lat,lng)
  const exactPinMatch = trimmed.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (exactPinMatch) {
    const lat = Number.parseFloat(exactPinMatch[1]);
    const lng = Number.parseFloat(exactPinMatch[2]);
    if (isValidCoords(lat, lng)) {
      latitude = lat;
      longitude = lng;
    }
  }

  if (latitude === undefined || longitude === undefined) {
    const atMatch = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) {
      const lat = Number.parseFloat(atMatch[1]);
      const lng = Number.parseFloat(atMatch[2]);
      if (isValidCoords(lat, lng)) {
        latitude = lat;
        longitude = lng;
      }
    }
  }

  try {
    const urlObj = new URL(trimmed);

    // Format 1: https://www.google.com/maps/place/Pho+Thin+13+Lo+Duc/@21.018,...
    if (urlObj.pathname.includes('/place/')) {
      const placePart = urlObj.pathname.split('/place/')[1];
      if (placePart) {
        const rawPlace = placePart.split('/')[0];
        const decoded = decodeURIComponent(rawPlace.replace(/\+/g, ' '));
        if (decoded.includes(',')) {
          const parts = decoded.split(',');
          name = parts[0].trim();
          address = parts.slice(1).join(',').trim();
        } else {
          name = decoded.trim();
        }
      }
    } else if (urlObj.pathname.includes('/search/')) {
      const searchPart = urlObj.pathname.split('/search/')[1];
      if (searchPart) {
        const rawSearch = searchPart.split('/')[0];
        const decoded = decodeURIComponent(rawSearch.replace(/\+/g, ' ')).trim();
        const searchCoords = decoded.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
        if (searchCoords && latitude === undefined) {
          const lat = Number.parseFloat(searchCoords[1]);
          const lng = Number.parseFloat(searchCoords[2]);
          if (isValidCoords(lat, lng)) {
            latitude = lat;
            longitude = lng;
          }
        } else {
          name = decoded;
        }
      }
    }

    const qParam =
      urlObj.searchParams.get('q') ||
      urlObj.searchParams.get('query') ||
      urlObj.searchParams.get('ll');
    if (qParam) {
      const decoded = decodeURIComponent(qParam.replace(/\+/g, ' ')).trim();
      const qCoords = decoded.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
      if (qCoords) {
        const lat = Number.parseFloat(qCoords[1]);
        const lng = Number.parseFloat(qCoords[2]);
        if (isValidCoords(lat, lng)) {
          latitude = lat;
          longitude = lng;
        }
      } else if (!name) {
        if (decoded.includes(',')) {
          const parts = decoded.split(',');
          name = parts[0].trim();
          address = parts.slice(1).join(',').trim();
        } else {
          name = decoded;
        }
      }
    }
  } catch {
    const placeMatch = trimmed.match(/\/place\/([^/@?]+)/);
    if (placeMatch && placeMatch[1]) {
      name = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
    }
  }

  return {
    name: name || undefined,
    address: address || undefined,
    latitude,
    longitude,
    cleanUrl: trimmed,
  };
}

/**
 * Build the best Google Maps URL for a single restaurant, preferring saved mapUrl or coordinates.
 */
export function getRestaurantMapsUrl(restaurant: {
  name: string;
  address?: string;
  mapUrl?: string;
  latitude?: number;
  longitude?: number;
}): string {
  if (restaurant.mapUrl && /^https?:\/\//i.test(restaurant.mapUrl.trim())) {
    return restaurant.mapUrl.trim();
  }
  if (
    typeof restaurant.latitude === 'number' &&
    typeof restaurant.longitude === 'number' &&
    Number.isFinite(restaurant.latitude) &&
    Number.isFinite(restaurant.longitude)
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${restaurant.latitude},${restaurant.longitude}`;
  }
  const query = encodeURIComponent(`${restaurant.name} ${restaurant.address || ''}`.trim());
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/**
 * Build a multi-stop Google Maps Directions URL starting from Stop 1 using two-wheeler mode.
 */
export function buildGoogleMapsMultiStopUrl(
  stops: { name: string; address?: string; latitude?: number; longitude?: number }[]
): string {
  const queries = stops
    .map((stop) => {
      if (
        typeof stop.latitude === 'number' &&
        typeof stop.longitude === 'number' &&
        Number.isFinite(stop.latitude) &&
        Number.isFinite(stop.longitude)
      ) {
        return `${stop.latitude},${stop.longitude}`;
      }
      return `${stop.name} ${stop.address || ''}`.trim();
    })
    .filter(Boolean);

  if (queries.length === 0) {
    return 'https://www.google.com/maps';
  }

  const params = new URLSearchParams({
    api: '1',
    travelmode: 'two-wheeler',
  });

  if (queries.length === 1) {
    params.set('destination', queries[0]);
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  params.set('origin', queries[0]);
  params.set('destination', queries[queries.length - 1]);

  if (queries.length > 2) {
    params.set('waypoints', queries.slice(1, -1).join('|'));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
