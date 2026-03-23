/**
 * Manual test — Chrome via Puppeteer
 *
 * First time: Chrome opens → you log in to X manually → session persists
 * Next time: auto login
 */
import { ChromeManager } from "../src/browser/chrome-manager.js";
import { XActions } from "../src/browser/x-actions.js";
import { analyzeVoice } from "../src/services/voice-fingerprint.js";
import { filterByNiche } from "../src/services/tweet-filter.js";

async function main() {
  const chrome = new ChromeManager({});

  try {
    console.log("\n=== TEST 1: Open Chrome ===");
    const page = await chrome.getPage();
    console.log("✅ Chrome opened + Puppeteer connected");

    console.log("\n=== TEST 2: Go to X and check login ===");
    await page.goto("https://x.com/home", { waitUntil: "domcontentloaded", timeout: 30000 });
    await new Promise((r) => setTimeout(r, 5000));
    const url = page.url();
    console.log("URL:", url);

    if (url.includes("/login") || url.includes("/i/flow/login")) {
      console.log("\n⚠️  Not logged in to X. Please log in manually on the Chrome window that just opened.");
      console.log("After logging in, press Enter in the terminal to continue...");
      await new Promise((r) => process.stdin.once("data", r));

      // Reload after manual login
      await page.goto("https://x.com/home", { waitUntil: "domcontentloaded", timeout: 30000 });
      await new Promise((r) => setTimeout(r, 5000));
      const newUrl = page.url();
      console.log("URL after login:", newUrl);
      if (newUrl.includes("/login")) {
        console.log("❌ Still not logged in. Stopping test.");
        return;
      }
    }
    console.log("✅ Logged in to X");

    const x = new XActions(page);

    console.log("\n=== TEST 3: Crawl tweets from @elonmusk ===");
    const tweets = await x.getRecentTweets("elonmusk", 5);
    console.log(`✅ ${tweets.length} tweets:`);
    for (const t of tweets) {
      console.log(`  [${t.tweetId}] ${t.content.slice(0, 80)}...`);
    }

    console.log("\n=== TEST 4: Scroll newsfeed ===");
    const feedTweets = await x.scrollNewsfeed(3);
    console.log(`✅ ${feedTweets.length} tweets in newsfeed`);
    for (const t of feedTweets.slice(0, 3)) {
      console.log(`  @${t.authorHandle}: ${t.content.slice(0, 80)}...`);
    }

    console.log("\n=== TEST 5: Search 'AI startup' ===");
    const searchResults = await x.searchTweets("AI startup", 5);
    console.log(`✅ ${searchResults.length} results`);
    for (const t of searchResults.slice(0, 3)) {
      console.log(`  @${t.authorHandle}: ${t.content.slice(0, 80)}...`);
    }

    console.log("\n=== TEST 6: Filter niche ===");
    const nicheResults = filterByNiche(searchResults, ["ai", "startup"]);
    console.log(`✅ ${nicheResults.length}/${searchResults.length} match niche`);

    console.log("\n=== TEST 7: Voice fingerprint ===");
    if (tweets.length >= 3) {
      const fp = analyzeVoice(tweets.map((t) => t.content));
      console.log("✅ Fingerprint:");
      console.log(`  Tone: ${fp.toneDescriptor}`);
      console.log(`  Avg length: ${fp.avgTweetLength} chars`);
      console.log(`  Patterns: ${fp.sentencePatterns.join(", ")}`);
      console.log(`  Top vocab: ${fp.vocabulary.slice(0, 10).join(", ")}`);
      console.log(`  Emojis: ${fp.emojiStyle.join(" ") || "(none)"}`);
    }

    console.log("\n=== ALL TESTS PASSED ===\n");
  } catch (err) {
    console.error("\n❌ ERROR:", err);
  } finally {
    await chrome.close();
  }
}

main();
