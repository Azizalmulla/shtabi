import { z } from 'zod';
import { tool } from '@langchain/core/tools';
import { translateText, ensureLanguageConsistency, detectLanguage, type LanguageCode } from '../translation';

export const translationTool = tool(
    async (input: any) => {
        const { text, targetLanguage, sourceLanguage, userQuery, aiResponse } = input || {};
        
        try {
            if (userQuery && aiResponse) {
                // Ensure language consistency between user query and AI response
                const result = await ensureLanguageConsistency(userQuery, aiResponse, targetLanguage as LanguageCode);
                return `Language consistency check:
- User language: ${result.sourceLanguage}
- Target language: ${result.targetLanguage}
- Translation needed: ${result.needsTranslation}
- Confidence: ${(result.confidence * 100).toFixed(1)}%
- ${result.needsTranslation ? 'TRANSLATED RESPONSE:' : 'ORIGINAL RESPONSE (no translation needed):'}
${result.translatedText}`;
            } else if (text && targetLanguage) {
                // Direct translation
                const result = await translateText(text, targetLanguage as LanguageCode, sourceLanguage);
                return `Translation result:
- Source language: ${result.sourceLanguage}
- Target language: ${result.targetLanguage}
- Translation needed: ${result.needsTranslation}
- Confidence: ${(result.confidence * 100).toFixed(1)}%
- ${result.needsTranslation ? 'TRANSLATED TEXT:' : 'ORIGINAL TEXT (no translation needed):'}
${result.translatedText}`;
            } else if (text) {
                // Language detection only
                const detection = await detectLanguage(text);
                return `Language detection result:
- Detected language: ${detection.language}
- Confidence: ${(detection.confidence * 100).toFixed(1)}%
- Text: ${text}`;
            } else {
                return 'Error: Please provide either (text + targetLanguage) or (userQuery + aiResponse) parameters.';
            }
        } catch (error) {
            console.error('[translationTool.error]', error);
            return `Translation failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
        }
    },
    {
        name: 'translate_text',
        description: 'Translate text between languages or ensure language consistency between user queries and AI responses. Use this when you detect a language mismatch.',
        schema: z.object({
            text: z.string().optional().describe('Text to translate or detect language of'),
            targetLanguage: z.enum(['en', 'ar', 'auto']).optional().describe('Target language for translation'),
            sourceLanguage: z.string().optional().describe('Source language (optional, will be auto-detected if not provided)'),
            userQuery: z.string().optional().describe('Original user query to detect user language preference'),
            aiResponse: z.string().optional().describe('AI response that may need translation to match user language'),
        }),
    }
);
