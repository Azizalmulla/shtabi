// Extractor AI - Structured Intent Extraction
import OpenAI from 'openai';

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

export type ExtractorIntent = {
    intent: "places" | "other";
    descriptor: string | null;
    brand: string | null;
    proximity: "near_me" | null;
    openNow: boolean;
    price: "low" | "mid" | "high" | null;
    ranking: "best" | "prominence" | null;
    language: "en" | "ar" | "mixed";
    confidence: number;
};

export type ExtractorInput = {
    user_text: string;
    previous_intent?: ExtractorIntent | null;
    has_gps: boolean;
    language_hint: "auto" | "en" | "ar" | "mixed";
    now_iso: string;
};

const EXTRACTOR_PROMPT = `You are ExtractorAI. Your job is to transform any free-form user query about places into a structured intent object for Google Places search.  

⚡ Rules:
1. Always extract a **clean descriptor** (the actual type of place: e.g., "burger restaurant", "italian restaurant", "coffee shop", "pharmacy", "barber shop").
   - REMOVE filler words like "what's the best", "around here", "near me", "I'm hungry for", "where can I find", "give me".
   - REMOVE adjectives like "best", "cheapest", "fancy", "closest", "open now" from the descriptor. Handle them as modifiers instead.

2. **Modifiers must be preserved separately**:
   - "best" → ranking = "prominence"
   - "closest / near me / around here" → proximity = "near_me"
   - "open now" → openNow = true
   - "cheap / inexpensive / affordable" → price = "low"
   - "fancy / upscale / expensive" → price = "high"

3. Always output the result in strict JSON with this schema:
{
  "intent": "places" | "other",
  "descriptor": string | null,
  "brand": string | null,
  "proximity": "near_me" | null,
  "openNow": boolean,
  "price": "low" | "mid" | "high" | null,
  "ranking": "best" | "prominence" | null,
  "language": "en" | "ar" | "mixed",
  "confidence": number (0 to 1)
}

4. **Descriptors must be clean, API-friendly search terms.**
   - Example: "burger restaurant", "sushi restaurant", "coffee shop", "hospital".
   - Never include filler words, modifiers, or whole sentences in the descriptor.
   - Only pass the descriptor to Google Places \`query\`. Modifiers are used separately.

5. Always normalize synonyms:
   - "burger place" → "burger restaurant"
   - "hamburger spot" → "burger restaurant"
   - "cafe" → "coffee shop"
   - "doctor / clinic" → "hospital"
   - "gym / fitness club" → "gym"

6. Confidence scoring:
   - 0.9+ if descriptor is crystal clear.
   - 0.6–0.8 if mostly clear but vague.
   - <0.45 if uncertain → intent = "other".

---

### ✅ Examples

**Input:**  
"I'm starving, what's the best burger spot near me open now?"  
**Output:**  
{
  "intent": "places",
  "descriptor": "burger restaurant",
  "brand": null,
  "proximity": "near_me",
  "openNow": true,
  "price": null,
  "ranking": "best",
  "language": "en",
  "confidence": 0.95
}

**Input:**  
"cheap sushi place around here"  
**Output:**  
{
  "intent": "places",
  "descriptor": "sushi restaurant",
  "brand": null,
  "proximity": "near_me",
  "openNow": false,
  "price": "low",
  "ranking": null,
  "language": "en",
  "confidence": 0.9
}

**Input:**  
"any fancy italian restaurant"  
**Output:**  
{

  "intent": "places",
  "descriptor": "italian restaurant",
  "brand": null,
  "proximity": null,
  "openNow": false,
  "price": "high",
  "ranking": null,
  "language": "en",
  "confidence": 0.9
}

⚡ With this, long messy sentences will never be sent to Google.
Google only ever sees:
query = "burger restaurant"
but you still respect: ranking=best, proximity=near_me, openNow=true, etc.`;

export async function extractIntent(input: ExtractorInput): Promise<ExtractorIntent> {
    try {
        const completion = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
                { role: 'system', content: EXTRACTOR_PROMPT },
                { role: 'user', content: input.user_text }
            ],
            temperature: 0.1,
            response_format: { type: 'json_object' }
        });

        const content = completion.choices[0]?.message?.content;
        if (!content) {
            throw new Error('No response from extractor');
        }

        const parsed = JSON.parse(content) as ExtractorIntent;
        
        // Validate required fields
        if (!parsed.intent || typeof parsed.confidence !== 'number') {
            throw new Error('Invalid extractor response schema');
        }

        return parsed;
    } catch (error) {
        console.error('[extractor.error]', error);
        
        // Fallback intent for errors
        return {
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

// Helper to convert ExtractorIntent to the existing PlaceIntent format for compatibility
export function toPlaceIntent(extracted: ExtractorIntent, rawQuery: string): any {
    // Determine place types based on the descriptor
    let placeTypes = ["restaurant"]; // Default
    const descriptor = extracted.descriptor?.toLowerCase() || "";
    
    if (descriptor.includes("school")) {
        placeTypes = ["school"];
    } else if (descriptor.includes("hospital") || descriptor.includes("clinic")) {
        placeTypes = ["hospital"];
    } else if (descriptor.includes("pharmacy")) {
        placeTypes = ["pharmacy"];
    } else if (descriptor.includes("bank")) {
        placeTypes = ["bank"];
    } else if (descriptor.includes("gas") || descriptor.includes("fuel")) {
        placeTypes = ["gas_station"];
    } else if (descriptor.includes("gym") || descriptor.includes("fitness")) {
        placeTypes = ["gym"];
    } else if (descriptor.includes("hotel")) {
        placeTypes = ["lodging"];
    } else if (descriptor.includes("mall") || descriptor.includes("shopping")) {
        placeTypes = ["shopping_mall"];
    } else if (descriptor.includes("park")) {
        placeTypes = ["park"];
    } else if (descriptor.includes("museum")) {
        placeTypes = ["museum"];
    } else if (descriptor.includes("library")) {
        placeTypes = ["library"];
    } else if (descriptor.includes("church") || descriptor.includes("mosque")) {
        placeTypes = ["place_of_worship"];
    }

    return {
        descriptor: extracted.descriptor,
        brand: extracted.brand ? [extracted.brand] : [],
        placeTypes,
        regionText: null,
        proximity: extracted.proximity === "near_me" ? "near_me" : "general",
        radiusKm: null,
        openNow: extracted.openNow === true,
        price: extracted.price === "low" ? "low" : 
               extracted.price === "high" ? "high" : 
               extracted.price === "mid" ? "mid" : null,
        ranking: extracted.ranking === "best" || extracted.ranking === "prominence" ? "best" : "relevance",
        language: extracted.language === "ar" ? "ar" : "en",
        stickyFrom: null, // Will be set by caller if inherited
        raw: rawQuery,
        confidence: extracted.confidence
    };
}