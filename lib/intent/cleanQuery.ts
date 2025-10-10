// Clean user text to descriptor/brand only for Google Places Text Search
const PROXIMITY = [
  'near me','nearby','around here','close by','closest','closest to me','close to me',
  'حولي','قريب','قريبة','بالقرب','قريب مني','قريبة مني'
];
const SUPERLATIVES = [
  'best','top','great','good','nice','popular','famous','recommended',
  'افضل','الأفضل','الاحسن','احسن','الأجود','الأشهر','مشهور'
];
const OPEN_NOW = ['open now','opens now','24/7','24 7','٢٤ ساعة','مفتوح','الآن','الحين'];
const PRICE = ['cheap','expensive','budget','luxury','رخيص','غالي','فخم'];
const FILLER = [
  'what is','what\'s','whats','where is','where\'s','hottest','i am','i\'m','im',
  'i just','i want','please','pls','hey','hello','hi','yo','yalla','بالكويت','في الكويت'
];

const WORD_SEP = /[^\p{L}\p{N}]+/u;

function norm(arOrEn: string) {
  // light normalization (Arabic alef variants + trim spaces)
  return arOrEn
    .replace(/[إأآ]/g, 'ا')
    .replace(/[ى]/g, 'ي')
    .replace(/[ة]/g, 'ه')
    .toLowerCase()
    .trim();
}

function removePhrases(s: string, phrases: string[]) {
  let out = s;
  for (const p of phrases) {
    const re = new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`, 'gi');
    out = out.replace(re, ' ');
  }
  return out;
}

/** Keep only meaningful descriptor/brand tokens; strip proximity/superlatives/etc. */
export function cleanToDescriptor(raw: string, fallbackDescriptor?: string): string {
  // If we already have a good fallback descriptor, prefer it for cleaning
  if (fallbackDescriptor && fallbackDescriptor.trim()) {
    return fallbackDescriptor.trim();
  }

  let s = norm(raw);

  // Strip known non-descriptor phrases
  s = removePhrases(s, [...PROXIMITY, ...SUPERLATIVES, ...OPEN_NOW, ...PRICE, ...FILLER]);

  // Remove question words and glue
  s = s.replace(/\b(around|about|the|a|an|to|for|with|in|at|on)\b/gi, ' ');

  // If user wrote "what's the best japanese restaurant near me"
  // we want "japanese restaurant"
  const tokens = s.split(WORD_SEP).filter(Boolean);

  // Hard keep list of cuisines/venues you already maintain:
  const CUISINES = ['japanese','sushi','ramen','lebanese','burger','pizza','coffee','pharmacy','car','wash','cinema','mall','restaurant','shawarma','italian','indian','thai','chinese','seafood','bakery','قهوة','ياباني','لبناني','برجر','بيتزا','صيدلية','سينما','مول','مطعم','شاورما','ايطالي','هندي','تايلندي','صيني','مأكولات','بحرية','مخبز'];
  const BRANDS = ['mcdonalds','burger','king','five','guys','starbucks','shakeshack','shake','shack','papa','johns','dominos','boots','elevation','johnny','rockets','ماكدونالدز','ستاربكس','شاورما','كنتاكي','برجر','كينج','فايف','جايز','شيك','شاك','بابا','جونز','دومينوز'];

  // Keep tokens that match known descriptors OR common venue type patterns
  const keep = tokens.filter(t =>
    t.length >= 3 && (
      CUISINES.includes(t) || 
      BRANDS.includes(t) || 
      /restaurant|cafe|coffee|pharmacy|wash|burger|pizza|sushi|ramen|grill|steak|bistro|izakaya|shawarma|مطعم|كافيه|قهوة|صيدلية|برجر|بيتزا|سوشي|راميين|جريل|ستيك|شاورما|tapas|bar|pub/.test(t)
    )
  );

  // Join back into a concise descriptor phrase
  const descriptor = keep.join(' ').trim();

  return descriptor || (fallbackDescriptor ?? '');
}

// Helper to build clean query from intent
export function buildTextQueryFromIntent(intent: any): { query: string, radiusMeters: number } {
  // Prefer explicit descriptor or brand - don't use rawQuery for cleaning
  let query = '';
  
  if (intent.descriptor) {
    query = intent.descriptor.trim();
  } else if (intent.brand?.length) {
    query = Array.isArray(intent.brand) ? intent.brand.join(' ') : intent.brand;
  } else if (intent.key && intent.key !== 'generic') {
    query = intent.key;
  } else {
    // Last resort: clean the raw query
    query = cleanToDescriptor(intent.rawQuery || '', '');
  }

  const proximityMode = intent.proximity === 'near_me' || intent.proximity === 'closest' || intent.wantsNear;
  const radiusMeters = proximityMode ? 2500 : 7000; // start radius

  return { query: query.trim(), radiusMeters };
}
