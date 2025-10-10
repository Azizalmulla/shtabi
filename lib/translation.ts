import OpenAI from 'openai';

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

export type LanguageCode = 'en' | 'ar' | 'auto';

export interface TranslationResult {
    translatedText: string;
    sourceLanguage: string;
    targetLanguage: string;
    confidence: number;
    needsTranslation: boolean;
}

/**
 * Detects the language of the input text
 */
export async function detectLanguage(text: string): Promise<{ language: string; confidence: number }> {
    try {
        const completion = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
                {
                    role: 'system',
                    content: `You are a language detection expert. Analyze the input text and determine the primary language.
                    
                    Return a JSON object with:
                    - language: the ISO language code (en, ar, etc.)
                    - confidence: a number between 0 and 1 indicating detection confidence
                    
                    Common languages to detect:
                    - en: English
                    - ar: Arabic (including Modern Standard Arabic and dialects)
                    - mixed: Text contains multiple languages
                    
                    Focus on the predominant language. If text is mostly English with some Arabic words, return "en".
                    If text is mostly Arabic with some English words, return "ar".`
                },
                {
                    role: 'user',
                    content: text
                }
            ],
            temperature: 0.1,
            response_format: { type: 'json_object' }
        });

        const content = completion.choices[0]?.message?.content;
        if (!content) {
            return { language: 'en', confidence: 0.5 };
        }

        const parsed = JSON.parse(content);
        return {
            language: parsed.language || 'en',
            confidence: parsed.confidence || 0.5
        };
    } catch (error) {
        console.error('[translation.detectLanguage.error]', error);
        return { language: 'en', confidence: 0.5 };
    }
}

/**
 * Translates text from source language to target language
 */
export async function translateText(
    text: string, 
    targetLanguage: LanguageCode = 'en',
    sourceLanguage?: string
): Promise<TranslationResult> {
    try {
        // First detect source language if not provided
        let detectedLanguage = sourceLanguage;
        if (!detectedLanguage) {
            const detection = await detectLanguage(text);
            detectedLanguage = detection.language;
        }

        // If source and target are the same, no translation needed
        if (detectedLanguage === targetLanguage) {
            return {
                translatedText: text,
                sourceLanguage: detectedLanguage,
                targetLanguage,
                confidence: 1.0,
                needsTranslation: false
            };
        }

        // Perform translation
        const completion = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
                {
                    role: 'system',
                    content: `You are a professional translator specializing in English-Arabic translation with expertise in Kuwaiti context.

                    Translation Guidelines:
                    - Maintain the original tone and style
                    - Preserve technical terms and proper nouns when appropriate
                    - For Kuwait-specific content, use appropriate Arabic terminology
                    - Keep formatting, numbers, and special characters intact
                    - If the text contains mixed languages, translate only the non-target language parts
                    - Return ONLY the translated text, no explanations or metadata
                    
                    ${targetLanguage === 'en' ? 
                        'Translate to clear, natural English suitable for Kuwait context.' :
                        'Translate to Modern Standard Arabic suitable for Kuwait context.'}`
                },
                {
                    role: 'user',
                    content: text
                }
            ],
            temperature: 0.2
        });

        const translatedText = completion.choices[0]?.message?.content?.trim() || text;
        
        return {
            translatedText,
            sourceLanguage: detectedLanguage,
            targetLanguage,
            confidence: 0.9,
            needsTranslation: true
        };
    } catch (error) {
        console.error('[translation.translateText.error]', error);
        // Return original text if translation fails
        return {
            translatedText: text,
            sourceLanguage: sourceLanguage || 'unknown',
            targetLanguage,
            confidence: 0.0,
            needsTranslation: false
        };
    }
}

/**
 * Ensures response is in the user's preferred language
 * Detects user's language from their query and translates response if needed
 */
export async function ensureLanguageConsistency(
    userQuery: string,
    aiResponse: string,
    preferredLanguage?: LanguageCode
): Promise<TranslationResult> {
    try {
        // Detect user's language from their query
        const userLanguageDetection = await detectLanguage(userQuery);
        const userLanguage = preferredLanguage || userLanguageDetection.language as LanguageCode;
        
        // Detect AI response language
        const responseLanguageDetection = await detectLanguage(aiResponse);
        const responseLanguage = responseLanguageDetection.language;
        
        // If languages match, no translation needed
        if (userLanguage === responseLanguage || userLanguage === 'auto') {
            return {
                translatedText: aiResponse,
                sourceLanguage: responseLanguage,
                targetLanguage: userLanguage,
                confidence: 1.0,
                needsTranslation: false
            };
        }
        
        // Translate response to match user's language
        return await translateText(aiResponse, userLanguage, responseLanguage);
    } catch (error) {
        console.error('[translation.ensureLanguageConsistency.error]', error);
        return {
            translatedText: aiResponse,
            sourceLanguage: 'unknown',
            targetLanguage: 'en',
            confidence: 0.0,
            needsTranslation: false
        };
    }
}

/**
 * Translates tool results to match user's language preference
 */
export async function translateToolResults(
    toolResults: string,
    userQuery: string,
    toolName: string
): Promise<string> {
    try {
        const userLanguageDetection = await detectLanguage(userQuery);
        const userLanguage = userLanguageDetection.language;
        
        // Detect tool result language
        const resultLanguageDetection = await detectLanguage(toolResults);
        const resultLanguage = resultLanguageDetection.language;
        
        // If languages match, return as-is
        if (userLanguage === resultLanguage) {
            return toolResults;
        }
        
        // Translate tool results
        const translation = await translateText(toolResults, userLanguage as LanguageCode, resultLanguage);
        
        if (translation.needsTranslation && translation.confidence > 0.7) {
            console.log(`[translation.toolResults] Translated ${toolName} results from ${resultLanguage} to ${userLanguage}`);
            return translation.translatedText;
        }
        
        return toolResults;
    } catch (error) {
        console.error('[translation.translateToolResults.error]', error);
        return toolResults;
    }
}
