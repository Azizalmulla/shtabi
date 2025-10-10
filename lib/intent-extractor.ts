// Hybrid deterministic+ML intent extractor for places queries
// Moves accuracy into the server with robust schema-based extraction

export type PlaceIntent = {
  descriptor: string | null;      // "japanese restaurant", "coffee", "pharmacy"
  brand: string[];                // ["mcdonalds", "starbucks"]
  placeTypes: string[];           // google types, e.g. ["restaurant","cafe","pharmacy"]
  regionText: string | null;      // "in Salmiya", "in Hawalli"
  proximity: "near_me" | "closest" | "general";
  radiusKm: number | null;        // prefer 2–3km for near_me; else 7 → 15 expansion
  openNow: boolean;
  price: "low" | "mid" | "high" | null;
  ranking: "best" | "closest" | "relevance";
  language: "ar" | "en" | "mixed";
  stickyFrom: string | null;      // last descriptor for follow-ups like "closest one"
  raw: string;                    // original text (normalized)
  confidence: number;             // 0–1 combined score
};

// 1. Text normalization for Arabic+English+Arabizi
export function normalize(text: string): string {
  let t = text.toLowerCase();
  t = t.replace(/\s+/g, ' ').trim();
  
  // Arabic normalize
  t = t.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ|ئ/g,'و');
  t = t.replace(/ة/g,'ه'); // normalize ta marbuta
  t = t.normalize('NFKD').replace(/[\u064B-\u065F]/g, ''); // strip tashkeel/diacritics
  
  return t;
}

// 2. Deterministic signal detection
const SIGNALS = {
  proximity: /(near( me)?|nearby|close|around (me|here)|closest|قريب|جنب)/i,
  superlatives: /(best|top|highly rated|amazing|أفضل|احسن)/i,
  open: /(open now|open|right now|مفتوح|مفتوحة)/i,
  price: /(cheap|budget|affordable|expensive|فخم|غالي|رخيص)/i,
  region: /(in|بـ|في)\s+(salmiya|السالمية|hawalli|حولي|kuwait city|مدينة الكويت|avenues|الافنيوز|marina|مارينا|jahra|الجهراء|farwaniya|الفروانية|ahmadi|الاحمدي|mangaf|منجف|fintas|فنطاس|mahboula|المهبولة|fahaheel|الفحيحيل)/i,
};

// 3. Multilingual descriptor lexicon (cuisines + venue types)
const DESCRIPTOR_LEXICON: Record<string, string[]> = {
  "japanese restaurant": ["japanese", "ياباني", "sushi", "سوشي", "izakaya", "ramen", "راميين"],
  "coffee": ["coffee", "قهوة", "cafe", "كافيه", "espresso", "اسبريسو"],
  "burger": ["burger", "برجر", "hamburger", "هامبرجر"],
  "pizza": ["pizza", "بيتزا", "pizzeria", "بيتزيريا"],
  "lebanese restaurant": ["lebanese", "لبناني", "mezza", "مزة", "shawarma", "شاورما", "hummus", "حمص"],
  "indian restaurant": ["indian", "هندي", "curry", "كاري", "biryani", "برياني"],
  "chinese restaurant": ["chinese", "صيني", "noodles", "نودلز"],
  "italian restaurant": ["italian", "ايطالي", "pasta", "باستا", "spaghetti", "سباغيتي"],
  "steak restaurant": ["steak", "ستيك", "steakhouse", "ستيك هاوس", "grill", "جريل"],
  "pharmacy": ["pharmacy", "صيدلية", "drugstore", "drug store", "chemist"],
  "mall": ["mall", "مول", "shopping", "تسوق", "center", "سنتر"],
  "cinema": ["cinema", "سينما", "movie", "فيلم", "theater", "مسرح"],
  "hotel": ["hotel", "فندق", "resort", "منتجع"],
  "gym": ["gym", "جيم", "fitness", "لياقة"],
  "bakery": ["bakery", "مخبز", "bread", "خبز", "pastry", "معجنات"],
  "dessert": ["dessert", "حلويات", "ice cream", "ايس كريم", "sweets", "حلو"],
  "bar": ["bar", "بار", "pub", "نادي", "lounge", "صالة"],
  "shisha": ["shisha", "شيشة", "hookah", "هوكا", "arghileh", "ارجيلة"]
};

// 4. Brand lexicon (top chains in Kuwait)
const BRAND_LEXICON: Record<string, string[]> = {
  "mcdonalds": ["mcdonalds", "mcdonald's", "ماكدونالدز", "ماك"],
  "kfc": ["kfc", "kentucky", "كنتاكي"],
  "starbucks": ["starbucks", "ستاربكس"],
  "costa": ["costa", "كوستا"],
  "burger king": ["burger king", "برجر كينج"],
  "shake shack": ["shake shack", "شيك شاك"],
  "five guys": ["five guys", "فايف جايز"],
  "pizza hut": ["pizza hut", "بيتزا هت"],
  "hardees": ["hardees", "هارديز"],
  "subway": ["subway", "صب واي"],
  "dunkin": ["dunkin", "دانكن"],
  "tim hortons": ["tim hortons", "تيم هورتنز"],
  "carrefour": ["carrefour", "كارفور"],
  "lulu": ["lulu", "لولو"],
  "sultan center": ["sultan center", "سلطان سنتر"],
  "ikea": ["ikea", "ايكيا"]
};

