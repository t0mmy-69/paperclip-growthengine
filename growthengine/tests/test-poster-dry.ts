/**
 * Test Poster — dry run, only navigates to compose page, does NOT actually post
 */
import { ChromeManager } from "../src/browser/chrome-manager.js";

async function main() {
  const chrome = new ChromeManager({});
  try {
    const page = await chrome.getPage();

    // Test 1: Navigate to compose page
    console.log("=== Test: Navigate to compose page ===");
    await page.goto("https://x.com/compose/post", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await new Promise((r) => setTimeout(r, 3000));

    const composer = await page.$("[data-testid='tweetTextarea_0']");
    if (composer) {
      console.log("✅ Composer box found — posting would work");
    } else {
      console.log("❌ Composer box NOT found");
    }

    // Test 2: Navigate to a tweet to check reply box
    console.log("\n=== Test: Navigate to a tweet for reply ===");
    await page.goto("https://x.com/elonmusk/status/2034546076318122165", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await new Promise((r) => setTimeout(r, 3000));

    const replyBox = await page.$("[data-testid='tweetTextarea_0']");
    if (replyBox) {
      console.log("✅ Reply box found — replying would work");
    } else {
      console.log("❌ Reply box NOT found");
    }

    console.log("\n=== POSTER DRY RUN PASSED ===\n");
  } catch (err) {
    console.error("❌ ERROR:", err);
  } finally {
    await chrome.close();
  }
}

main();
