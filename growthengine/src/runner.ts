/**
 * GrowthEngine Runner — spawned by Paperclip adapter
 *
 * Roles:
 *   voice_analyst  — crawl tweets from account → generate voice fingerprint
 *   market_scout   — check target accounts + scroll newsfeed + search niche
 *   poster         — post tweet or reply (after human approval)
 *
 * Reads config from env vars:
 *   PAPERCLIP_COMPANY_ID, PAPERCLIP_AGENT_ID, PAPERCLIP_RUN_ID
 *   PAPERCLIP_WAKE_REASON, PAPERCLIP_ISSUE_ID
 *   GE_X_HANDLE        — X account handle
 *   GE_TARGET_ACCOUNTS  — JSON array of target handles
 *   GE_SEEN_TWEET_IDS   — JSON array of already-seen tweet IDs
 *   GE_NICHE_KEYWORDS   — comma-separated niche keywords
 *   GE_POST_CONTENT     — tweet content to post (poster role)
 *   GE_REPLY_CONTENT    — reply content (poster role)
 *   GE_REPLY_TWEET_URL  — tweet URL to reply to (poster role)
 */
import { parseArgs } from "util";
import { ChromeManager } from "./browser/chrome-manager.js";
import { XActions } from "./browser/x-actions.js";
import { analyzeVoice } from "./services/voice-fingerprint.js";
import { filterNewTweets, filterByNiche } from "./services/tweet-filter.js";

const { values } = parseArgs({
  options: {
    role: { type: "string" },
  },
});

const role = values.role;
if (!role) {
  console.error(JSON.stringify({ type: "error", message: "Missing --role flag" }));
  process.exit(1);
}

function output(type: string, data: object) {
  console.log(JSON.stringify({ type, ...data }));
}

function env(key: string, fallback = ""): string {
  return process.env[key] || fallback;
}

function envJson<T>(key: string, fallback: T): T {
  const raw = process.env[key];
  if (!raw) return fallback;
  try { return JSON.parse(raw); }
  catch { return fallback; }
}

async function main() {
  const chrome = new ChromeManager({});

  try {
    const page = await chrome.getPage();
    const x = new XActions(page);

    switch (role) {
      // ==========================================
      // VOICE ANALYST — crawl tweets → fingerprint
      // ==========================================
      case "voice_analyst": {
        const handle = env("GE_X_HANDLE");
        if (!handle) {
          output("error", { message: "GE_X_HANDLE not set" });
          break;
        }

        output("status", { message: `Crawling tweets from @${handle}...` });

        // Navigate to profile and scroll to collect tweets
        await page.goto(`https://x.com/${handle.replace("@", "")}`, {
          waitUntil: "domcontentloaded",
          timeout: 30000,
        });
        await page.waitForSelector("article[data-testid='tweet']", { timeout: 15000 }).catch(() => { });
        await new Promise((r) => setTimeout(r, 3000));

        const allTweets = new Map<string, string>();
        let stale = 0;

        for (let i = 0; i < 60; i++) {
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

          const before = allTweets.size;
          for (const t of tweetsOnPage) allTweets.set(t.id, t.text);

          if (allTweets.size === before) {
            stale++;
            if (stale >= 5) break;
          } else {
            stale = 0;
          }
          if (allTweets.size >= 30) break;

          await page.mouse.wheel({ deltaY: 800 });
          await new Promise((r) => setTimeout(r, 2500 + Math.random() * 1500));
        }

        const tweets = [...allTweets.values()];
        output("status", { message: `Collected ${tweets.length} tweets` });

        if (tweets.length >= 3) {
          const fingerprint = analyzeVoice(tweets);
          output("voice_fingerprint", { fingerprint, tweetCount: tweets.length });
        } else {
          output("error", { message: `Only ${tweets.length} tweets found, need at least 3` });
        }
        break;
      }

      // ==========================================
      // MARKET SCOUT — monitor targets + crawl niche
      // ==========================================
      case "market_scout": {
        const targetAccounts = envJson<string[]>("GE_TARGET_ACCOUNTS", []);
        const seenIds = new Set<string>(envJson<string[]>("GE_SEEN_TWEET_IDS", []));
        const nicheKeywords = env("GE_NICHE_KEYWORDS", "").split(",").filter(Boolean);

        // Flow 2: Check target accounts for new tweets
        if (targetAccounts.length > 0) {
          output("status", { message: `Checking ${targetAccounts.length} target accounts...` });

          for (const account of targetAccounts) {
            const tweets = await x.getRecentTweets(account, 10);
            const newTweets = filterNewTweets(tweets, seenIds);
            if (newTweets.length > 0) {
              output("new_tweets_from_target", {
                account,
                tweets: newTweets,
                count: newTweets.length,
              });
              // Mark as seen for rest of this run
              for (const t of newTweets) seenIds.add(t.tweetId);
            }
          }
        }

        // Flow 3: Scroll newsfeed + search niche
        if (nicheKeywords.length > 0) {
          output("status", { message: `Crawling niche: ${nicheKeywords.join(", ")}` });

          // Newsfeed
          const feedTweets = await x.scrollNewsfeed(5);
          const nicheFeed = filterByNiche(feedTweets, nicheKeywords);
          const newNicheFeed = filterNewTweets(nicheFeed, seenIds);
          if (newNicheFeed.length > 0) {
            output("niche_newsfeed", { tweets: newNicheFeed, count: newNicheFeed.length });
            for (const t of newNicheFeed) seenIds.add(t.tweetId);
          }

          // Search each keyword
          for (const kw of nicheKeywords) {
            const results = await x.searchTweets(kw, 10);
            const newResults = filterNewTweets(results, seenIds);
            if (newResults.length > 0) {
              output("niche_search", { keyword: kw, tweets: newResults, count: newResults.length });
              for (const t of newResults) seenIds.add(t.tweetId);
            }
          }
        }

        output("done", { message: "Market scout cycle complete" });
        break;
      }

      // ==========================================
      // POSTER — post tweet or reply after approval
      // ==========================================
      case "poster": {
        const postContent = env("GE_POST_CONTENT");
        const replyContent = env("GE_REPLY_CONTENT");
        const replyUrl = env("GE_REPLY_TWEET_URL");

        if (postContent) {
          output("status", { message: "Posting tweet..." });
          await x.postTweet(postContent);
          output("posted", { type: "tweet", content: postContent });
        } else if (replyContent && replyUrl) {
          output("status", { message: `Replying to ${replyUrl}...` });
          await x.replyToTweet(replyUrl, replyContent);
          output("posted", { type: "reply", content: replyContent, tweetUrl: replyUrl });
        } else {
          output("error", { message: "No GE_POST_CONTENT or GE_REPLY_CONTENT+GE_REPLY_TWEET_URL set" });
        }
        break;
      }

      default:
        output("error", { message: `Unknown role: ${role}` });
        process.exit(1);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    output("fatal_error", { message });
    process.exit(1);
  } finally {
    await chrome.close();
  }
}

main();
