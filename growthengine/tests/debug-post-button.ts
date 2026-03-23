/**
 * Debug: find the correct Post button selector
 */
import { ChromeManager } from "../src/browser/chrome-manager.js";

async function main() {
  const chrome = new ChromeManager({});
  try {
    const page = await chrome.getPage();

    await page.goto("https://x.com/compose/post", { waitUntil: "domcontentloaded", timeout: 30000 });
    await new Promise((r) => setTimeout(r, 5000));

    // Type something
    const box = await page.$("[data-testid='tweetTextarea_0']");
    if (box) {
      await box.click();
      await page.keyboard.type("test", { delay: 50 });
      await new Promise((r) => setTimeout(r, 2000));
    }

    // Find all buttons and their testids
    const buttons = await page.evaluate(() => {
      const btns = document.querySelectorAll("button");
      return Array.from(btns).map((b) => ({
        testid: b.getAttribute("data-testid"),
        text: b.textContent?.trim().slice(0, 50),
        disabled: b.disabled,
        ariaLabel: b.getAttribute("aria-label"),
      })).filter(b => b.testid || b.text?.toLowerCase().includes("post"));
    });

    console.log("=== Buttons found ===");
    for (const b of buttons) {
      console.log(`  testid: ${b.testid || "none"} | text: "${b.text}" | disabled: ${b.disabled} | aria: ${b.ariaLabel}`);
    }

    // Screenshot
    await page.screenshot({ path: "/Users/cuongvu69/Lab3/Company/growthengine/tests/debug-post.png" });
    console.log("\nScreenshot saved: tests/debug-post.png");

  } catch (err) {
    console.error("ERROR:", err);
  } finally {
    await chrome.close();
  }
}

main();
