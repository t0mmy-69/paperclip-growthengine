/**
 * Test Voice Analyst — crawl multiple tweets from @iam_t0mmy
 * Scroll multiple rounds, dedupe, analyze voice
 */
import { ChromeManager } from "../src/browser/chrome-manager.js";
import { XActions } from "../src/browser/x-actions.js";
import { analyzeVoice } from "../src/services/voice-fingerprint.js";

async function main() {
  const chrome = new ChromeManager({});

  try {
    const page = await chrome.getPage();
    const x = new XActions(page);

    console.log("\n=== Crawl tweets from @iam_t0mmy (multiple rounds) ===\n");

    // Go to profile
    await page.goto("https://x.com/iam_t0mmy", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.waitForSelector("article[data-testid='tweet']", { timeout: 15000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 3000));

    // Continuously scroll and collect tweets
    const allTweets = new Map<string, string>();
    let noNewCount = 0;

    for (let round = 0; round < 40; round++) {
      // Extract tweets currently on page
      const tweetsOnPage = await page.evaluate(() => {
        const articles = document.querySelectorAll("article[data-testid='tweet']");
        const results: { id: string; text: string }[] = [];
        for (const el of articles) {
          const textEl = el.querySelector("[data-testid='tweetText']");
          const text = textEl?.textContent || "";
          const link = el.querySelector("a[href*='/status/']");
          const href = link?.getAttribute("href") || "";
          const id = href.split("/status/")[1]?.split("?")[0] || "";
          if (text && id) results.push({ id, text });
        }
        return results;
      });

      const beforeSize = allTweets.size;
      for (const t of tweetsOnPage) {
        if (!allTweets.has(t.id)) {
          allTweets.set(t.id, t.text);
        }
      }

      if (allTweets.size === beforeSize) {
        noNewCount++;
        if (noNewCount >= 5) break;
      } else {
        noNewCount = 0;
        console.log(`  Round ${round + 1}: ${allTweets.size} tweets total`);
      }

      if (allTweets.size >= 30) break;

      // Scroll
      await page.mouse.wheel({ deltaY: 800 });
      await new Promise((r) => setTimeout(r, 2500 + Math.random() * 1500));
    }

    const tweets = [...allTweets.values()];
    console.log(`\n=== Total: ${tweets.length} unique tweets ===\n`);

    // Display tweets
    for (let i = 0; i < tweets.length; i++) {
      console.log(`  ${i + 1}. "${tweets[i].slice(0, 100)}${tweets[i].length > 100 ? "..." : ""}"`);
    }

    // Analyze voice
    if (tweets.length >= 3) {
      console.log("\n=== Voice Fingerprint @iam_t0mmy ===");
      const fp = analyzeVoice(tweets);
      console.log(`  Tone:        ${fp.toneDescriptor}`);
      console.log(`  Avg length:  ${fp.avgTweetLength} chars`);
      console.log(`  Patterns:    ${fp.sentencePatterns.join(", ")}`);
      console.log(`  Top vocab:   ${fp.vocabulary.slice(0, 20).join(", ")}`);
      console.log(`  Emojis:      ${fp.emojiStyle.join(" ") || "(none)"}`);
      console.log(`  Samples:     ${fp.sampleTweets.length}`);
    }

    console.log("\n=== DONE ===\n");
  } catch (err) {
    console.error("\n❌ ERROR:", err);
  } finally {
    await chrome.close();
  }
}

main();
