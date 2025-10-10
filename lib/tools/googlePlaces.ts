import { z } from 'zod';
import { tool } from '@langchain/core/tools';
import { googlePlacesUnifiedSearchTool } from '../google';

export const googlePlacesTool = tool(
    async (input: any) => {
        const { query, lat, lng, wantsNear, wantsBest, openNow } = input || {};
        const results = await googlePlacesUnifiedSearchTool({ query, lat, lng, wantsNear, wantsBest, openNow });
        if (!results || results.length === 0) {
            return 'No places found.';
        }
        const lines = results.map((p, index) => {
            const budget = p.priceLevel ? ['low','mid','high','high'][Math.max(0, Math.min(3, (p.priceLevel - 1) as number))] : '—';
            const rating = p.rating ? `${p.rating}★ (${p.ratingCount || 0})` : 'N/A';
            const status = p.openNow === true ? 'Open now' : (p.openNow === false ? 'Closed now' : 'Unsure');
            const eta = p.etaText && p.distanceText ? `\n⏱ ${p.etaText} · 📍 ${p.distanceText}` : '';
            const hours = p.openingHours?.weekdayDescriptions && p.openingHours.weekdayDescriptions.length > 0 
                ? `\n🕒 Hours: ${p.openingHours.weekdayDescriptions.slice(0, 2).join(', ')}${p.openingHours.weekdayDescriptions.length > 2 ? '...' : ''}`
                : '';
            const secondaryHours = p.regularSecondaryOpeningHours && p.regularSecondaryOpeningHours.length > 0
                ? `\n🕒 Secondary: ${p.regularSecondaryOpeningHours[0].weekdayDescriptions?.slice(0, 2).join(', ')}${p.regularSecondaryOpeningHours[0].weekdayDescriptions && p.regularSecondaryOpeningHours[0].weekdayDescriptions.length > 2 ? '...' : ''}`
                : '';
            
            return `${index + 1}. ${p.name}\n   ${p.address}\n   Vibe: ${p.primaryTypeText || '—'}\n   Budget: ${budget}\n   Rating: ${rating}\n   Status: ${status}${eta}${hours}${secondaryHours}\n   Map: ${p.mapsUrl}`;
        });
        return lines.join('\n\n');
    },
    {
        name: 'google_places_search',
        description: 'Search Google Places with a clean descriptor or brand. Include optional lat/lng for location bias.',
        schema: z.object({
            query: z.string().describe('Clean descriptor or brand, e.g., "burger restaurant", "coffee shop", "sushi"'),
            lat: z.number().optional().describe('Latitude for user location'),
            lng: z.number().optional().describe('Longitude for user location'),
            wantsNear: z.boolean().optional().describe('Prefer nearby results if true'),
            wantsBest: z.boolean().optional().describe('Prefer best/popular results if true'),
            openNow: z.boolean().optional().describe('Only places open now if true'),
        }),
    }
);


