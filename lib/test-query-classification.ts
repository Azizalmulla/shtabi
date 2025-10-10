// Test file to verify query classification works correctly for all cases
// This tests the regex patterns to ensure proper routing

function testQueryClassification() {
    console.log('🧪 Testing Query Classification Patterns...\n');

    // Current patterns after the fix
    const greetingPattern = /^(hi|hello|hey|yo|salam|salaam|as[- ]?salam|marhaba|hala|halla|ahlan|good morning|good afternoon|good evening|what's up|how are you|شلونك|شلونج|كيفك|مرحبا|سلام|السلام|هلا|أهلين)[\s\W]*$/i;
    const chitchatPattern = /^(how are you|what's up|thanks|thank you|شكرا|تسلم|ممتاز|زين|طيب|ok|okay|got it)[\s\W]*$/i;

    // Test cases that should be classified as GREETING/CHITCHAT (should go to simple chat)
    const shouldBeGreetingChitchat = [
        // Pure greetings
        "hi",
        "hello",
        "hey",
        "salam",
        "مرحبا",
        "السلام عليكم",
        "good morning",
        "what's up",
        
        // Pure chitchat
        "thanks",
        "thank you",
        "شكرا",
        "ok",
        "okay",
        "got it",
        "perfect",
        "nice", // Just the word "nice" alone
        "cool", // Just the word "cool" alone
        "great", // Just the word "great" alone
    ];

    // Test cases that should go through INTENT EXTRACTION (should NOT be classified as greeting/chitchat)
    const shouldGoToIntentExtraction = [
        // Places queries with descriptive words
        "best burger restaurant near me",
        "cool coffee shop in Kuwait",
        "nice sushi place",
        "great pizza restaurant",
        "awesome mall",
        "perfect pharmacy",
        
        // Event queries
        "is there any cool fun events going to happen in kuwait?",
        "what are the nice events this weekend?",
        "great concerts in Kuwait",
        "awesome festivals happening",
        
        // General knowledge queries
        "what's the weather like today?",
        "tell me about Kuwait history",
        "how do I apply for a visa?",
        "what's the best time to visit Kuwait?",
        
        // Mixed language queries
        "أريد nice restaurant",
        "cool مطعم في الكويت",
        
        // Questions with descriptive words
        "where can I find a nice hotel?",
        "what are the cool places to visit?",
        "show me great restaurants",
        "any awesome malls around?",
        
        // Complex queries
        "I'm looking for a cool, trendy coffee shop with nice atmosphere",
        "best and most awesome burger joint in Salmiya",
        "nice, affordable restaurants with great reviews",
    ];

    console.log('✅ SHOULD BE CLASSIFIED AS GREETING/CHITCHAT (go to simple chat):');
    console.log('='.repeat(60));
    
    let greetingChitchatCorrect = 0;
    for (const query of shouldBeGreetingChitchat) {
        const isGreeting = greetingPattern.test(query.trim());
        const isChitchat = chitchatPattern.test(query.trim());
        const isGreetingOrChitchat = isGreeting || isChitchat;
        
        const status = isGreetingOrChitchat ? '✅ CORRECT' : '❌ WRONG';
        if (isGreetingOrChitchat) greetingChitchatCorrect++;
        
        console.log(`${status} "${query}" → Greeting: ${isGreeting}, Chitchat: ${isChitchat}`);
    }

    console.log('\n❌ SHOULD GO TO INTENT EXTRACTION (NOT greeting/chitchat):');
    console.log('='.repeat(60));
    
    let intentExtractionCorrect = 0;
    for (const query of shouldGoToIntentExtraction) {
        const isGreeting = greetingPattern.test(query.trim());
        const isChitchat = chitchatPattern.test(query.trim());
        const isGreetingOrChitchat = isGreeting || isChitchat;
        
        const status = !isGreetingOrChitchat ? '✅ CORRECT' : '❌ WRONG';
        if (!isGreetingOrChitchat) intentExtractionCorrect++;
        
        console.log(`${status} "${query}" → Greeting: ${isGreeting}, Chitchat: ${isChitchat}`);
    }

    // Summary
    const totalGreetingChitchat = shouldBeGreetingChitchat.length;
    const totalIntentExtraction = shouldGoToIntentExtraction.length;
    const totalCorrect = greetingChitchatCorrect + intentExtractionCorrect;
    const totalTests = totalGreetingChitchat + totalIntentExtraction;

    console.log('\n📊 SUMMARY:');
    console.log('='.repeat(60));
    console.log(`Greeting/Chitchat Tests: ${greetingChitchatCorrect}/${totalGreetingChitchat} correct`);
    console.log(`Intent Extraction Tests: ${intentExtractionCorrect}/${totalIntentExtraction} correct`);
    console.log(`Overall: ${totalCorrect}/${totalTests} correct (${((totalCorrect/totalTests)*100).toFixed(1)}%)`);

    if (totalCorrect === totalTests) {
        console.log('\n🎉 ALL TESTS PASSED! The fix works correctly for all cases.');
    } else {
        console.log('\n⚠️  SOME TESTS FAILED! The fix may need adjustment.');
    }

    // Test the specific problematic case
    console.log('\n🎯 SPECIFIC TEST - Original Problem Case:');
    console.log('='.repeat(60));
    const originalQuery = "Is there any cool fun events going to happen in Kuwait?";
    const isGreeting = greetingPattern.test(originalQuery.trim());
    const isChitchat = chitchatPattern.test(originalQuery.trim());
    const isGreetingOrChitchat = isGreeting || isChitchat;
    
    console.log(`Query: "${originalQuery}"`);
    console.log(`Is Greeting: ${isGreeting}`);
    console.log(`Is Chitchat: ${isChitchat}`);
    console.log(`Will go to simple chat: ${isGreetingOrChitchat}`);
    console.log(`Will go to intent extraction: ${!isGreetingOrChitchat}`);
    
    if (!isGreetingOrChitchat) {
        console.log('✅ FIXED! This query will now go through intent extraction and get proper search results.');
    } else {
        console.log('❌ STILL BROKEN! This query will still go to simple chat.');
    }
}

// Export for potential use
export { testQueryClassification };

// Uncomment to run tests
// testQueryClassification();
