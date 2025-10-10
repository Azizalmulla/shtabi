import { buildTextQueryFromIntent } from './intent/cleanQuery';

const GOOGLE_KEY = process.env.GOOGLE_MAPS_API_KEY;

function assertKey() {
    if (!GOOGLE_KEY) throw new Error('Missing GOOGLE_MAPS_API_KEY');
}

type LatLng = { lat: number; lng: number };

export async function searchPlacesText(
    query: string,
    opts?: {
        locationBias?: LatLng;
        radiusMeters?: number;
        maxResultCount?: number;
        languageCode?: string;
        regionCode?: string;
        rankPreference?: 'DISTANCE' | 'POPULARITY_RANKING' | 'RELEVANCE';
        openNow?: boolean;
    }
): Promise<any[]> {
    assertKey();
    const url = 'https://places.googleapis.com/v1/places:searchText';
    const body: any = {
        textQuery: query,
        languageCode: opts?.languageCode ?? 'en',
    };
    if (opts?.regionCode) body.regionCode = opts.regionCode;
    if (opts?.locationBias) {
        body.locationBias = {
            circle: {
                center: { latitude: opts.locationBias.lat, longitude: opts.locationBias.lng },
                radius: opts.radiusMeters ?? 12000,
            },
        };
    }
    if (opts?.maxResultCount) body.maxResultCount = opts.maxResultCount;
    if (opts?.rankPreference) body.rankPreference = opts.rankPreference;
    if (typeof opts?.openNow === 'boolean') body.openNow = opts.openNow;

    const fieldMask = [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.location',
        'places.rating',
        'places.userRatingCount',
        'places.priceLevel',
        'places.currentOpeningHours',
        'places.editorialSummary',
        'places.primaryTypeDisplayName',
        'places.types',
    ].join(',');

    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': GOOGLE_KEY!,
            'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify(body),
        cache: 'no-store' as any,
    });
    if (!res.ok) throw new Error(`Places search failed: ${res.status}`);
    const json: any = await res.json();
    return json.places ?? [];
}

export async function searchPlacesNearby(
    center: LatLng,
    opts?: {
        radiusMeters?: number;
        includedTypes?: string[];
        maxResultCount?: number;
        languageCode?: string;
        regionCode?: string;
        rankPreference?: 'DISTANCE' | 'POPULARITY_RANKING' | 'RELEVANCE';
        openNow?: boolean;
    }
): Promise<any[]> {
    assertKey();
    const url = 'https://places.googleapis.com/v1/places:searchNearby';
    const body: any = {
        languageCode: opts?.languageCode ?? 'en',
        locationRestriction: {
            circle: {
                center: { latitude: center.lat, longitude: center.lng },
                radius: opts?.radiusMeters ?? 5000,
            },
        },
    };
    if (opts?.regionCode) body.regionCode = opts.regionCode;
    if (opts?.includedTypes && opts.includedTypes.length) body.includedTypes = opts.includedTypes;
    if (opts?.maxResultCount) body.maxResultCount = opts.maxResultCount;
    if (opts?.rankPreference) body.rankPreference = opts.rankPreference;
    if (typeof opts?.openNow === 'boolean') body.openNow = opts.openNow;

    const fieldMask = [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.location',
        'places.rating',
        'places.userRatingCount',
        'places.priceLevel',
        'places.currentOpeningHours',
        'places.editorialSummary',
        'places.primaryTypeDisplayName',
        'places.types',
    ].join(',');

    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': GOOGLE_KEY!,
            'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify(body),
        cache: 'no-store' as any,
    });
    if (!res.ok) throw new Error(`Places nearby failed: ${res.status}`);
    const json: any = await res.json();
    return json.places ?? [];
}

