import { NextRequest } from 'next/server';
import { detectLanguage, translateText, ensureLanguageConsistency } from '@/lib/translation';

export async function POST(req: NextRequest) {
    try {
        if (!process.env.OPENAI_API_KEY) {
            return new Response(JSON.stringify({ error: 'Missing OPENAI_API_KEY' }), { status: 500 });
        }

        const body = await req.json().catch(() => ({} as any));
        const { text, targetLanguage, userQuery, aiResponse, testType } = body;

        let result: any = {};

        switch (testType) {
            case 'detect':
                if (!text) {
                    return new Response(JSON.stringify({ error: 'Text is required for language detection' }), { status: 400 });
                }
                result = await detectLanguage(text);
                break;

            case 'translate':
                if (!text || !targetLanguage) {
                    return new Response(JSON.stringify({ error: 'Text and targetLanguage are required for translation' }), { status: 400 });
                }
                result = await translateText(text, targetLanguage);
                break;

            case 'consistency':
                if (!userQuery || !aiResponse) {
                    return new Response(JSON.stringify({ error: 'userQuery and aiResponse are required for consistency check' }), { status: 400 });
                }
                result = await ensureLanguageConsistency(userQuery, aiResponse);
                break;

            default:
                return new Response(JSON.stringify({ error: 'Invalid testType. Use: detect, translate, or consistency' }), { status: 400 });
        }

        return new Response(
            JSON.stringify({ 
                success: true, 
                testType, 
                result,
                timestamp: new Date().toISOString()
            }),
            { headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('[test-translation.error]', error);
        return new Response(
            JSON.stringify({ 
                error: error?.message || 'Translation test failed',
                timestamp: new Date().toISOString()
            }), 
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
}

export async function GET() {
    return new Response(JSON.stringify({
        message: 'Translation Test API',
        usage: {
            POST: {
                description: 'Test translation functionality',
                body: {
                    testType: 'detect | translate | consistency',
                    text: 'Text to analyze (for detect/translate)',
                    targetLanguage: 'en | ar (for translate)',
                    userQuery: 'Original user query (for consistency)',
                    aiResponse: 'AI response to check (for consistency)'
                },
                examples: {
                    detect: { testType: 'detect', text: 'Hello, how are you?' },
                    translate: { testType: 'translate', text: 'مرحبا', targetLanguage: 'en' },
                    consistency: { 
                        testType: 'consistency', 
                        userQuery: 'Is there any cool fun events going to happen in Kuwait?', 
                        aiResponse: 'نعم، هناك العديد من الفعاليات الممتعة في الكويت'
                    }
                }
            }
        }
    }), { headers: { 'Content-Type': 'application/json' } });
}
