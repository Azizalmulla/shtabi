type LatLng = { lat: number; lng: number };

const FSQ_KEY = process.env.FOURSQUARE_SERVICE_KEY || process.env.FOURSQUARE_API_KEY || process.env.FSQ_API_KEY || process.env.FOURSQUARE_PLACES_API_KEY;

function assertKey() {
    if (!FSQ_KEY) throw new Error('Missing Foursquare API key (set FOURSQUARE_API_KEY)');
}

export type UniversalIntent = {
    rawQuery: string;
    wantsNear: boolean;
    wantsBest: boolean;
    wantsNow: boolean;
    regionOverrideText?: string;
};

export type EnrichedPlace = {
    placeId: string;
    name: string;
    address: string;
    primaryTypeText?: string;
    rating?: number;
    ratingCount?: number;
    priceLevel?: number;
    openNow?: boolean | null;
    openingHours?: {
        openNow?: boolean;
        weekdayDescriptions?: string[];
        periods?: Array<{
            open: { day: number; hour: number; minute: number };
            close?: { day: number; hour: number; minute: number };
        }>;
    };
    regularSecondaryOpeningHours?: Array<{
        openNow?: boolean;
        weekdayDescriptions?: string[];
        periods?: Array<{
            open: { day: number; hour: number; minute: number };
            close?: { day: number; hour: number; minute: number };
        }>;
    }>;
    etaText?: string | null;
    distanceText?: string | null;
    mapsUrl: string;
};

export type UniversalSearchResult = {
    places: EnrichedPlace[];
    usedSearchType: 'Text' | 'Nearby';
    radiusMeters?: number;
    expanded?: boolean;
    debug?: {
        usedTextQuery: string | null;
        biasCenter: { lat: number; lng: number } | null;
        biasRadiusM: number | null;
        expanded: boolean;
        finalCount: number;
        filteredOut: { irrelevant: number; duplicates: number };
        keptMinScore: number;
    };
};

async function fsqSearch(params: {
    query: string;
    ll?: LatLng;
    radius?: number;
    limit?: number;
    openNow?: boolean;
    sort?: 'DISTANCE' | 'RELEVANCE';
}) {
    assertKey();
    const url = new URL('https://places-api.foursquare.com/places/search');
    if (params.query) url.searchParams.set('query', params.query);
    if (params.ll) url.searchParams.set('ll', `${params.ll.lat},${params.ll.lng}`);
    if (params.radius) url.searchParams.set('radius', String(params.radius));
    url.searchParams.set('limit', String(params.limit ?? 20));
    if (typeof params.openNow === 'boolean') url.searchParams.set('open_now', params.openNow ? 'true' : 'false');

    const res = await fetch(url.toString(), {
        headers: {
            'Accept': 'application/json',
            'Authorization': `Bearer ${FSQ_KEY!}`,
            'User-Agent': 'Shtabi/1.0 (+contact@shtabi.app)',
            'Accept-Language': 'en',
            'X-Places-Api-Version': '2025-06-17',
        },
        cache: 'no-store' as any,
    });
    if (!res.ok) {
        throw new Error(`Foursquare search failed: ${res.status}`);
    }
    const json: any = await res.json();
    return Array.isArray(json.results) ? json.results : [];
}

export async function universalSearchFsq(intent: UniversalIntent, userLocation?: LatLng): Promise<UniversalSearchResult> {
    assertKey();
    const biasCenter = userLocation || undefined;
    const baseRadius = intent.wantsNear ? 2500 : 7000;
    const radii = [baseRadius, Math.min(baseRadius * 2, 15000)];

    let candidates: any[] = [];
    let expanded = false;
    let usedRadius = baseRadius;

    for (const r of radii) {
        usedRadius = r;
        const batch = await fsqSearch({
            query: intent.rawQuery || 'restaurant',
            ll: biasCenter,
            radius: biasCenter ? r : undefined,
            limit: 30,
            openNow: intent.wantsNow || false,
            sort: intent.wantsNear ? 'DISTANCE' : 'RELEVANCE',
        });
        candidates = batch;
        if (Array.isArray(candidates) && candidates.length >= 1) break;
        expanded = true;
    }

    // Map into EnrichedPlace shape
    const places: EnrichedPlace[] = (candidates || []).slice(0, 10).map((p: any) => {
        const lat = typeof p.latitude === 'number' ? p.latitude : (p.geocodes?.main?.latitude);
        const lng = typeof p.longitude === 'number' ? p.longitude : (p.geocodes?.main?.longitude);
        const mapsUrl = (typeof lat === 'number' && typeof lng === 'number')
            ? `https://www.google.com/maps?q=${lat},${lng}`
            : (p.link || `https://foursquare.com/v/${encodeURIComponent(p.fsq_id)}`);
        return {
            placeId: p.fsq_place_id || p.fsq_id,
            name: p.name,
            address: p.location?.formatted_address || '',
            primaryTypeText: p.categories?.[0]?.name,
            rating: undefined,
            ratingCount: undefined,
            priceLevel: p.price ? Number(p.price) : undefined,
            openNow: null,
            openingHours: p.hours ? {
                openNow: p.hours.open_now,
                weekdayDescriptions: p.hours.weekday_descriptions,
                periods: p.hours.periods,
            } : undefined,
            etaText: null,
            distanceText: p.distance ? `${Math.round(p.distance)} m` : null,
            mapsUrl,
        };
    });

    // Compute ETA and distance if we have user location using Google Distance Matrix
    if (biasCenter && places.length) {
        try {
            const { distanceMatrix } = await import('./google');
            const dests = (candidates || []).slice(0, places.length).map((p: any) => ({ lat: p.geocodes?.main?.latitude, lng: p.geocodes?.main?.longitude }));
            const dm = await distanceMatrix([biasCenter], dests as any);
            const elements = dm?.rows?.[0]?.elements || [];
            for (let i = 0; i < places.length; i++) {
                const el = elements[i];
                if (el) {
                    places[i].etaText = el.duration?.text || null;
                    places[i].distanceText = el.distance?.text || places[i].distanceText || null;
                }
            }
        } catch {}
    }

    // Ranking: closest first when wantsNear; otherwise leave API order
    if (biasCenter && intent.wantsNear) {
        const toNumMeters = (txt?: string | null): number => {
            if (!txt) return Number.MAX_SAFE_INTEGER;
            const m = /([0-9.]+)\s*(km|m)/i.exec(txt);
            if (!m) return Number.MAX_SAFE_INTEGER;
            const v = parseFloat(m[1]);
            return m[2].toLowerCase() === 'km' ? v * 1000 : v;
        };
        places.sort((a, b) => toNumMeters(a.distanceText) - toNumMeters(b.distanceText));
    }

    return {
        places: places.slice(0, 4),
        usedSearchType: 'Text',
        radiusMeters: usedRadius,
        expanded,
        debug: {
            usedTextQuery: intent.rawQuery,
            biasCenter: biasCenter ? { lat: biasCenter.lat, lng: biasCenter.lng } : null,
            biasRadiusM: biasCenter ? usedRadius : null,
            expanded,
            finalCount: places.length,
            filteredOut: { irrelevant: 0, duplicates: 0 },
            keptMinScore: 0,
        },
    };
}