export async function getPlaceDetails(placeId: string): Promise<any> {
    assertKey();
    const fieldMask = [
        'id',
        'displayName',
        'formattedAddress',
        'rating',
        'userRatingCount',
        'priceLevel',
        'currentOpeningHours',
        'openingHours',
        'regularSecondaryOpeningHours',
        'editorialSummary',
        'internationalPhoneNumber',
        'googleMapsUri',
        'location',
        'types',
    ].join(',');
    const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?fields=${encodeURIComponent(fieldMask)}`;
    const res = await fetch(url, {
        headers: { 'X-Goog-Api-Key': GOOGLE_KEY! },
        cache: 'no-store' as any,
    });
    if (!res.ok) throw new Error(`Place details failed: ${res.status}`);
    return await res.json();
}

export async function geocodeAddress(address: string): Promise<any> {
    assertKey();
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${GOOGLE_KEY}`;
    const res = await fetch(url, { cache: 'no-store' as any });
    if (!res.ok) throw new Error(`Geocode failed: ${res.status}`);
    return await res.json();
}

export async function reverseGeocode(lat: number, lng: number): Promise<any> {
    assertKey();
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_KEY}`;
    const res = await fetch(url, { cache: 'no-store' as any });
    if (!res.ok) throw new Error(`Reverse geocode failed: ${res.status}`);
    return await res.json();
}

type DistanceDestination = LatLng | { place_id: string };

export async function distanceMatrix(origins: LatLng[], destinations: DistanceDestination[]): Promise<any> {
    assertKey();
    const o = origins.map(v => `${v.lat},${v.lng}`).join('|');
    const d = destinations.map((v: any) => v?.place_id ? `place_id:${v.place_id}` : `${v.lat},${v.lng}`).join('|');
    const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(o)}&destinations=${encodeURIComponent(d)}&units=metric&key=${GOOGLE_KEY}`;
    const res = await fetch(url, { cache: 'no-store' as any });
    if (!res.ok) throw new Error(`DistanceMatrix failed: ${res.status}`);
    return await res.json();
}

export async function computeRoute(origin: LatLng, destination: LatLng): Promise<any> {
    // Using classic Directions for simplicity
    assertKey();
    const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&mode=driving&alternatives=false&key=${GOOGLE_KEY}`;
    const res = await fetch(url, { cache: 'no-store' as any });
    if (!res.ok) throw new Error(`Directions failed: ${res.status}`);
    return await res.json();
}

export function mapsLinkFromPlaceId(placeId: string): string {
    return `https://www.google.com/maps/place/?q=place_id:${placeId}`;
}

// Geolocation API (IP-based fallback when no radio/wifi data supplied)
export async function geolocatePosition(body?: {
    considerIp?: boolean;
    wifiAccessPoints?: Array<{ macAddress: string; signalStrength?: number; signalToNoiseRatio?: number }>;
    cellTowers?: Array<{ cellId: number; locationAreaCode: number; mobileCountryCode: number; mobileNetworkCode: number; signalStrength?: number }>;
}): Promise<any> {
    assertKey();
    const url = `https://www.googleapis.com/geolocation/v1/geolocate?key=${GOOGLE_KEY}`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? { considerIp: true }),
        cache: 'no-store' as any,
    });
    if (!res.ok) throw new Error(`Geolocation failed: ${res.status}`);
    return await res.json();
}

// Universal search pipeline for any place intent
export type UniversalIntent = {
    rawQuery: string;
    key?: string; // optional legacy category, not required
    includedTypes?: string[]; // legacy (ignored for routing)
    keywords?: RegExp; // legacy (ignored for routing); we derive descriptors from rawQuery
    wantsNear: boolean; // explicit proximity words
    wantsBest: boolean;
    wantsNow: boolean;
    regionOverrideText?: string; // if user explicitly named a region/city
};

export type EnrichedPlace = {
    placeId: string;
    name: string;
    address: string;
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
    primaryTypeText?: string;
    rating?: number;
    ratingCount?: number;
    priceLevel?: number;
    openNow?: boolean | null;
    etaText?: string | null;
    distanceText?: string | null;
    mapsUrl: string;
};

