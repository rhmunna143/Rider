export interface CoarseGeo {
  country: string | null;
  region: string | null;
  city: string | null;
}

/**
 * Extract only coarse country/region/city metadata from trusted edge/proxy
 * headers. Raw IP addresses are never returned or stored long term.
 */
export function extractCoarseGeo(headers: Headers): CoarseGeo {
  const country =
    headers.get('cf-ipcountry') ??
    headers.get('x-vercel-ip-country') ??
    headers.get('x-geo-country') ??
    null;

  const region =
    headers.get('cf-region') ??
    headers.get('x-vercel-ip-country-region') ??
    headers.get('x-geo-region') ??
    null;

  const city =
    headers.get('cf-ipcity') ??
    headers.get('x-vercel-ip-city') ??
    headers.get('x-geo-city') ??
    null;

  const clean = (val: string | null) => {
    if (!val) return null;
    const trimmed = decodeURIComponent(val).trim();
    if (!trimmed || trimmed === 'XX' || trimmed === 'T1') return null;
    return trimmed.slice(0, 64);
  };

  return {
    country: clean(country),
    region: clean(region),
    city: clean(city),
  };
}

/**
 * Derive an ephemeral, non-persisted identifier from proxy headers solely for
 * sliding-window Redis rate limiting keys.
 */
export function extractEphemeralRateKey(headers: Headers): string {
  const raw =
    headers.get('cf-connecting-ip') ??
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    headers.get('x-real-ip') ??
    'local';
  return raw.slice(0, 64);
}
