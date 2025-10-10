"use client";

// Helper function to detect if a query is likely a place search
function isPlaceSearch(query: string): boolean {
  const placeKeywords = [
    // Food & dining
    "restaurant",
    "cafe",
    "coffee",
    "food",
    "eat",
    "dining",
    "lunch",
    "dinner",
    "breakfast",
    "burger",
    "pizza",
    "sushi",
    "pasta",
    "chicken",
    "beef",
    "seafood",
    "vegetarian",
    "italian",
    "chinese",
    "japanese",
    "indian",
    "mexican",
    "thai",
    "korean",
    "lebanese",
    "fast food",
    "fine dining",
    "buffet",
    "brunch",
    "snack",
    "dessert",
    "ice cream",

    // Services
    "pharmacy",
    "hospital",
    "clinic",
    "doctor",
    "dentist",
    "bank",
    "atm",
    "gas station",
    "gym",
    "fitness",
    "spa",
    "salon",
    "barber",
    "beauty",
    "massage",

    // Shopping
    "mall",
    "shopping",
    "store",
    "shop",
    "market",
    "supermarket",
    "grocery",
    "clothes",
    "fashion",
    "electronics",
    "bookstore",
    "jewelry",

    // Entertainment
    "cinema",
    "movie",
    "theater",
    "park",
    "museum",
    "library",
    "gallery",
    "club",
    "bar",
    "pub",
    "nightclub",
    "entertainment",

    // Religious
    "mosque",
    "church",
    "temple",
    "worship",

    // General place indicators
    "near me",
    "nearby",
    "around here",
    "close to",
    "in the area",
    "best",
    "good",
    "popular",
    "famous",
    "recommended",
    "open now",
    "open today",
    "24 hours",
    "late night",
  ];

  const normalizedQuery = query.toLowerCase().trim();

  // Check for place keywords
  const hasPlaceKeyword = placeKeywords.some((keyword) =>
    normalizedQuery.includes(keyword)
  );

  // Additional heuristics for place searches
  const hasLocationIndicators =
    /(near|around|close|in the area|nearby|here|there)/i.test(normalizedQuery);
  const hasQualityIndicators =
    /(best|good|great|amazing|popular|famous|recommended|top)/i.test(
      normalizedQuery
    );
  const hasTimeIndicators =
    /(open now|open today|24 hours|late night|early morning)/i.test(
      normalizedQuery
    );
  const hasQuestionWords =
    /(where|what|which|how many|show me|find me|looking for)/i.test(
      normalizedQuery
    );

  // Consider it a place search if it has place keywords OR location/quality/time indicators with question words
  return (
    hasPlaceKeyword ||
    (hasLocationIndicators && hasQuestionWords) ||
    (hasQualityIndicators && hasQuestionWords) ||
    (hasTimeIndicators && hasQuestionWords)
  );
}

// Helper function to extract place type from query for dynamic loading message
function getPlaceTypeFromQuery(query: string): string {
  const normalizedQuery = query.toLowerCase();

  // Food categories
  if (
    normalizedQuery.includes("burger") ||
    normalizedQuery.includes("hamburger")
  )
    return "burger spots";
  if (normalizedQuery.includes("pizza")) return "pizza places";
  if (normalizedQuery.includes("coffee") || normalizedQuery.includes("cafe"))
    return "coffee shops";
  if (normalizedQuery.includes("sushi") || normalizedQuery.includes("japanese"))
    return "sushi restaurants";
  if (normalizedQuery.includes("italian")) return "italian restaurants";
  if (normalizedQuery.includes("chinese")) return "chinese restaurants";
  if (normalizedQuery.includes("indian")) return "indian restaurants";
  if (normalizedQuery.includes("mexican")) return "mexican restaurants";
  if (normalizedQuery.includes("thai")) return "thai restaurants";
  if (normalizedQuery.includes("korean")) return "korean restaurants";
  if (normalizedQuery.includes("lebanese")) return "lebanese restaurants";
  if (normalizedQuery.includes("fast food")) return "fast food places";
  if (normalizedQuery.includes("fine dining")) return "fine dining restaurants";
  if (
    normalizedQuery.includes("dessert") ||
    normalizedQuery.includes("ice cream")
  )
    return "dessert places";

  // Services
  if (normalizedQuery.includes("pharmacy")) return "pharmacies";
  if (
    normalizedQuery.includes("hospital") ||
    normalizedQuery.includes("clinic")
  )
    return "hospitals";
  if (normalizedQuery.includes("bank") || normalizedQuery.includes("atm"))
    return "banks";
  if (
    normalizedQuery.includes("gas station") ||
    normalizedQuery.includes("fuel")
  )
    return "gas stations";
  if (normalizedQuery.includes("gym") || normalizedQuery.includes("fitness"))
    return "gyms";
  if (normalizedQuery.includes("spa") || normalizedQuery.includes("salon"))
    return "spas";
  if (normalizedQuery.includes("barber")) return "barber shops";

  // Shopping
  if (normalizedQuery.includes("mall") || normalizedQuery.includes("shopping"))
    return "shopping malls";
  if (
    normalizedQuery.includes("supermarket") ||
    normalizedQuery.includes("grocery")
  )
    return "supermarkets";
  if (normalizedQuery.includes("bookstore")) return "bookstores";

  // Entertainment
  if (normalizedQuery.includes("cinema") || normalizedQuery.includes("movie"))
    return "cinemas";
  if (normalizedQuery.includes("park")) return "parks";
  if (normalizedQuery.includes("museum")) return "museums";
  if (normalizedQuery.includes("library")) return "libraries";
  if (normalizedQuery.includes("club") || normalizedQuery.includes("bar"))
    return "bars and clubs";

  // Religious
  if (normalizedQuery.includes("mosque")) return "mosques";
  if (normalizedQuery.includes("church")) return "churches";

  // Generic fallbacks
  if (
    normalizedQuery.includes("restaurant") ||
    normalizedQuery.includes("food")
  )
    return "restaurants";
  if (normalizedQuery.includes("shop") || normalizedQuery.includes("store"))
    return "shops";

  // Default fallback
  return "places";
}

// Helper function to generate dynamic loading message
function getLoadingMessage(query: string): string {
  if (!query.trim()) return "Thinking…";

  if (isPlaceSearch(query)) {
    const placeType = getPlaceTypeFromQuery(query);
    // Add some variety to the loading messages
    const loadingVariations = [
      `Finding ${placeType} nearby…`,
      `Searching for ${placeType}…`,
      `Looking for ${placeType} in your area…`,
      `Discovering ${placeType} nearby…`,
    ];
    // Use a simple hash to consistently pick the same variation for the same query
    const hash = query.split("").reduce((a, b) => {
      a = (a << 5) - a + b.charCodeAt(0);
      return a & a;
    }, 0);
    return loadingVariations[Math.abs(hash) % loadingVariations.length];
  }

  return "Thinking…";
}

// Loading Animation Component
export function LoadingAnimation({ 
  text, 
  query 
}: { 
  text?: string; 
  query?: string; 
}) {
  const loadingText = query ? getLoadingMessage(query) : (text || "Thinking…");

  return (
    <div className="loadingContainer">
      <div className="loadingDots">
        <div className="loadingDot"></div>
        <div className="loadingDot"></div>
        <div className="loadingDot"></div>
      </div>
      <span className="loadingText">{loadingText}</span>
    </div>
  );
}
