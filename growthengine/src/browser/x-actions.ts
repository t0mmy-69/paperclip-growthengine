import type { Page } from "puppeteer-core";
import { actionDelay, scrollDelay } from "./human-delay.js";

export function buildTweetUrl(handle: string, tweetId: string): string {
  return `https://x.com/${handle.replace("@", "")}/status/${tweetId}`;
}

export function buildProfileUrl(handle: string): string {
  return `https://x.com/${handle.replace("@", "")}`;
}

export interface TweetData {
  tweetId: string;
  authorHandle: string;
  content: string;
}

export class XActions {
  constructor(private page: Page) {}

  async getRecentTweets(handle: string, count = 10): Promise<TweetData[]> {
    await this.page.goto(buildProfileUrl(handle), {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await this.page.waitForSelector("article[data-testid='tweet']", { timeout: 15000 }).catch(() => {});
    await actionDelay();

    // Scroll until we have enough tweets or no more new ones
    let lastCount = 0;
    let staleRounds = 0;
    const maxScrolls = count * 2;
    for (let i = 0; i < maxScrolls; i++) {
      await this.page.mouse.wheel({ deltaY: 600 });
      await new Promise((r) => setTimeout(r, 3000 + Math.random() * 2000));
      const currentCount = await this.page.$$eval(
        "article[data-testid='tweet']",
        (els) => els.length,
      );
      if (currentCount >= count) break;
      if (currentCount === lastCount) {
        staleRounds++;
        if (staleRounds >= 8) break;
      } else {
        staleRounds = 0;
      }
      lastCount = currentCount;
    }

    return this.extractTweets(count);
  }

  async postTweet(content: string): Promise<boolean> {
    await this.page.goto("https://x.com/compose/post", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await this.page.waitForSelector("[data-testid='tweetTextarea_0']", { timeout: 10000 });
    await actionDelay();

    const box = await this.page.$("[data-testid='tweetTextarea_0']");
    if (!box) throw new Error("Tweet composer not found");
    await box.click();
    await actionDelay();
    await this.typeHumanLike(content);
    await actionDelay();

    // Try tweetButton first (compose page), fallback to tweetButtonInline
    let postBtn = await this.page.$("[data-testid='tweetButton']:not([disabled])");
    if (!postBtn) postBtn = await this.page.$("[data-testid='tweetButtonInline']:not([disabled])");
    if (!postBtn) throw new Error("Post button not found or disabled");
    await postBtn.click();
    await actionDelay();
    return true;
  }

  async replyToTweet(tweetUrl: string, reply: string): Promise<boolean> {
    await this.page.goto(tweetUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await this.page.waitForSelector("[data-testid='tweetTextarea_0']", { timeout: 10000 });
    await actionDelay();

    const box = await this.page.$("[data-testid='tweetTextarea_0']");
    if (!box) throw new Error("Reply box not found");
    await box.click();
    await actionDelay();
    await this.typeHumanLike(reply);
    await actionDelay();

    let replyBtn = await this.page.$("[data-testid='tweetButton']:not([disabled])");
    if (!replyBtn) replyBtn = await this.page.$("[data-testid='tweetButtonInline']:not([disabled])");
    if (!replyBtn) throw new Error("Reply button not found or disabled");
    await replyBtn.click();
    await actionDelay();
    return true;
  }

  async scrollNewsfeed(scrollCount = 5): Promise<TweetData[]> {
    await this.page.goto("https://x.com/home", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await this.page.waitForSelector("article[data-testid='tweet']", { timeout: 15000 }).catch(() => {});
    await actionDelay();

    for (let i = 0; i < scrollCount; i++) {
      await this.page.mouse.wheel({ deltaY: 800 });
      await scrollDelay();
    }

    return this.extractTweets(50);
  }

  async searchTweets(query: string, count = 10): Promise<TweetData[]> {
    await this.page.goto(
      `https://x.com/search?q=${encodeURIComponent(query)}&f=live`,
      { waitUntil: "domcontentloaded", timeout: 30000 },
    );
    await this.page.waitForSelector("article[data-testid='tweet']", { timeout: 15000 }).catch(() => {});
    await actionDelay();

    for (let i = 0; i < Math.ceil(count / 3); i++) {
      await this.page.mouse.wheel({ deltaY: 600 });
      await scrollDelay();
    }

    return this.extractTweets(count);
  }

  private async extractTweets(maxCount: number): Promise<TweetData[]> {
    return this.page.evaluate((max) => {
      const articles = document.querySelectorAll("article[data-testid='tweet']");
      const tweets: { tweetId: string; authorHandle: string; content: string }[] = [];

      for (const el of Array.from(articles).slice(0, max)) {
        try {
          const textEl = el.querySelector("[data-testid='tweetText']");
          const content = textEl?.textContent || "";

          const link = el.querySelector("a[href*='/status/']");
          const href = link?.getAttribute("href") || "";
          const tweetId = href.split("/status/")[1]?.split("?")[0] || "";

          const authorLink = el.querySelector("a[role='link'][href^='/']");
          const authorHref = authorLink?.getAttribute("href") || "";
          const authorHandle = authorHref.replace("/", "");

          if (content) {
            tweets.push({ tweetId, authorHandle, content });
          }
        } catch {
          continue;
        }
      }
      return tweets;
    }, maxCount);
  }

  private async typeHumanLike(text: string): Promise<void> {
    for (const char of text) {
      await this.page.keyboard.type(char, { delay: 30 + Math.random() * 90 });
    }
  }
}
