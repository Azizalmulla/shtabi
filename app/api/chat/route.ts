import OpenAI from 'openai';
import { universalSearch, searchPlacesNearby } from '@/lib/google';
import { extractIntent, type ExtractorIntent, toPlaceIntent } from '@/lib/extractor';
import { MessageService } from '../../../lib/supabase';
import { ensureLanguageConsistency } from '@/lib/translation';

let LAST_DEBUG_LOG_MS = 0;

// Get constant user ID from environment
const CONSTANT_USER_ID = parseInt(process.env.USER_ID || '123456');

export async function POST(req: Request) {
    try {
        if (!process.env.OPENAI_API_KEY) {
            return new Response(
                JSON.stringify({ error: 'Missing OPENAI_API_KEY on server.' }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }

        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const url = new URL(req.url);
        const debugMode = url.searchParams.get('debug') === '1' || req.headers.get('x-shtabi-debug') === '1';
        // Debug flag + environment presence
        try {
            console.log('[shtabi.debug.flag]', { debug: debugMode, url: url.toString() });
            console.log('[shtabi.env]', {
                OPENAI_API_KEY: Boolean(process.env.OPENAI_API_KEY),
                GOOGLE_MAPS_API_KEY: Boolean(process.env.GOOGLE_MAPS_API_KEY)
            });
        } catch {}
        const body = await req.json().catch(() => ({} as any));
        const messages = Array.isArray(body?.messages) ? body.messages : [];
        const user = typeof body?.input === 'string' ? body.input : '';
        const userLoc = body?.location && typeof body.location.lat === 'number' && typeof body.location.lng === 'number' ? body.location : null;

        // Save user message to database immediately (before any processing)
        if (user && user.trim()) {
            try {
                console.log('[shtabi.db] Saving user message:', { user: user.substring(0, 50), userId: CONSTANT_USER_ID });
                const userSaveResult = await MessageService.saveMessage(CONSTANT_USER_ID, user, false);
                console.log('[shtabi.db] User message save result:', userSaveResult ? 'SUCCESS' : 'FAILED');
            } catch (dbError) {
                console.error('Error saving user message to database:', dbError);
                // Continue with processing even if DB save fails
            }
        }

        const model = process.env.OPENAI_MODEL || 'gpt-5-mini';

        const chatMessages = messages.length > 0
            ? messages
            : [{ role: 'user', content: user || 'Hello' }];

        // Extract structured intent using hybrid deterministic+ML system
        const last = chatMessages[chatMessages.length - 1]?.content || '';
        
        // Simple NOT-PLACES detection for pure greetings/chitchat
        const greetingPattern = /^(hi|hello|hey|yo|salam|salaam|as[- ]?salam|marhaba|hala|halla|ahlan|good morning|good afternoon|good evening|what's up|how are you|شلونك|شلونج|كيفك|مرحبا|سلام|السلام|هلا|أهلين)[\s\W]*$/i;
        const chitchatPattern = /^(how are you|what's up|thanks|thank you|شكرا|تسلم|ممتاز|زين|طيب|ok|okay|got it)[\s\W]*$/i;
        
        const isNotPlaces = greetingPattern.test(last.trim()) || chitchatPattern.test(last);
        
        try {
            console.log('[shtabi.debug.patterns]', JSON.stringify({
                input: last,
                greetingMatch: greetingPattern.test(last.trim()),
                chitchatMatch: chitchatPattern.test(last),
                isNotPlaces
            }));
        } catch {}
        
        let extractorIntent: ExtractorIntent | null = null;
        let placeIntent: any = null; // For compatibility with existing code
        
        if (!isNotPlaces) {
            // Extract sticky context from recent messages
            let previousExtractorIntent: ExtractorIntent | null = null;
            for (let i = chatMessages.length - 2; i >= Math.max(0, chatMessages.length - 6); i--) {
                const m = chatMessages[i];
                if (m.role === 'user') {
                    try {
                        const input = {
                            user_text: m.content || '',
                            previous_intent: null,
                            has_gps: Boolean(userLoc),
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
                has_gps: Boolean(userLoc),
                language_hint: "auto" as const,
                now_iso: new Date().toISOString()
            };
            try {
                extractorIntent = await extractIntent(extractorInput);
                
                // Debug log the extractor result
                console.log('[shtabi.debug.extractor]', JSON.stringify({
                    input: extractorInput.user_text,
                    intent: extractorIntent.intent,
                    descriptor: extractorIntent.descriptor,
                    brand: extractorIntent.brand || null,
                    confidence: extractorIntent.confidence
                }, null, 2));
            } catch (error) {
                console.error('[shtabi.debug.extractor.error]', error);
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
            
            // Convert to legacy PlaceIntent format for compatibility
            if (extractorIntent && extractorIntent.intent === 'places') {
                placeIntent = toPlaceIntent(extractorIntent, last);
                if (previousExtractorIntent && extractorIntent.descriptor === previousExtractorIntent.descriptor) {
                    placeIntent.stickyFrom = previousExtractorIntent.descriptor;
                }
            }
        }

        // Check for sticky selection (references to specific places from previous results)
        let stickySelection: { placeId: string; name: string } | null = null;
        const selectionPattern = /(the )?(first|second|third|fourth|1st|2nd|3rd|4th|one|that|this)(\s+(place|one|spot|restaurant|cafe|option))?/i;
        const isSelectingPlace = selectionPattern.test(last);
        
        if (isSelectingPlace) {
            // Look for recent assistant messages with place results to bind selection
            for (let i = chatMessages.length - 1; i >= Math.max(0, chatMessages.length - 4); i--) {
                const m = chatMessages[i];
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
        
        const isPlacesQuery = !isNotPlaces && extractorIntent?.intent === 'places' && 
            extractorIntent.confidence > 0.45;
        
        // region not part of extractor schema; keep simple
        const mentionsOtherRegion = false;

        // Handle NOT-PLACES intents: skip places pipeline entirely  
        if (isNotPlaces) {
            const completion = await openai.chat.completions.create({
                model,
                messages: [
                    {
                        role: 'system',
                        content: 'You are "Shtabi", a friendly Kuwait-savvy guide. The user sent a non-places message (greeting, chitchat, opinion, or random question). Reply naturally: warm, brief, and friendly in the user\'s language style (Arabic script → Arabic; Arabizi → Arabizi; otherwise English with light Kuwaiti slang). If it\'s a greeting, add ONE casual question about what they\'re looking for (coffee, food, malls, etc.). For other non-places topics, just respond helpfully. Do NOT include links or mention places APIs. Stay concise.'
                    },
                    ...chatMessages,
                ],
            });
            const message = completion.choices?.[0]?.message ?? { role: 'assistant', content: '' };
            return new Response(JSON.stringify({ message }), { headers: { 'Content-Type': 'application/json' } });
        }

        // Intent is now handled by the ExtractorAI

        let placesSummary = '';
        let apiDebug: any = null;
        try { console.log('[shtabi.debug.guard]', { 
            isPlacesQuery, 
            hasApiKey: !!process.env.GOOGLE_MAPS_API_KEY, 
            extractorIntent: extractorIntent ? {
                intent: extractorIntent.intent,
                descriptor: extractorIntent.descriptor,
                brand: extractorIntent.brand || null,
                confidence: extractorIntent.confidence
            } : null,
            placeIntent, 
            effectiveRaw 
        }); } catch {}
        
        const willEnterPlacesLogic = isPlacesQuery && process.env.GOOGLE_MAPS_API_KEY && placeIntent;
        const debugInfo = {
            isNotPlaces,
            extractorIntent_intent: extractorIntent?.intent,
            extractorIntent_confidence: extractorIntent?.confidence,
            isPlacesQuery,
            hasGoogleKey: !!process.env.GOOGLE_MAPS_API_KEY,
            placeIntent: !!placeIntent,
            willEnterPlacesLogic: !!willEnterPlacesLogic
        };
        
        try {
            console.log('[shtabi.debug.condition]', JSON.stringify(debugInfo));
        } catch {}
        
        // Debug logging enabled
        // (removed temporary debug return to let pipeline continue)
        
        if (isPlacesQuery && process.env.GOOGLE_MAPS_API_KEY && placeIntent) {
            try {
                // Build clean text query from extractor (no duplicates, no full sentences)
                const desc = extractorIntent?.descriptor?.trim();
                const brand = extractorIntent?.brand?.trim();
                
                // Use descriptor or brand directly - simple and clean
                let textQuery = brand ? brand : desc ? desc : "restaurant";
                
                // Handle known problematic queries for Kuwait/Google Places API
                if (textQuery === "japanese restaurant") {
                    textQuery = "sushi"; // More reliable in Kuwait
                }
                
                // Fix common 400 errors from Google Places API in Kuwait region
                const queryFixes: Record<string, string> = {
                    "burger": "burger spot", // Known to work from user's success case
                    "burger restaurant": "burger spot", // New ExtractorAI output
                    "hamburger": "burger spot",
                    "pizza": "pizza place", 
                    "coffee": "coffee shop",
                    "pharmacy": "pharmacy",
                    "bakery": "bakery"
                };
                
                if (queryFixes[textQuery]) {
                    textQuery = queryFixes[textQuery];
                }
                
                // Location bias
                const proximityMode = extractorIntent?.proximity ?? null;
                const baseRadiusM = proximityMode === "near_me" ? 2500 : 7000;
                
                // Open-now and ranking
                const openNow = extractorIntent?.openNow === true;
                const rankPref = extractorIntent?.ranking ?? "relevance";
                
                // Determine place types based on the query
                let includedTypes = ["restaurant"]; // Default for food-related queries
                if (textQuery.toLowerCase().includes("school")) {
                    includedTypes = ["school"];
                } else if (textQuery.toLowerCase().includes("hospital") || textQuery.toLowerCase().includes("clinic")) {
                    includedTypes = ["hospital"];
                } else if (textQuery.toLowerCase().includes("pharmacy")) {
                    includedTypes = ["pharmacy"];
                } else if (textQuery.toLowerCase().includes("bank")) {
                    includedTypes = ["bank"];
                } else if (textQuery.toLowerCase().includes("gas") || textQuery.toLowerCase().includes("fuel")) {
                    includedTypes = ["gas_station"];
                } else if (textQuery.toLowerCase().includes("gym") || textQuery.toLowerCase().includes("fitness")) {
                    includedTypes = ["gym"];
                } else if (textQuery.toLowerCase().includes("hotel")) {
                    includedTypes = ["lodging"];
                } else if (textQuery.toLowerCase().includes("mall") || textQuery.toLowerCase().includes("shopping")) {
                    includedTypes = ["shopping_mall"];
                } else if (textQuery.toLowerCase().includes("park")) {
                    includedTypes = ["park"];
                } else if (textQuery.toLowerCase().includes("museum")) {
                    includedTypes = ["museum"];
                } else if (textQuery.toLowerCase().includes("library")) {
                    includedTypes = ["library"];
                } else if (textQuery.toLowerCase().includes("church") || textQuery.toLowerCase().includes("mosque")) {
                    includedTypes = ["place_of_worship"];
                }
                // For food-related queries (pizza, burger, coffee, etc.), keep restaurant as the type

                const uniIntent = {
                    rawQuery: textQuery, // CLEAN! Only descriptor/brand, no full sentence
                    textQuery,
                    includedTypes,
                    wantsNear: proximityMode === "near_me",
                    wantsBest: rankPref === "best" || rankPref === "prominence",
                    wantsNow: openNow,
                    regionOverrideText: undefined,
                } as const;

                // Debug: log intent before running universal search
                if (debugMode) {
                    try {
                        console.log('[shtabi.debug.intent]', JSON.stringify(uniIntent));
                        console.log('[shtabi.debug.input]', JSON.stringify({ 
                            raw: last, 
                            hasUserLoc: Boolean(userLoc), 
                            placeIntent,
                            effectiveRaw 
                        }));
                    } catch {}
                }

                let result;
                let validPlaces: any[] = [];
                let dbg: any = {};
                
                try {
                    // Use Google Places universal search exclusively
                    result = await universalSearch(uniIntent, userLoc || undefined);
                    
                    // Keep only items with real Google place_id deep links
                    validPlaces = (result.places || []).filter((p: any) => {
                        return Boolean(p.placeId) && typeof p.mapsUrl === 'string' && p.mapsUrl.includes('?q=place_id:');
                    });
                    
                    dbg = {
                        rawQuery: textQuery,
                        usedSearchType: result.usedSearchType,
                        biasCenter: userLoc ? { lat: +userLoc.lat.toFixed(5), lng: +userLoc.lng.toFixed(5) } : null,
                        biasRadiusM: result.radiusMeters ?? baseRadiusM,
                        expanded: !!result.expanded,
                        candidates: (result.debug as any)?.candidates ?? result.places?.length ?? 0,
                        kept: validPlaces.length,
                        filteredOut: result.debug?.filteredOut ?? {},
                        top3: (result.places || []).slice(0,3).map((p: any) => ({
                            name: p.name, id: p.placeId, distM: p.distanceMeters
                        })),
                    };
                    
                    if (debugMode) {
                        console.log('[shtabi.debug.result]', JSON.stringify(dbg));
                    }
                } catch (error: any) {
                    console.error('[shtabi.universalSearch.error]', error);
                    // Fallback to empty result on error
                    result = { places: [], usedSearchType: 'Text', radiusMeters: baseRadiusM };
                    validPlaces = [];
                    dbg = {
                        rawQuery: textQuery,
                        usedSearchType: 'Text',
                        biasCenter: userLoc ? { lat: +userLoc.lat.toFixed(5), lng: +userLoc.lng.toFixed(5) } : null,
                        biasRadiusM: baseRadiusM,
                        expanded: false,
                        candidates: 0,
                        kept: 0,
                        filteredOut: {},
                        error: error.message || 'Unknown error'
                    };
                    if (debugMode) {
                        console.log('[shtabi.debug.result.error]', JSON.stringify(dbg));
                    }
                }

                // Debug: log compact result summary (search type, radius, expanded, counts)
                if (debugMode) {
                    try {
                        console.log(
                            '[shtabi.debug.result]',
                            JSON.stringify({
                                usedSearchType: result.usedSearchType,
                                biasCenter: result.debug?.biasCenter ?? null,
                                biasRadiusM: result.debug?.biasRadiusM ?? (result.radiusMeters ?? null),
                                expanded: Boolean(result.debug?.expanded ?? result.expanded),
                                candidates: (result.debug as any)?.candidatesCount ?? null,
                                kept: Array.isArray(result.places) ? result.places.length : 0,
                                keptHavePlaceId: Array.isArray(result.places) ? result.places.filter((p:any)=>p.placeId).length : 0,
                                filteredOut: result.debug?.filteredOut ?? null,
                                keptMinScore: result.debug?.keptMinScore ?? 0,
                                top3: (result.debug as any)?.top3 ?? [],
                            })
                        );
                    } catch {}
                }

                // Use the validPlaces already defined above
                
                // Build API debug echo for Network tab (before early return)
                if (debugMode) {
                    apiDebug = dbg;
                }

                const lines = validPlaces.map((p) => {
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
                    return `${p.name} — ${p.address}\nVibe: ${p.primaryTypeText || '—'}\nBudget: ${budget}\nRating: ${rating}\nStatus: ${status}${eta}${hours}${secondaryHours}\nMap: ${p.mapsUrl}`;
                });
                if (lines.length < 1) {
                    // Fallback: not enough valid API-backed items
                    placesSummary = 'I couldn\'t get solid matches from Google. Want me to run a strict nearby search (5–8 km)?';
                    
                    // Save assistant message to database before early return
                    try {
                        console.log('[shtabi.db] Saving assistant message (fallback):', placesSummary.substring(0, 50));
                        const assistantSaveResult = await MessageService.saveMessage(CONSTANT_USER_ID, placesSummary, true);
                        console.log('[shtabi.db] Assistant message save result:', assistantSaveResult ? 'SUCCESS' : 'FAILED');
                    } catch (dbError) {
                        console.error('Error saving assistant message (fallback) to database:', dbError);
                    }
                    
                    try { console.log('[SERVER_EARLY_RETURN]', { early: true, reason: 'fallback', kept: validPlaces.length }); } catch {}
                    if (debugMode && apiDebug) {
                        return new Response(
                            JSON.stringify({ message: { role: 'assistant', content: placesSummary }, debug: apiDebug }),
                            { headers: { 'Content-Type': 'application/json' } }
                        );
                    } else {
                        return new Response(
                            JSON.stringify({ message: { role: 'assistant', content: placesSummary } }),
                            { headers: { 'Content-Type': 'application/json' } }
                        );
                    }
                } else {
                    // Deterministic: compose the final response directly from API results
                    const composed = lines.join('\n\n');
                    
                    // Save assistant message to database before early return
                    try {
                        console.log('[shtabi.db] Saving assistant message (api_cards):', composed.substring(0, 50));
                        const assistantSaveResult = await MessageService.saveMessage(CONSTANT_USER_ID, composed, true);
                        console.log('[shtabi.db] Assistant message save result:', assistantSaveResult ? 'SUCCESS' : 'FAILED');
                    } catch (dbError) {
                        console.error('Error saving assistant message (api_cards) to database:', dbError);
                    }
                    
                    try { console.log('[SERVER_EARLY_RETURN]', { early: true, reason: 'api_cards', kept: validPlaces.length }); } catch {}
                    if (debugMode && apiDebug) {
                        return new Response(
                            JSON.stringify({ message: { role: 'assistant', content: composed }, debug: apiDebug }),
                            { headers: { 'Content-Type': 'application/json' } }
                        );
                    } else {
                        return new Response(
                            JSON.stringify({ message: { role: 'assistant', content: composed } }),
                            { headers: { 'Content-Type': 'application/json' } }
                        );
                    }
                }

                // (No-op) apiDebug already set above for early-return

                // Developer-only debug logging (server-side), rate-limited, no PII
                if (debugMode && Date.now() - LAST_DEBUG_LOG_MS > 2000) {
                    LAST_DEBUG_LOG_MS = Date.now();
                    const stickyDescriptor = placeIntent?.stickyFrom || null;
                    const modifiers: string[] = [];
                    if (placeIntent?.ranking === 'best') modifiers.push('best');
                    if (placeIntent?.proximity !== 'general') modifiers.push('closest');
                    if (placeIntent?.openNow) modifiers.push('open now');
                    const dbg = result.debug || {} as any;
                    const logObj = {
                        stickyDescriptor,
                        modifiers,
                        searchType: (result.usedSearchType || 'Text').toString().toLowerCase(),
                        usedTextQuery: dbg.usedTextQuery ?? effectiveRaw ?? null,
                        biasRadiusM: dbg.biasRadiusM ?? (result.radiusMeters ?? null),
                        expanded: Boolean(dbg.expanded ?? result.expanded),
                        finalCount: result.places.length,
                        filteredOut: { irrelevant: dbg.filteredOut?.irrelevant ?? null, duplicates: dbg.filteredOut?.duplicates ?? null },
                        keptMinScore: dbg.keptMinScore ?? 0,
                        confidence: placeIntent?.confidence ?? 0,
                    } as const;
                    try { console.log('[shtabi.debug]', JSON.stringify(logObj)); } catch {}
                }
            } catch {}
        }

        const completion = await openai.chat.completions.create({
            model,
            messages: [
                {
                    role: 'system',
                    content: `You are Shtabi, a places guide. Your replies must be grounded in server data only. You never invent venues, ratings, or links.

ABSOLUTE RULES:
- Server is the source of truth
- If placesSummary is provided → output it verbatim with no additions, rewords, or edits
- If fallbackLine is provided → output it verbatim with no additions  
- Never create venue names, ratings, distances, or map URLs
- Never show /maps/search links. Only show place_id deep links from server
- No post-processing, filtering, or ranking of results

UNIVERSAL INTENT HANDLING:
- Treat all user phrasings as valid ("yo hungry", "best burger spot", "pharmacy open now")
- Follow-ups inherit sticky descriptor from server context
- No client-side heuristics or inference

OUTPUT POLICY (STRICT):
- If placesSummary present: Output exactly the string. Nothing before, nothing after.
- Else if fallbackLine present: Output exactly the string. Nothing before, nothing after.  
- Else (no places data): Give short greeting + one question about categories

Language: When composing your own words (greetings only), mirror user language (Arabic/Arabizi/English) with light Kuwaiti tone. But when server provides cards/fallback, output them exactly as-is.`
                },
                ...chatMessages,
                ...(userLoc ? [{ role: 'system', content: `User location (approx): lat ${userLoc.lat}, lng ${userLoc.lng}` as const }] : []),
                ...(stickySelection ? [{ role: 'system', content: `Sticky selection: User is referring to "${stickySelection.name}" (place_id: ${stickySelection.placeId}). Use Place Details API for follow-up questions about this specific place.` as const }] : []),
                ...(placeIntent?.stickyFrom ? [{ role: 'system', content: `Context applied: User said "${last}" but with sticky context "${placeIntent.stickyFrom}" this becomes "${effectiveRaw}". Confidence: ${placeIntent.confidence.toFixed(2)}` as const }] : []),
                ...(placesSummary ? [{ role: 'system', content: `placesSummary:\n${placesSummary}` as const }] : []),
            ],
        });

        let message = completion.choices?.[0]?.message ?? { role: 'assistant', content: '' };
        
        // Post-processing: Ensure language consistency for chat route
        if (message.content) {
            try {
                const languageConsistency = await ensureLanguageConsistency(user, message.content);
                if (languageConsistency.needsTranslation && languageConsistency.confidence > 0.7) {
                    console.log(`[chat.translation] Translated response from ${languageConsistency.sourceLanguage} to ${languageConsistency.targetLanguage}`);
                    message = { ...message, content: languageConsistency.translatedText };
                }
            } catch (translationError) {
                console.error('[chat.translation.error]', translationError);
                // Continue with original content if translation fails
            }
        }
        
        // Save assistant response to database
        try {
            console.log('[shtabi.db] Saving assistant message (general):', message.content?.substring(0, 50));
            if (message.content) {
                const assistantSaveResult = await MessageService.saveMessage(CONSTANT_USER_ID, message.content, true);
                console.log('[shtabi.db] Assistant message save result:', assistantSaveResult ? 'SUCCESS' : 'FAILED');
            }
        } catch (dbError) {
            console.error('Error saving assistant message (general) to database:', dbError);
            // Continue with response even if DB save fails
        }
        
        const logObj = debugMode ? (apiDebug ?? null) : undefined;
        return new Response(
            JSON.stringify({ message, debug: logObj }),
            { headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        const status = error?.status || 500;
        const message = error?.message || 'Unexpected error.';
        return new Response(JSON.stringify({ error: message }), { status, headers: { 'Content-Type': 'application/json' } });
    }
}
