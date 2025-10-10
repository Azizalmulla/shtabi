type LatLng = { lat: number; lng: number };
type Destination = { lat?: number; lng?: number; place_id?: string };

export async function POST(req: Request) {
    try {
        if (!process.env.GOOGLE_MAPS_API_KEY) {
            return new Response(JSON.stringify({ error: 'Missing GOOGLE_MAPS_API_KEY' }), { status: 500 });
        }
        const body = await req.json();
        const origin: LatLng | undefined = body?.origin;
        const destinations: Destination[] = Array.isArray(body?.destinations) ? body.destinations : [];
        const mode: string = body?.mode || 'driving';
        if (!origin || !Array.isArray(destinations) || destinations.length === 0) {
            return new Response(JSON.stringify({ error: 'Invalid origin/destinations' }), { status: 400 });
        }

        const originStr = `${origin.lat},${origin.lng}`;
        const destStr = destinations.map((d) => d.place_id ? `place_id:${d.place_id}` : `${d.lat},${d.lng}`).join('|');
        const url = `https://maps.googleapis.com/maps/api/distancematrix/json?units=metric&origins=${encodeURIComponent(originStr)}&destinations=${encodeURIComponent(destStr)}&mode=${encodeURIComponent(mode)}&key=${process.env.GOOGLE_MAPS_API_KEY}`;

        const res = await fetch(url, { cache: 'no-store' as any });
        const json = await res.json();
        if (!res.ok || json.status === 'REQUEST_DENIED') {
            return new Response(JSON.stringify({ error: json.error_message || 'Distance Matrix failed' }), { status: 500 });
        }

        const elements = json?.rows?.[0]?.elements || [];
        const results = elements.map((el: any, idx: number) => ({
            index: idx,
            status: el.status,
            durationText: el.duration?.text || null,
            distanceText: el.distance?.text || null,
            durationValue: el.duration?.value || null,
            distanceValue: el.distance?.value || null,
        }));

        return new Response(JSON.stringify({ results }), { headers: { 'Content-Type': 'application/json' } });
    } catch (err: any) {
        return new Response(JSON.stringify({ error: err?.message || 'Unexpected error' }), { status: 500 });
    }
}