// 5. Google Places types mapping
const PLACE_TYPES_MAP: Record<string, string[]> = {
  "japanese restaurant": ["restaurant"],
  "coffee": ["cafe", "coffee_shop"],
  "burger": ["restaurant"],
  "pizza": ["restaurant"],
  "lebanese restaurant": ["restaurant"],
  "indian restaurant": ["restaurant"],
  "chinese restaurant": ["restaurant"], 
  "italian restaurant": ["restaurant"],
  "steak restaurant": ["restaurant"],
  "pharmacy": ["pharmacy"],
  "mall": ["shopping_mall"],
  "cinema": ["movie_theater"],
  "hotel": ["lodging"],
  "gym": ["gym"],
  "bakery": ["bakery"],
  "dessert": ["bakery"],
  "bar": ["bar"],
  "shisha": ["restaurant", "bar"]
};

// 6. Fuzzy string matching for brands (Levenshtein distance ≤2)
function levenshteinDistance(a: string, b: string): number {
  const matrix = [];
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

function fuzzyMatchBrand(text: string): string[] {
  const matches: string[] = [];
  const normalizedText = normalize(text);
  
  for (const [brand, variants] of Object.entries(BRAND_LEXICON)) {
    for (const variant of variants) {
      const normalizedVariant = normalize(variant);
      if (normalizedText.includes(normalizedVariant) || 
          levenshteinDistance(normalizedText, normalizedVariant) <= 2) {
        matches.push(brand);
        break;
      }
    }
  }
  
  return [...new Set(matches)];
}

// 7. Deterministic extraction
function extractDeterministic(normalizedText: string): Partial<PlaceIntent> {
  const intent: Partial<PlaceIntent> = {};
  
  // Proximity detection
  if (SIGNALS.proximity.test(normalizedText)) {
    intent.proximity = normalizedText.includes('closest') ? 'closest' : 'near_me';
  } else {
    intent.proximity = 'general';
  }
  
  // Ranking detection
  if (SIGNALS.superlatives.test(normalizedText)) {
    intent.ranking = 'best';
  } else if (intent.proximity === 'closest') {
    intent.ranking = 'closest';
  } else {
    intent.ranking = 'relevance';
  }
  
  // Open now detection
  intent.openNow = SIGNALS.open.test(normalizedText);
  
  // Price detection
  if (/(cheap|budget|affordable|رخيص)/i.test(normalizedText)) {
    intent.price = 'low';
  } else if (/(expensive|فخم|غالي)/i.test(normalizedText)) {
    intent.price = 'high';
  } else {
    intent.price = null;
  }
  
  // Region detection
  const regionMatch = normalizedText.match(SIGNALS.region);
  if (regionMatch) {
    intent.regionText = regionMatch[0];
  }
  
  // Descriptor detection
  for (const [descriptor, variants] of Object.entries(DESCRIPTOR_LEXICON)) {
    for (const variant of variants) {
      if (normalize(normalizedText).includes(normalize(variant))) {
        intent.descriptor = descriptor;
        intent.placeTypes = PLACE_TYPES_MAP[descriptor] || [];
        break;
      }
    }
    if (intent.descriptor) break;
  }
  
  // Brand detection
  intent.brand = fuzzyMatchBrand(normalizedText);
  
  // Language detection
  const hasArabic = /[\u0600-\u06FF]/.test(normalizedText);
  const hasEnglish = /[a-zA-Z]/.test(normalizedText);
  if (hasArabic && hasEnglish) {
    intent.language = 'mixed';
  } else if (hasArabic) {
    intent.language = 'ar';
  } else {
    intent.language = 'en';
  }
  
  return intent;
}

// 8. Confidence scoring
export function scoreConfidence(intent: PlaceIntent): number {
  let score = 0;
  if (intent.descriptor) score += 0.35;
  if (intent.brand.length) score += 0.15;
  if (intent.placeTypes.length) score += 0.2;
  if (intent.proximity !== 'general') score += 0.1;
  if (intent.openNow) score += 0.05;
  if (intent.ranking !== 'relevance') score += 0.05;
  return Math.min(1, score);
}

// 9. Sticky context inheritance
export function inheritSticky(intent: PlaceIntent, sticky?: PlaceIntent): PlaceIntent {
  if (!sticky) return intent;
  
  if (!intent.descriptor && sticky.descriptor) {
    intent.descriptor = sticky.descriptor;
    intent.placeTypes = intent.placeTypes.length ? intent.placeTypes : sticky.placeTypes;
    intent.brand = intent.brand.length ? intent.brand : sticky.brand;
    intent.stickyFrom = sticky.descriptor;
  }
  
  // Inherit region if not specified
  if (!intent.regionText && sticky.regionText) {
    intent.regionText = sticky.regionText;
  }
  
  return intent;
}

// 10. Main extraction function
export async function extractIntent(
  rawText: string, 
  stickyContext?: PlaceIntent,
  useMLFallback: boolean = true
): Promise<PlaceIntent> {
  const normalizedText = normalize(rawText);
  
  // Start with deterministic extraction
  const deterministicResult = extractDeterministic(normalizedText);
  
  // Build base intent
  let intent: PlaceIntent = {
    descriptor: deterministicResult.descriptor || null,
    brand: deterministicResult.brand || [],
    placeTypes: deterministicResult.placeTypes || [],
    regionText: deterministicResult.regionText || null,
    proximity: deterministicResult.proximity || 'general',
    radiusKm: deterministicResult.proximity === 'near_me' ? 2.5 : 
              deterministicResult.proximity === 'closest' ? 3 : null,
    openNow: deterministicResult.openNow || false,
    price: deterministicResult.price || null,
    ranking: deterministicResult.ranking || 'relevance',
    language: deterministicResult.language || 'en',
    stickyFrom: null,
    raw: normalizedText,
    confidence: 0
  };
  
  // Apply sticky context inheritance
  intent = inheritSticky(intent, stickyContext);
  
  // Calculate confidence
  intent.confidence = scoreConfidence(intent);
  
  // If confidence is low and no descriptor found, could call ML fallback here
  // For now, we'll work with deterministic results
  
  return intent;
}
