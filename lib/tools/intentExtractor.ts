import { z } from 'zod';
import { tool } from '@langchain/core/tools';
import { extractIntent, type ExtractorIntent } from '../extractor';

export const intentExtractorTool = tool(
    async (input: any) => {
        const { user_text, previous_intent, has_gps, language_hint, now_iso } = input || {};
        
        try {
            const extractorInput = {
                user_text: user_text || '',
                previous_intent: previous_intent || null,
                has_gps: Boolean(has_gps),
                language_hint: language_hint || "auto" as const,
                now_iso: now_iso || new Date().toISOString()
            };
            
            const result = await extractIntent(extractorInput);
            
            return JSON.stringify({
                intent: result.intent,
                descriptor: result.descriptor,
                brand: result.brand,
                proximity: result.proximity,
                openNow: result.openNow,
                price: result.price,
                ranking: result.ranking,
                language: result.language,
                confidence: result.confidence
            });
        } catch (error) {
            return JSON.stringify({
                intent: "other",
                descriptor: null,
                brand: null,
                proximity: null,
                openNow: false,
                price: null,
                ranking: null,
                language: "en",
                confidence: 0.0,
                error: error instanceof Error ? error.message : 'Unknown error'
            });
        }
    },
    {
        name: 'extract_intent',
        description: 'Extract structured intent from user text using hybrid deterministic+ML system. Returns intent classification, descriptors, and preferences.',
        schema: z.object({
            user_text: z.string().describe('The user input text to analyze'),
            previous_intent: z.any().optional().describe('Previous intent context for sticky behavior'),
            has_gps: z.boolean().optional().describe('Whether user has GPS location available'),
            language_hint: z.string().optional().describe('Language hint (auto, en, ar, etc.)'),
            now_iso: z.string().optional().describe('Current timestamp in ISO format'),
        }),
    }
);