export type UniversalSearchResult = {
    places: EnrichedPlace[];
    usedSearchType: 'Nearby' | 'Text';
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

export async function universalSearch(intent: UniversalIntent, userLocation?: LatLng): Promise<UniversalSearchResult> {
    assertKey();

    const excludedTypes = new Set([
        'book_store','library','airport','lodging','place_of_worship','transit_station','department_store',
        'shopping_mall','real_estate_agency','hospital','doctor','dentist','school','university','police',
        'embassy','courthouse','bank','atm'
    ]);
    // Dynamically relax exclusions based on the raw query and clean query
    const descriptorStr = (intent.rawQuery || '').toLowerCase();
    const { query: cleanQuery } = buildTextQueryFromIntent(intent);
    const allQueryText = `${descriptorStr} ${cleanQuery}`.toLowerCase();
    
    if (/(mall|shopping)/i.test(allQueryText)) excludedTypes.delete('shopping_mall');
    if (/(cinema|movie|thea?ter)/i.test(allQueryText)) excludedTypes.delete('movie_theater');
    if (/(pharmacy|drug ?store|chemist)/i.test(allQueryText)) excludedTypes.delete('pharmacy');
    if (/(hotel|lodging|accommodation|resort)/i.test(allQueryText)) excludedTypes.delete('lodging');

    // Extract descriptors from clean query and structured intent  
    const descriptorWords = cleanQuery.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
    
    // Also add any brands or structured descriptors
    if (intent.key && intent.key !== 'generic') {
        descriptorWords.push(intent.key.toLowerCase());
    }
    
    const hasDescriptor = descriptorWords.length > 0;
    const hasClosest = /\bclosest\b/.test(intent.rawQuery || '');

    const rankPreference = intent.wantsBest ? 'POPULARITY_RANKING' : 'DISTANCE';

    // Routing policy: Text-first when descriptor/brand present; Nearby only for explicit proximity without descriptors, or when query says "closest"
    const chooseNearby = Boolean(
        userLocation &&
        !intent.regionOverrideText &&
        (hasClosest || intent.wantsNear) &&
        !hasDescriptor
    );
    let usedSearchType: 'Nearby' | 'Text' = chooseNearby ? 'Nearby' : 'Text';

    const toRad = (x: number) => (x * Math.PI) / 180;
    const haversineMeters = (a: LatLng, b: LatLng): number => {
        const R = 6371000;
        const dLat = toRad(b.lat - a.lat);
        const dLng = toRad(b.lng - a.lng);
        const lat1 = toRad(a.lat);
        const lat2 = toRad(b.lat);
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(h));
    };

    const radiusBase = intent.wantsNear ? 2500 : 7000; // soft bias radius for Text based on proximity intent
    let nearbyRadius = intent.wantsNear ? 6000 : 7000;
    let expanded = false;

    // Determine bias center for Text: userLocation if present, else geocoded region override
    let biasCenter: LatLng | undefined = userLocation;
    if (!biasCenter && intent.regionOverrideText) {
        try {
            const geo = await geocodeAddress(intent.regionOverrideText);
            const first = geo?.results?.[0]?.geometry?.location;
            if (first && typeof first.lat === 'number' && typeof first.lng === 'number') {
                biasCenter = { lat: first.lat, lng: first.lng };
            }
        } catch {}
    }

    async function runNearby(radiusMeters: number): Promise<any[]> {
        const broadIncludedTypes = ['restaurant','cafe','bakery','bar','pharmacy','shopping_mall','movie_theater','park','museum','gym','supermarket','convenience_store','tourist_attraction','hotel'];
        try {
            console.log('[shtabi.google] HIT GOOGLE API', {
                type: 'Nearby',
                location: userLocation || null,
                radius: radiusMeters,
                types: hasDescriptor ? undefined : broadIncludedTypes,
            });
        } catch {}
        const resp = await searchPlacesNearby(userLocation!, {
            radiusMeters,
            includedTypes: hasDescriptor ? undefined : broadIncludedTypes,
            maxResultCount: 20,
            rankPreference,
            openNow: intent.wantsNow || false,
        });
        try {
            const count = Array.isArray(resp) ? resp.length : 0;
            const sample = Array.isArray(resp)
                ? resp.slice(0, 2).map((p: any) => ({ name: p.displayName?.text, id: p.id, address: p.formattedAddress }))
                : [];
            console.log('[shtabi.google] Nearby API response', { count, sample });
        } catch {}
        return resp;
    }

    async function runText(radiusMeters?: number): Promise<any[]> {
        // Build clean query from intent (descriptor/brand only, no modifiers)
        const { query: cleanQuery } = buildTextQueryFromIntent(intent);
        const finalQuery = cleanQuery || intent.rawQuery; // fallback to raw if cleaning failed
        
        try {
            console.log('[shtabi.google] HIT GOOGLE API', {
                type: 'Text',
                rawQuery: intent.rawQuery,
                cleanQuery: finalQuery,
                bias: biasCenter ? { center: biasCenter, radiusMeters } : null,
            });
        } catch {}
        const resp = await searchPlacesText(finalQuery, {
            locationBias: biasCenter || undefined,
            radiusMeters,
            maxResultCount: 20,
            rankPreference,
            openNow: intent.wantsNow || false,
        });
        try {
            const count = Array.isArray(resp) ? resp.length : 0;
            const sample = Array.isArray(resp)
                ? resp.slice(0, 2).map((p: any) => ({ name: p.displayName?.text, id: p.id, address: p.formattedAddress }))
                : [];
            console.log('[shtabi.google] Places API response', { query: finalQuery, count, sample });
        } catch {}
        return resp;
    }

    let candidates: any[] = [];
    if (chooseNearby) {
        candidates = await runNearby(nearbyRadius);
        if (!candidates?.length) {
            const wider = await runNearby(Math.min(nearbyRadius + 2000, 12000));
            expanded = wider?.length > 0;
            if (expanded) candidates = wider;
        }
        if (!candidates?.length) {
            usedSearchType = 'Text';
            candidates = await runText(radiusBase);
        }
    } else {
        // Start with clean radius from intent
        const { radiusMeters: initialRadius } = buildTextQueryFromIntent(intent);
        candidates = await runText(biasCenter ? initialRadius : undefined);
        
        // Auto-expand if <2 candidates (never dead-end)
        if ((!candidates || candidates.length < 2) && biasCenter) {
            const expandedRadius = Math.min(initialRadius * 2, 15000);
            if (expandedRadius > initialRadius) {
                console.log('[shtabi.google] expand Text radius', { 
                    from: initialRadius, 
                    to: expandedRadius,
                    initialCount: candidates?.length || 0 
                });
                const wider = await runText(expandedRadius);
                expanded = wider?.length > 0;
                if (expanded) {
                    candidates = Array.from(new Map([...(candidates||[]), ...(wider||[])].map((p: any) => [p.id, p])).values());
                }
            }
        }
    }

    if (!candidates) candidates = [];

    // Dedupe and filter
    const seen = new Set<string>();
    let duplicatesFiltered = 0;
    let keptMinScore = 0;
    let filtered = candidates.filter((p: any) => {
        if (!p?.id) return false;
        if (seen.has(p.id)) { duplicatesFiltered += 1; return false; }
        seen.add(p.id);
        return true;
    });

    let irrelevantFiltered = 0;
    filtered = filtered.filter((p: any) => {
        const isIrrelevant = Array.from(excludedTypes).some(t => (p.types || []).includes(t));
        if (isIrrelevant) irrelevantFiltered += 1;
        return !isIrrelevant;
    });
    // Descriptor-aware scoring with comprehensive synonyms
    if (descriptorWords.length > 0) {
        const synonymMap: Record<string, string[]> = {
            japanese: ['japanese','sushi','ramen','izakaya','yakitori','tempura','asian'],
            lebanese: ['middle_eastern','levantine','shawarma','mezze','mezza','arabic','mediterranean'],
            burger: ['hamburger','smash','burger','beef burger','american restaurant'],
            italian: ['pasta','pizza','pizzeria','trattoria','ristorante'],
            vegan: ['vegetarian','plant-based','plant based','veggie'],
            steak: ['steakhouse','grill','ribeye','t-bone','t bone'],
            coffee: ['cafe','coffee shop','espresso','latte'],
            hotel: ['hotel','lodging','accommodation','resort'],
            fine: ['fine dining','upscale','gourmet'],
            restaurant: ['restaurant','dining','eatery','bistro'],
        };
        const expanded = new Set<string>();
        for (const w of descriptorWords) {
            expanded.add(w);
            const syns = synonymMap[w] || [];
            for (const s of syns) expanded.add(s);
        }
        const tokenRegexes = Array.from(expanded).map(t => new RegExp(t.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'), 'i'));

        type Scored = { item: any; score: number };
        const scored: Scored[] = filtered.map((p: any) => {
            const hay = [
                (p.displayName?.text || ''),
                (p.primaryTypeDisplayName?.text || ''),
                (p.editorialSummary?.text || ''),
                (p.types || []).join(' '),
            ].join(' ').toLowerCase();
            let score = 0;
            for (const rx of tokenRegexes) { if (rx.test(hay)) score += 1; }
            return { item: p, score };
        });

        // Be very permissive - trust Google's relevance for clean queries
        let kept = scored
            .filter(s => s.score > 0) // Accept any positive score
            .sort((a, b) => {
                if (b.score !== a.score) return b.score - a.score;
                const ca = a.item.userRatingCount || 0; const cb = b.item.userRatingCount || 0;
                if (cb !== ca) return cb - ca;
                const ra = a.item.rating || 0; const rb = b.item.rating || 0;
                return rb - ra;
            })
            .map(s => s.item);
        keptMinScore = scored.length ? Math.min(...scored.map(s => s.score)) : 0;
        
        // If no descriptor matches, trust Google's results (clean query should be good)
        if (kept.length === 0) {
            kept = scored
                .sort((a, b) => {
                    const ca = a.item.userRatingCount || 0; const cb = b.item.userRatingCount || 0;
                    if (cb !== ca) return cb - ca;
                    const ra = a.item.rating || 0; const rb = b.item.rating || 0;
                    return rb - ra;
                })
                .map(s => s.item);
        }
        filtered = kept;
    }

    // Strict radius gate for Nearby; soft for Text (only drop obviously far ones)
    if (userLocation) {
        const limit = (chooseNearby ? nearbyRadius : radiusBase) * 1.1;
        filtered = filtered.filter((p: any) => {
            const lat = p.location?.latitude;
            const lng = p.location?.longitude;
            if (typeof lat !== 'number' || typeof lng !== 'number') return true;
            const center = userLocation || biasCenter;
            if (!center) return true;
            return haversineMeters(center, { lat, lng }) <= limit;
        });
    }

    if (filtered.length < 2 && chooseNearby) {
        const wider = await runNearby(Math.min(nearbyRadius + 2000, 12000));
        expanded = expanded || wider?.length > 0;
        let wf = (wider || []).filter((p: any) => !Array.from(excludedTypes).some(t => (p.types || []).includes(t)));
        if (descriptorWords.length > 0) {
            const pattern = new RegExp(`(${descriptorWords.map(w => w.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')).join('|')})`, 'i');
            wf = wf.filter((p: any) => pattern.test((((p.types||[]).join(' ') + ' ' + (p.displayName?.text||'') + ' ' + (p.primaryTypeDisplayName?.text||'')) as string).toLowerCase()));
        }
        const map = new Map<string, any>();
        for (const p of [...filtered, ...wf]) { if (p?.id && !map.has(p.id)) map.set(p.id, p); }
        filtered = Array.from(map.values());
    }

    // Ranking
    if (userLocation && intent.wantsNear) {
        filtered.sort((a: any, b: any) => {
            const da = haversineMeters(userLocation!, { lat: a.location?.latitude, lng: a.location?.longitude });
            const db = haversineMeters(userLocation!, { lat: b.location?.latitude, lng: b.location?.longitude });
            if (da !== db) return da - db;
            const ra = a.rating || 0; const rb = b.rating || 0;
            return rb - ra;
        });
    } else if (intent.wantsBest) {
        filtered.sort((a: any, b: any) => {
            const ca = a.userRatingCount || 0; const cb = b.userRatingCount || 0;
            if (cb !== ca) return cb - ca;
            const ra = a.rating || 0; const rb = b.rating || 0;
            if (rb !== ra) return rb - ra;
            if (userLocation) {
                const da = haversineMeters(userLocation!, { lat: a.location?.latitude, lng: a.location?.longitude });
                const db = haversineMeters(userLocation!, { lat: b.location?.latitude, lng: b.location?.longitude });
                return da - db;
            }
            return 0;
        });
    }

    // Do not force artificial padding; if <2 survive after expansion, caller may prompt to switch to Nearby.

    // Trim to 4 and enrich
    const top = filtered.slice(0, 4);
    const details = await Promise.all(top.map(async (p: any) => { try { return await getPlaceDetails(p.id); } catch { return null; } }));

    let etas: Array<{ durationText: string | null; distanceText: string | null }> = [];
    if (userLocation && top.length) {
        try {
            const dm = await distanceMatrix([userLocation], top.map((p: any) => ({ place_id: p.id })));
            const elements = dm?.rows?.[0]?.elements || [];
            etas = elements.map((el: any) => ({ durationText: el.duration?.text || null, distanceText: el.distance?.text || null }));
        } catch {}
    }

    const places: EnrichedPlace[] = top.map((p: any, idx: number) => {
        const d = details[idx] || {};
        // Use comprehensive openingHours from place details, fallback to currentOpeningHours
        const openingHours = d.openingHours || d.currentOpeningHours || p.currentOpeningHours;
        
        return {
            placeId: p.id,
            name: d.displayName?.text || p.displayName?.text || 'Unknown',
            address: d.formattedAddress || p.formattedAddress || '',
            primaryTypeText: d.primaryTypeDisplayName?.text || (p.primaryTypeDisplayName?.text) || undefined,
            rating: d.rating || p.rating,
            ratingCount: d.userRatingCount || p.userRatingCount,
            priceLevel: d.priceLevel || p.priceLevel,
            openNow: typeof openingHours?.openNow === 'boolean' ? openingHours.openNow : null,
            openingHours: openingHours ? {
                openNow: openingHours.openNow,
                weekdayDescriptions: openingHours.weekdayDescriptions || undefined,
                periods: openingHours.periods || undefined,
            } : undefined,
            regularSecondaryOpeningHours: d.regularSecondaryOpeningHours || undefined,
            etaText: etas[idx]?.durationText || null,
            distanceText: etas[idx]?.distanceText || null,
            mapsUrl: mapsLinkFromPlaceId(p.id),
        };
    });

    // Compute top-3 distances from bias center for debug
    const centerForDebug = userLocation || biasCenter || null;
    const top3DistancesM = centerForDebug
        ? top.slice(0, 3).map((p: any) => {
            const lat = p.location?.latitude; const lng = p.location?.longitude;
            if (typeof lat !== 'number' || typeof lng !== 'number') return null;
            return Math.round(haversineMeters(centerForDebug, { lat, lng }));
        })
        : [];
    const debugTop3 = top.slice(0, 3).map((p: any, i: number) => ({
        name: (p.displayName?.text || ''),
        placeId: p.id,
        distanceM: top3DistancesM[i] ?? null,
    }));

    return {
        places,
        usedSearchType: usedSearchType,
        radiusMeters: chooseNearby ? nearbyRadius : radiusBase,
        expanded,
        debug: {
            usedTextQuery: intent.rawQuery || null,
            biasCenter: centerForDebug ? { lat: centerForDebug.lat, lng: centerForDebug.lng } : null,
            biasRadiusM: chooseNearby ? nearbyRadius : (biasCenter ? radiusBase : null),
            expanded: Boolean(expanded),
            finalCount: places.length,
            filteredOut: { irrelevant: irrelevantFiltered, duplicates: duplicatesFiltered },
            keptMinScore,
            // @ts-ignore
            candidatesCount: Array.isArray(candidates) ? candidates.length : 0,
            // @ts-ignore
            top3: debugTop3,
        }
    };
}


// LangChain tool adapter helpers
export async function googlePlacesUnifiedSearchTool(params: {
    query: string;
    lat?: number;
    lng?: number;
    wantsNear?: boolean;
    wantsBest?: boolean;
    openNow?: boolean;
}): Promise<EnrichedPlace[]> {
    const intent: UniversalIntent = {
        rawQuery: params.query,
        wantsNear: Boolean(params.wantsNear),
        wantsBest: Boolean(params.wantsBest),
        wantsNow: Boolean(params.openNow),
        regionOverrideText: undefined,
    };
    const userLoc = (typeof params.lat === 'number' && typeof params.lng === 'number')
        ? { lat: params.lat, lng: params.lng }
        : undefined;
    const result = await universalSearch(intent, userLoc);
    return result.places;
}

