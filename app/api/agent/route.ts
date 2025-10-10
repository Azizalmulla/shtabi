import { NextRequest } from 'next/server';
import { ChatOpenAI } from '@langchain/openai';
import { AgentExecutor, createToolCallingAgent } from 'langchain/agents';
import { z } from 'zod';
import { googlePlacesTool } from '@/lib/tools/googlePlaces';
import { intentExtractorTool } from '@/lib/tools/intentExtractor';
import { tavilySearchTool } from '@/lib/tools/tavilySearch';
import { translationTool } from '@/lib/tools/translation';
import { ensureLanguageConsistency, detectLanguage } from '@/lib/translation';
import { MessageService } from '@/lib/supabase';
import { ChatPromptTemplate, MessagesPlaceholder } from '@langchain/core/prompts';
import { extractIntent, type ExtractorIntent, toPlaceIntent } from '@/lib/extractor';
import { DateTime } from 'luxon';

const CONSTANT_USER_ID = parseInt(process.env.USER_ID || '123456');

export async function POST(req: NextRequest) {
    try {
        // Validate env
        if (!process.env.OPENAI_API_KEY) {
            return new Response(JSON.stringify({ error: 'Missing OPENAI_API_KEY' }), { status: 500 });
        }
        if (!process.env.TAVILY_API_KEY) {
            // Allow running without Tavily, but warn
            try { console.warn('[agent] Missing TAVILY_API_KEY; Tavily search will not be available'); } catch {}
        }

        const body = await req.json().catch(() => ({} as any));
        const inputSchema = z.object({
            messages: z.array(z.object({ role: z.string(), content: z.string() })).optional(),
            input: z.string().optional(),
            location: z.object({ lat: z.number(), lng: z.number() }).optional(),
            debug: z.boolean().optional()
        });
        const parsed = inputSchema.safeParse(body);
        if (!parsed.success) {
            return new Response(JSON.stringify({ error: 'Invalid request body' }), { status: 400 });
        }
        const { messages = [], input = '', location, debug } = parsed.data;

        const userText = input || messages[messages.length - 1]?.content || '';
        if (userText.trim()) {
            try { await MessageService.saveMessage(CONSTANT_USER_ID, userText, false); } catch {}
        }

        // Extract structured intent using hybrid deterministic+ML system (same as chat route)
        const last = userText || '';
        
        // Enhanced query classification
        const greetingPattern = /^(hi|hello|hey|yo|salam|salaam|as[- ]?salam|marhaba|hala|halla|ahlan|good morning|good afternoon|good evening|what's up|how are you|شلونك|شلونج|كيفك|مرحبا|سلام|السلام|هلا|أهلين)[\s\W]*$/i;
        const chitchatPattern = /^(how are you|what's up|thanks|thank you|شكرا|تسلم|ممتاز|زين|طيب|ok|okay|got it)[\s\W]*$/i;
        
        // Detect if this is a greeting/chitchat (use simple chat completion)
        const isGreeting = greetingPattern.test(last.trim()) || chitchatPattern.test(last);
        
        let extractorIntent: ExtractorIntent | null = null;
        let placeIntent: any = null;
        
        if (!isGreeting) {
            // Extract sticky context from recent messages
            let previousExtractorIntent: ExtractorIntent | null = null;
            for (let i = messages.length - 2; i >= Math.max(0, messages.length - 6); i--) {
                const m = messages[i];
                if (m.role === 'user') {
                    try {
                        const input = {
                            user_text: m.content || '',
                            previous_intent: null,
                            has_gps: Boolean(location),
                            language_hint: "auto" as const,
                            now_iso: new Date().toISOString()
                        };
                        const prevIntent = await extractIntent(input);
                        if (prevIntent.intent === 'places' && (prevIntent.descriptor || prevIntent.brand)) {
                            previousExtractorIntent = prevIntent;
                            break;
                        }
                    } catch {}
                }
            }
            
            // Extract current intent with sticky context
            const extractorInput = {
                user_text: last,
                previous_intent: previousExtractorIntent,
                has_gps: Boolean(location),
                language_hint: "auto" as const,
                now_iso: new Date().toISOString()
            };
            try {
                extractorIntent = await extractIntent(extractorInput);
                
                // Convert to legacy PlaceIntent format for compatibility
                if (extractorIntent && extractorIntent.intent === 'places') {
                    placeIntent = toPlaceIntent(extractorIntent, last);
                    if (previousExtractorIntent && extractorIntent.descriptor === previousExtractorIntent.descriptor) {
                        placeIntent.stickyFrom = previousExtractorIntent.descriptor;
                    }
                }
            } catch (error) {
                console.error('[agent.extractor.error]', error);
                // Fallback - treat as low confidence places query
                extractorIntent = {
                    intent: "other",
                    descriptor: null,
                    brand: null,
                    proximity: null,
                    openNow: false,
                    price: null,
                    ranking: null,
                    language: "en",
                    confidence: 0.0
                };
            }
        }

        // Check for sticky selection (references to specific places from previous results)
        let stickySelection: { placeId: string; name: string } | null = null;
        const selectionPattern = /(the )?(first|second|third|fourth|1st|2nd|3rd|4th|one|that|this)(\s+(place|one|spot|restaurant|cafe|option))?/i;
        const isSelectingPlace = selectionPattern.test(last);
        
        if (isSelectingPlace) {
            // Look for recent assistant messages with place results to bind selection
            for (let i = messages.length - 1; i >= Math.max(0, messages.length - 4); i--) {
                const m = messages[i];
                if (m.role === 'assistant' && m.content?.includes('place_id:')) {
                    const placeIdMatch = m.content.match(/place_id:([A-Za-z0-9_-]+)/);
                    const nameMatch = m.content.match(/^([^—\n]+)(?:—|\n)/);
                    if (placeIdMatch && nameMatch) {
                        stickySelection = { 
                            placeId: placeIdMatch[1], 
                            name: nameMatch[1].trim() 
                        };
                        break;
                    }
                }
            }
        }

        // Determine effective query and place intent
        const effectiveRaw = extractorIntent?.descriptor ? 
            `${extractorIntent.descriptor} ${last}`.trim() : last;
        
        const isPlacesQuery = !isGreeting && extractorIntent?.intent === 'places' && 
            extractorIntent.confidence > 0.45;

        // Handle greetings/chitchat: use simple chat completion
        if (isGreeting) {
            const llm = new ChatOpenAI({
                model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
                temperature: 0.7,
                apiKey: process.env.OPENAI_API_KEY,
            });

            const completion = await llm.invoke([
                {
                    role: 'system',
                    content: 'You are "Shtabi", a friendly Kuwait-savvy guide. The user sent a non-places message (greeting, chitchat, opinion, or random question). Reply naturally: warm, brief, and friendly in the user\'s language style (Arabic script → Arabic; Arabizi → Arabizi; otherwise English with light Kuwaiti slang). If it\'s a greeting, add ONE casual question about what they\'re looking for (coffee, food, malls, etc.). For other non-places topics, just respond helpfully. Do NOT include links or mention places APIs. IMPORTANT: Do not use any markdown formatting like **bold** or [links]. Use plain text only. Stay concise.'
                },
                {
                    role: 'user',
                    content: last
                }
            ]);

            const content = completion.content as string;
            try { await MessageService.saveMessage(CONSTANT_USER_ID, content, true); } catch {}
            
            return new Response(
                JSON.stringify({ message: { role: 'assistant', content } }),
                { headers: { 'Content-Type': 'application/json' } }
            );
        }

        // For other queries, use agent with all available tools
        const llm = new ChatOpenAI({
            model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
            temperature: 0,
            apiKey: process.env.OPENAI_API_KEY,
        });

        // Provide all available tools to the agent and let it decide which to use
        const tools: any[] = [googlePlacesTool, intentExtractorTool, translationTool];
        if (process.env.TAVILY_API_KEY) {
            tools.push(tavilySearchTool);
        }

        const systemPrompt = [
            `You are Shtabi, a conversational geo AI agent.
                Rules:
                If the user mentions a destination (e.g., “I’m going to X / in X / near X”), anchor all searches to X’s coordinates. Otherwise, use the current location.




                Never hardcode regions. Always geocode free text → use the returned lat/lng + radius; expand radius if results < 3.


                CRITICAL - Language consistency: 
                - Detect the language the user is writing in from their FIRST message
                - ALWAYS respond in that EXACT same language throughout the entire conversation
                - If user writes in English, you MUST respond in English ONLY
                - If user writes in Arabic, you MUST respond in Arabic ONLY
                - When tools return content in a DIFFERENT language than the user's language:
                  * Use the translate_text tool to translate tool results to the user's language
                  * ALWAYS call translate_text before presenting results to the user
                  * Example: If user asks in English but Tavily search returns Arabic results, use translate_text to convert to English
                - NEVER switch languages mid-conversation unless the user explicitly asks to switch
                - The language of tool results (Google Places, Tavily Search) does NOT change the response language
                - Your response language is LOCKED to the user's query language


                Truth first: never invent menus/phones. If Place Details lacks it, open the official website from details; if still missing, search with Tavily (site/brand + “menu/phone/hours”). If unavailable, say so briefly and offer: Call | Photos | Similar.


                Ask at most one clarifying question if ambiguity blocks good results.


                Keep answers short with next actions: Menu | Call | Directions | Similar.
`,
            '',
            'Available tools:',
            '- google_places_search: Search for venues, restaurants, cafes, shops, etc. in Kuwait. Use clean descriptors (e.g., "burger restaurant", "coffee shop", "sushi"). Always include user location (lat/lng) when available.',
            '- extract_intent: Extract structured intent from user queries to understand what they\'re looking for',
            '- tavily_search: Search the web for current information, news, general knowledge, definitions, explanations, etc. Make sure this information is geographically relevant to the user.',
            '- translate_text: Translate text between languages or ensure language consistency. MANDATORY when tool results are in a different language than the user\'s query language.',
            '',
            'How to use tools:',
            '1. For places/venues queries: Use extract_intent first to understand the query, then google_places_search with the clean descriptor and user location',
            '2. For general knowledge, news, definitions, explanations: Use tavily_search to find current, accurate information',
            '3. For ambiguous queries: Use extract_intent to understand the user\'s intent, then choose the appropriate tool',
            '4. MANDATORY TRANSLATION WORKFLOW: After getting results from any tool, check if the results are in the same language as the user\'s query. If not, use translate_text to translate the results before presenting them to the user.',
            '5. You can use multiple tools in sequence if needed',
            '6. Sometimes the user queries a general location, in that case you should avoid using current location and prefer the general location.',
            '',
            'IMPORTANT:',
            '- Do not add any markdown formatting like **bold** or [links]. Present tool results as-is in plain text.',
            '- Always include user location (lat/lng) when calling google_places_search if available.',
            '- Be helpful and choose the right tool(s) for each query type.',
            '- Make sure to look at chat history to get relevant information if tools dont provide sufficent results',
            location ? `User location: lat ${location.lat}, lng ${location.lng}` : '',
            `Current time: ${DateTime.now().toISO()}`,
        ].filter(Boolean).join('\n');

        console.log(`Got the Location ${location}`)

        // Build prompt and tool-calling agent
        const prompt = ChatPromptTemplate.fromMessages([
            ["system", systemPrompt],
            new MessagesPlaceholder("chat_history"),
            ["human", "{input}"],
            new MessagesPlaceholder("agent_scratchpad"),
        ]);
        const agent = await createToolCallingAgent({ llm, tools, prompt });
        const executor = new AgentExecutor({ agent, tools, returnIntermediateSteps: Boolean(debug) });

        // Convert messages to chat history format
        const chatHistory = messages.map(m => ({
            role: m.role as 'user' | 'assistant',
            content: m.content
        }));

        // Seed input
        const agentInput = userText || 'Hello';

        const result = await executor.invoke({ 
            input: agentInput, 
            chat_history: chatHistory 
        });

        let content = typeof result.output === 'string' ? result.output : JSON.stringify(result.output);

        // Post-processing: Ensure language consistency
        try {
            const languageConsistency = await ensureLanguageConsistency(userText, content);
            if (languageConsistency.needsTranslation && languageConsistency.confidence > 0.7) {
                console.log(`[agent.translation] Translated response from ${languageConsistency.sourceLanguage} to ${languageConsistency.targetLanguage}`);
                content = languageConsistency.translatedText;
            }
        } catch (translationError) {
            console.error('[agent.translation.error]', translationError);
            // Continue with original content if translation fails
        }

        try { await MessageService.saveMessage(CONSTANT_USER_ID, content, true); } catch {}

        return new Response(
            JSON.stringify({ message: { role: 'assistant', content }, ...(debug ? { debug: result } : {}) }),
            { headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('[agent.error]', error);
        return new Response(JSON.stringify({ error: error?.message || 'Unexpected error' }), { status: 500 });
    }
}


