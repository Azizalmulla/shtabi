// Test file for translation functionality
// This can be run to test the translation layer
import { detectLanguage, translateText, ensureLanguageConsistency } from './translation';

async function testTranslation() {
    console.log('🧪 Testing Translation Layer...\n');

    // Test 1: Language Detection
    console.log('1. Testing Language Detection:');
    const englishText = "Hello, how are you today?";
    const arabicText = "مرحبا، كيف حالك اليوم؟";
    const mixedText = "Hello مرحبا, how are you كيف حالك?";

    const englishDetection = await detectLanguage(englishText);
    const arabicDetection = await detectLanguage(arabicText);
    const mixedDetection = await detectLanguage(mixedText);

    console.log(`English: "${englishText}" → ${englishDetection.language} (${(englishDetection.confidence * 100).toFixed(1)}%)`);
    console.log(`Arabic: "${arabicText}" → ${arabicDetection.language} (${(arabicDetection.confidence * 100).toFixed(1)}%)`);
    console.log(`Mixed: "${mixedText}" → ${mixedDetection.language} (${(mixedDetection.confidence * 100).toFixed(1)}%)\n`);

    // Test 2: Direct Translation
    console.log('2. Testing Direct Translation:');
    const kuwaitiEventText = "هناك فعاليات رائعة تقام في الكويت هذا الأسبوع، بما في ذلك مهرجان الطعام في السالمية ومعرض الفنون في الأفنيوز";
    
    const translationResult = await translateText(kuwaitiEventText, 'en');
    console.log(`Arabic to English:`);
    console.log(`Source: ${translationResult.sourceLanguage}`);
    console.log(`Target: ${translationResult.targetLanguage}`);
    console.log(`Needs Translation: ${translationResult.needsTranslation}`);
    console.log(`Confidence: ${(translationResult.confidence * 100).toFixed(1)}%`);
    console.log(`Translated: ${translationResult.translatedText}\n`);

    // Test 3: Language Consistency Check
    console.log('3. Testing Language Consistency:');
    const userQuery = "Is there any cool fun events going to happen in Kuwait?";
    const arabicResponse = "نعم، هناك العديد من الفعاليات الممتعة في الكويت هذا الشهر. يمكنك زيارة مهرجان الكويت الثقافي أو الذهاب إلى السالمية للمطاعم الجديدة.";

    const consistencyResult = await ensureLanguageConsistency(userQuery, arabicResponse);
    console.log(`User Query (${consistencyResult.sourceLanguage}): "${userQuery}"`);
    console.log(`AI Response (${consistencyResult.targetLanguage}): "${arabicResponse}"`);
    console.log(`Needs Translation: ${consistencyResult.needsTranslation}`);
    console.log(`Confidence: ${(consistencyResult.confidence * 100).toFixed(1)}%`);
    console.log(`Translated Response: ${consistencyResult.translatedText}\n`);

    console.log('✅ Translation tests completed!');
}

// Export for potential use in other files
export { testTranslation };

// Uncomment the line below to run tests when this file is executed directly
// testTranslation().catch(console.error);
