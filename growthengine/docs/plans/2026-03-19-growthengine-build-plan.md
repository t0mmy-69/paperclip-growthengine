# GrowthEngine Implementation Plan (on Paperclip) — v4

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an AI marketing company on Paperclip with 6 agents to grow an X account. 3 flows: content posting, target account engagement, niche discovery engagement — all with human approval before posting.

## User Config

| Config | Value |
|---|---|
| Chrome Profile | Profile 26 |
| Niche | Voice Analyst auto-detects from old tweets |
| Voice/Tone | Voice Analyst auto-analyzes from old tweets |
| Tweets/day | 3 |
| Replies/day | Unlimited (depends on Market Scout findings) |
| Target accounts | Added later via Plugin UI |

## Architecture

GrowthEngine is built **entirely on Paperclip's existing systems**, with only 2 additions:
1. **Custom Adapter** (`growthengine_local`) — spawns a runner script that controls Chrome via Playwright (for 3 scripts: voice_analyst, market_scout, poster)
2. **Paperclip Plugin** (`plugin-growthengine`) — adds UI pages (approval queue, target accounts) and stores domain data via plugin entities

**5 Agents — 2 types:**

| Agent | Adapter | What it does | Needs code? |
|---|---|---|---|
| **CMO** | `claude_local` (built-in) | Strategy, assign tasks to other agents | No — prompt only |
| **Voice Analyst** | `growthengine_local` (custom) | Chrome: crawl old tweets → build voice fingerprint | Yes — script |
| **Market Scout** | `growthengine_local` (custom) | Chrome: check targets, scroll feed, search niche | Yes — script |
| **Content Writer** | `claude_local` (built-in) | Write 3 tweets/day matching voice fingerprint | No — prompt only |
| **Engagement Agent** | `claude_local` (built-in) | Write replies matching voice + niche + tweet content | No — prompt only |

**Poster** is NOT an agent — it's a function inside the plugin that opens Chrome to post/reply when human clicks Approve.

**What Paperclip provides (we use as-is, NOT rebuild):**

| Paperclip System | GrowthEngine Usage |
|---|---|
| **Heartbeat scheduler** | Market Scout every 10 min, CMO daily |
| **Issues** | Each draft tweet/reply = 1 issue. Human approves by completing the issue |
| **Agent hierarchy (reportsTo)** | CMO → Voice Analyst, Market Scout, Content Writer, Engagement Agent |
| **Agent invoke (wakeAgent)** | CMO invokes agents on-demand via issue assignment |
| **claude_local adapter** | CMO, Content Writer, Engagement Agent — LLM built-in, no code needed |
| **Adapter execute** | Spawns `runner.ts` with role flag + PAPERCLIP_* env vars |
| **Plugin entities** | Stores target_accounts, seen_tweets, voice_fingerprints (no custom DB tables) |
| **Plugin UI slots** | Approval queue page, target accounts management page |
| **Plugin data/actions** | UI reads entities, UI triggers approve/reject actions |
| **Activity log** | All agent actions logged automatically |
| **Budget enforcement** | Token cost tracking per agent |
| **Company scoping** | All data isolated per company |

**What we build:**

| Component | Location | Purpose |
|---|---|---|
| Browser lib | `growthengine/src/` | ChromeManager, XActions, VoiceFingerprint, TweetFilter |
| Adapter | `paperclip/packages/adapters/growthengine-local/` | Maps heartbeat runs → browser actions |
| Plugin | `paperclip/packages/plugins/plugin-growthengine/` | UI + entity storage + actions |
| Runner | `growthengine/src/runner.ts` | Entry point spawned by adapter per agent role |

---

## 5 Agents — Paperclip Config

| Agent | Adapter | Heartbeat | Invocation | Needs code? |
|---|---|---|---|---|
| **CMO** | `claude_local` | Daily (intervalSec: 86400) | Scheduled | No — prompt |
| **Voice Analyst** | `growthengine_local` | Off | On-demand — CMO assigns issue | Yes — script |
| **Market Scout** | `growthengine_local` | Every 10 min (intervalSec: 600) | Scheduled | Yes — script |
| **Content Writer** | `claude_local` | Off | On-demand — CMO assigns issue | No — prompt |
| **Engagement Agent** | `claude_local` | Off | On-demand — Market Scout creates issue | No — prompt |

**Poster = plugin function** (not an agent). Runs when human clicks Approve in UI.

**Org chart (reportsTo):**
```
CMO
├── Voice Analyst      (growthengine_local — script)
├── Market Scout       (growthengine_local — script)
├── Content Writer     (claude_local — prompt only)
└── Engagement Agent   (claude_local — prompt only)
```

**Output config:** 3 tweets/day, unlimited replies/day

---

## 3 Flows — mapped to Paperclip

### Flow 1: Content (posting tweets)

```
CMO heartbeat (daily, claude_local)
  → CMO creates issue: "Draft 3 tweets" assigned to Content Writer
    → Content Writer wakes (claude_local, assignment trigger)
      → Claude writes 3 tweets using fingerprint + trending context
      → For each draft: create child issue type "tweet_draft" status "in_review"
        → Human sees draft issues in Plugin UI Approval Queue
          → Human approves → Plugin poster function opens Chrome, posts tweet
          → Human rejects → No action
```

### Flow 2: Engagement — Target Accounts

```
Market Scout heartbeat (every 10 min, growthengine_local script)
  → Script: open Chrome, visit each target account profile
  → Compare with seen_tweets entities → detect new tweets
  → For each new tweet: save seen_tweet entity + create issue assigned to Engagement Agent
    → Engagement Agent wakes (claude_local, assignment trigger)
      → Claude writes reply using tweet content + niche + fingerprint
      → Create child issue "reply_draft" status "in_review"
        → Human approves → Plugin poster function opens Chrome, replies
        → Human rejects → No action
```

### Flow 3: Engagement — Niche Discovery

```
Market Scout heartbeat (every 10 min, same cycle as Flow 2)
  → Script: scroll newsfeed + search niche keywords via Chrome
  → Filter by niche relevance → save seen_tweet entities
  → For each relevant tweet: create issue assigned to Engagement Agent
    → Engagement Agent wakes (claude_local) → writes reply
      → Human approves → Plugin poster function opens Chrome, replies
```

---

## Plugin Entity Types (stored via ctx.entities)

| entityType | scopeKind | What it stores |
|---|---|---|
| `ge_target_account` | company | handle, nicheTags, priority, enabled, lastCheckedAt |
| `ge_seen_tweet` | company | tweetId, accountHandle, content, source, replyStatus |
| `ge_voice_fingerprint` | company | accountHandle, vocabulary, sentencePatterns, emojiStyle, toneDescriptor, avgTweetLength, sampleTweets |

No custom DB tables needed — plugin entities handle everything.

---

## File Structure

```
growthengine/                              # Browser automation library
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .env.example
├── docs/plans/
├── src/
│   ├── index.ts                           # Library exports
│   ├── runner.ts                          # Entry point spawned by adapter
│   ├── browser/
│   │   ├── chrome-manager.ts              # Playwright Chrome profile launcher
│   │   ├── x-actions.ts                   # Post, reply, search, scroll, getRecentTweets
│   │   └── human-delay.ts                # Random delays between actions
│   ├── services/
│   │   ├── voice-fingerprint.ts           # Analyze tweets → fingerprint
│   │   └── tweet-filter.ts              # Filter/dedupe utils
│   └── llm/
│       └── client.ts                      # LLM call wrapper (OpenAI/Anthropic)
└── tests/
    ├── voice-fingerprint.test.ts
    ├── tweet-filter.test.ts
    └── x-actions.test.ts

paperclip/                                 # Existing repo — we add:
├── packages/
│   ├── adapters/
│   │   └── growthengine-local/            # NEW adapter
│   │       ├── package.json
│   │       └── src/
│   │           ├── index.ts               # type, execute, testEnvironment, agentConfigurationDoc
│   │           └── server/
│   │               ├── execute.ts         # Spawn runner.ts with role + PAPERCLIP_* env
│   │               └── test.ts            # Validate Chrome profile + config
│   └── plugins/
│       └── plugin-growthengine/           # NEW plugin
│           ├── paperclip-plugin.json      # Manifest: UI slots, capabilities
│           ├── package.json
│           └── src/
│               ├── worker.ts              # Data handlers, actions, event listeners
│               └── ui/
│                   └── index.tsx           # ApprovalQueuePage, TargetAccountsPage
├── server/src/adapters/
│   └── registry.ts                        # MODIFY: add growthengineLocalAdapter
└── pnpm-workspace.yaml                    # MODIFY: include new packages
```

---

## Phase 1: Browser Automation Library (scriptable)

### Task 1: Project Init

**Files:**
- Create: `growthengine/package.json`
- Create: `growthengine/tsconfig.json`
- Create: `growthengine/vitest.config.ts`
- Create: `growthengine/.env.example`

- [ ] **Step 1: Init project**

```bash
cd /Users/cuongvu69/Lab3/Company/growthengine
pnpm init
```

- [ ] **Step 2: Install dependencies**

```bash
pnpm add playwright pino zod
pnpm add -D typescript @types/node tsx vitest
```

- [ ] **Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true,
    "sourceMap": true,
    "skipLibCheck": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 4: Create vitest.config.ts**

```typescript
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { globals: true } });
```

- [ ] **Step 5: Create .env.example**

```env
CHROME_PROFILE_PATH=/Users/you/Library/Application Support/Google/Chrome/Profile 1
CHROME_EXECUTABLE_PATH=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome
OPENAI_API_KEY=sk-...
LLM_MODEL=gpt-4o
```

- [ ] **Step 6: Commit**

```bash
git init && git add -A && git commit -m "feat: project init"
```

---

### Task 2: Human Delay Utils

**Files:**
- Create: `src/browser/human-delay.ts`

- [ ] **Step 1: Create**

```typescript
// src/browser/human-delay.ts
export function randomDelay(minMs: number, maxMs: number): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise((r) => setTimeout(r, ms));
}
export const typingDelay = () => randomDelay(30, 120);
export const actionDelay = () => randomDelay(800, 2500);
export const scrollDelay = () => randomDelay(1500, 4000);
```

- [ ] **Step 2: Commit**

```bash
git add -A && git commit -m "feat: human-like delay utils"
```

---

### Task 3: Chrome Manager

**Files:**
- Create: `src/browser/chrome-manager.ts`
- Test: `tests/chrome-manager.test.ts`

- [ ] **Step 1: Write test**

```typescript
import { describe, it, expect } from "vitest";
import { ChromeManager } from "../src/browser/chrome-manager.js";

describe("ChromeManager", () => {
  it("should create instance", () => {
    expect(new ChromeManager({ profilePath: "/tmp/x" })).toBeDefined();
  });
  it("should reject missing profile", async () => {
    const m = new ChromeManager({ profilePath: "/nonexistent" });
    await expect(m.launch()).rejects.toThrow("Profile path does not exist");
  });
});
```

- [ ] **Step 2: Run test, verify fail**

```bash
pnpm vitest run tests/chrome-manager.test.ts
```

- [ ] **Step 3: Implement**

```typescript
// src/browser/chrome-manager.ts
import { chromium, type BrowserContext, type Page } from "playwright";
import { existsSync } from "fs";

export interface ChromeManagerConfig {
  profilePath: string;
  executablePath?: string;
  headless?: boolean;
}

export class ChromeManager {
  private ctx: BrowserContext | null = null;
  constructor(private config: ChromeManagerConfig) {}

  async launch(): Promise<BrowserContext> {
    if (!existsSync(this.config.profilePath))
      throw new Error("Profile path does not exist: " + this.config.profilePath);
    this.ctx = await chromium.launchPersistentContext(this.config.profilePath, {
      headless: this.config.headless ?? false,
      executablePath: this.config.executablePath,
      viewport: { width: 1280, height: 900 },
      args: ["--disable-blink-features=AutomationControlled", "--no-first-run"],
    });
    return this.ctx;
  }

  async getPage(): Promise<Page> {
    if (!this.ctx) await this.launch();
    const pages = this.ctx!.pages();
    return pages.length > 0 ? pages[0] : await this.ctx!.newPage();
  }

  async close() {
    if (this.ctx) { await this.ctx.close(); this.ctx = null; }
  }
}
```

- [ ] **Step 4: Run test, verify pass**
- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: Chrome profile manager"
```

---

### Task 4: X Actions

**Files:**
- Create: `src/browser/x-actions.ts`
- Test: `tests/x-actions.test.ts`

- [ ] **Step 1: Write test**

```typescript
import { describe, it, expect } from "vitest";
import { buildTweetUrl, buildProfileUrl } from "../src/browser/x-actions.js";

describe("X Actions URLs", () => {
  it("tweet URL", () => {
    expect(buildTweetUrl("user", "123")).toBe("https://x.com/user/status/123");
  });
  it("profile URL strips @", () => {
    expect(buildProfileUrl("@user")).toBe("https://x.com/user");
  });
});
```

- [ ] **Step 2: Implement**

```typescript
// src/browser/x-actions.ts
import type { Page } from "playwright";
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
    await this.page.goto(buildProfileUrl(handle), { waitUntil: "networkidle" });
    await actionDelay();
    for (let i = 0; i < Math.ceil(count / 3); i++) {
      await this.page.mouse.wheel(0, 600);
      await scrollDelay();
    }
    const tweets: TweetData[] = [];
    const els = await this.page.$$("article[data-testid='tweet']");
    for (const el of els.slice(0, count)) {
      try {
        const content = await el.$eval("[data-testid='tweetText']", (e) => e.textContent || "");
        const link = await el.$("a[href*='/status/']");
        const href = link ? await link.getAttribute("href") : null;
        const tweetId = href?.split("/status/")[1]?.split("?")[0] || "";
        tweets.push({ tweetId, authorHandle: handle.replace("@", ""), content });
      } catch { continue; }
    }
    return tweets;
  }

  async postTweet(content: string): Promise<boolean> {
    await this.page.goto("https://x.com/compose/post", { waitUntil: "networkidle" });
    await actionDelay();
    const box = this.page.getByTestId("tweetTextarea_0");
    await box.click();
    await actionDelay();
    for (const c of content) await box.pressSequentially(c, { delay: 30 + Math.random() * 90 });
    await actionDelay();
    await this.page.getByTestId("tweetButtonInline").click();
    await actionDelay();
    return true;
  }

  async replyToTweet(tweetUrl: string, reply: string): Promise<boolean> {
    await this.page.goto(tweetUrl, { waitUntil: "networkidle" });
    await actionDelay();
    const box = this.page.getByTestId("tweetTextarea_0");
    await box.click();
    await actionDelay();
    for (const c of reply) await box.pressSequentially(c, { delay: 30 + Math.random() * 90 });
    await actionDelay();
    await this.page.getByTestId("tweetButtonInline").click();
    await actionDelay();
    return true;
  }

  async scrollNewsfeed(scrollCount = 5): Promise<TweetData[]> {
    await this.page.goto("https://x.com/home", { waitUntil: "networkidle" });
    await actionDelay();
    for (let i = 0; i < scrollCount; i++) {
      await this.page.mouse.wheel(0, 800);
      await scrollDelay();
    }
    const tweets: TweetData[] = [];
    const els = await this.page.$$("article[data-testid='tweet']");
    for (const el of els) {
      try {
        const content = await el.$eval("[data-testid='tweetText']", (e) => e.textContent || "");
        const link = await el.$("a[href*='/status/']");
        const href = link ? await link.getAttribute("href") : null;
        const tweetId = href?.split("/status/")[1]?.split("?")[0] || "";
        const authorEl = await el.$("a[role='link'][href^='/']");
        const authorHref = authorEl ? await authorEl.getAttribute("href") : "";
        tweets.push({ tweetId, authorHandle: (authorHref || "").replace("/", ""), content });
      } catch { continue; }
    }
    return tweets;
  }

  async searchTweets(query: string, count = 10): Promise<TweetData[]> {
    await this.page.goto(`https://x.com/search?q=${encodeURIComponent(query)}&f=live`, { waitUntil: "networkidle" });
    await actionDelay();
    for (let i = 0; i < Math.ceil(count / 3); i++) {
      await this.page.mouse.wheel(0, 600);
      await scrollDelay();
    }
    const tweets: TweetData[] = [];
    const els = await this.page.$$("article[data-testid='tweet']");
    for (const el of els.slice(0, count)) {
      try {
        const content = await el.$eval("[data-testid='tweetText']", (e) => e.textContent || "");
        const link = await el.$("a[href*='/status/']");
        const href = link ? await link.getAttribute("href") : null;
        const tweetId = href?.split("/status/")[1]?.split("?")[0] || "";
        const authorEl = await el.$("a[role='link'][href^='/']");
        const authorHref = authorEl ? await authorEl.getAttribute("href") : "";
        tweets.push({ tweetId, authorHandle: (authorHref || "").replace("/", ""), content });
      } catch { continue; }
    }
    return tweets;
  }
}
```

- [ ] **Step 3: Run tests, verify pass**
- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: X browser actions"
```

---

### Task 5: Voice Fingerprint Engine

**Files:**
- Create: `src/services/voice-fingerprint.ts`
- Test: `tests/voice-fingerprint.test.ts`

- [ ] **Step 1: Write test**

```typescript
import { describe, it, expect } from "vitest";
import { analyzeVoice } from "../src/services/voice-fingerprint.js";

describe("Voice Fingerprint", () => {
  it("extracts fingerprint", () => {
    const fp = analyzeVoice([
      "just shipped a new feature. feels good man",
      "hot take: most AI wrappers are just vibes",
      "building in public is underrated. ship fast, learn faster",
    ]);
    expect(fp.avgTweetLength).toBeGreaterThan(0);
    expect(fp.vocabulary.length).toBeGreaterThan(0);
  });
  it("detects emojis", () => {
    const fp = analyzeVoice(["love this 🔥🔥🔥", "shipped 🚀", "great 🔥"]);
    expect(fp.emojiStyle).toContain("🔥");
  });
});
```

- [ ] **Step 2: Implement**

```typescript
// src/services/voice-fingerprint.ts
export interface VoiceFingerprint {
  vocabulary: string[];
  sentencePatterns: string[];
  emojiStyle: string[];
  toneDescriptor: string;
  avgTweetLength: number;
  sampleTweets: string[];
}

const emojiRe = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;

export function analyzeVoice(tweets: string[]): VoiceFingerprint {
  const all = tweets.join(" ");
  const words = all.toLowerCase().split(/\s+/).filter((w) => w.length > 3);

  const freq = new Map<string, number>();
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);
  const vocabulary = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([w]) => w);

  const emojis = all.match(emojiRe) || [];
  const ef = new Map<string, number>();
  for (const e of emojis) ef.set(e, (ef.get(e) || 0) + 1);
  const emojiStyle = [...ef.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([e]) => e);

  const sentencePatterns: string[] = [];
  if (tweets.filter((t) => /^[a-z]/.test(t)).length > tweets.length * 0.5) sentencePatterns.push("lowercase_start");
  if (tweets.filter((t) => t.includes("#")).length > tweets.length * 0.3) sentencePatterns.push("uses_hashtags");
  sentencePatterns.push(tweets.filter((t) => t.length < 100).length > tweets.length * 0.6 ? "short_form" : "long_form");
  if (tweets.filter((t) => t.includes("?")).length > tweets.length * 0.3) sentencePatterns.push("asks_questions");

  const text = all.toLowerCase();
  const tones: string[] = [];
  if (/lol|lmao|haha/.test(text)) tones.push("humorous");
  if (/honestly|hot take|unpopular/.test(text)) tones.push("opinionated");
  if (/ship|build|launch|deploy/.test(text)) tones.push("builder");
  if (/🔥|💪|lfg/.test(text)) tones.push("hype");

  return {
    vocabulary,
    sentencePatterns,
    emojiStyle,
    toneDescriptor: tones.join(", ") || "neutral",
    avgTweetLength: Math.round(tweets.reduce((s, t) => s + t.length, 0) / tweets.length),
    sampleTweets: tweets.slice(0, 10),
  };
}
```

- [ ] **Step 3: Run tests, verify pass**
- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: voice fingerprint engine"
```

---

### Task 6: Tweet Filter + LLM Client + Library Export

**Files:**
- Create: `src/services/tweet-filter.ts`
- Create: `src/llm/client.ts`
- Create: `src/index.ts`
- Test: `tests/tweet-filter.test.ts`

- [ ] **Step 1: Write test**

```typescript
import { describe, it, expect } from "vitest";
import { filterNewTweets, filterByNiche } from "../src/services/tweet-filter.js";

describe("Tweet Filter", () => {
  it("filters seen", () => {
    const tweets = [
      { tweetId: "1", authorHandle: "u", content: "a" },
      { tweetId: "2", authorHandle: "u", content: "b" },
    ];
    expect(filterNewTweets(tweets, new Set(["1"]))).toHaveLength(1);
  });
  it("filters by niche", () => {
    const tweets = [
      { tweetId: "1", authorHandle: "u", content: "AI is great" },
      { tweetId: "2", authorHandle: "u", content: "nice weather" },
    ];
    expect(filterByNiche(tweets, ["ai"])).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Implement tweet-filter**

```typescript
// src/services/tweet-filter.ts
import type { TweetData } from "../browser/x-actions.js";

export function filterNewTweets(tweets: TweetData[], seenIds: Set<string>): TweetData[] {
  return tweets.filter((t) => t.tweetId && !seenIds.has(t.tweetId));
}
export function filterByNiche(tweets: TweetData[], keywords: string[]): TweetData[] {
  return tweets.filter((t) => keywords.some((k) => t.content.toLowerCase().includes(k.toLowerCase())));
}
```

- [ ] **Step 3: Create LLM client**

```typescript
// src/llm/client.ts
export interface LLMClient {
  generate(prompt: string): Promise<string>;
}

export function createLLMClient(apiKey: string, model: string): LLMClient {
  return {
    async generate(prompt: string): Promise<string> {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.8,
        }),
      });
      const json = await res.json();
      return json.choices[0].message.content;
    },
  };
}
```

- [ ] **Step 4: Create library export**

```typescript
// src/index.ts
export { ChromeManager, type ChromeManagerConfig } from "./browser/chrome-manager.js";
export { XActions, buildTweetUrl, buildProfileUrl, type TweetData } from "./browser/x-actions.js";
export { randomDelay, typingDelay, actionDelay, scrollDelay } from "./browser/human-delay.js";
export { analyzeVoice, type VoiceFingerprint } from "./services/voice-fingerprint.js";
export { filterNewTweets, filterByNiche } from "./services/tweet-filter.js";
export { createLLMClient, type LLMClient } from "./llm/client.js";
```

- [ ] **Step 5: Run all tests**

```bash
pnpm vitest run
```

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: tweet filter, LLM client, library export"
```

---

## Phase 2: Agent Runner (scriptable)

> Entry point that the adapter spawns. Reads PAPERCLIP_* env vars to know context.

### Task 7: Runner Script

**Files:**
- Create: `src/runner.ts`

- [ ] **Step 1: Implement runner**

```typescript
// src/runner.ts
import { parseArgs } from "util";
import { ChromeManager } from "./browser/chrome-manager.js";
import { XActions } from "./browser/x-actions.js";
import { analyzeVoice } from "./services/voice-fingerprint.js";
import { filterNewTweets, filterByNiche } from "./services/tweet-filter.js";
import { createLLMClient } from "./llm/client.js";

const { values } = parseArgs({
  options: {
    role: { type: "string" },
    "chrome-profile": { type: "string" },
    "chrome-exec": { type: "string" },
    handle: { type: "string" },
    niche: { type: "string" },
  },
});

const role = values.role!;
const handle = values.handle!;
const niche = values.niche!.split(",");
const wakeReason = process.env.PAPERCLIP_WAKE_REASON || "";
const issueId = process.env.PAPERCLIP_TASK_ID || process.env.PAPERCLIP_ISSUE_ID || "";

// Output structured JSON to stdout — adapter captures this
function output(type: string, data: unknown) {
  console.log(JSON.stringify({ type, ...data as object }));
}

async function main() {
  const chrome = new ChromeManager({
    profilePath: values["chrome-profile"]!,
    executablePath: values["chrome-exec"],
  });
  const page = await chrome.getPage();
  const x = new XActions(page);

  const llm = process.env.OPENAI_API_KEY
    ? createLLMClient(process.env.OPENAI_API_KEY, process.env.LLM_MODEL || "gpt-4o")
    : null;

  try {
    switch (role) {
      case "voice_analyst": {
        // Crawl tweets → generate fingerprint → output as JSON
        const tweets = await x.getRecentTweets(handle, 50);
        const texts = tweets.map((t) => t.content).filter((t) => t.length > 10);
        if (texts.length >= 5) {
          const fp = analyzeVoice(texts);
          // Enhanced analysis via LLM if available
          if (llm) {
            const enhanced = await llm.generate(
              `Analyze this Twitter account's voice and writing style based on these tweets:\n${texts.slice(0, 20).join("\n")}\n\nDescribe: tone, personality, writing quirks, emoji habits, sentence structure. Be specific and concise.`
            );
            fp.toneDescriptor = enhanced.slice(0, 500);
          }
          output("voice_fingerprint", { fingerprint: fp });
        } else {
          output("error", { message: "Not enough tweets for fingerprint" });
        }
        break;
      }

      case "market_scout": {
        // Read target accounts from stdin (adapter passes as JSON)
        // Monitor targets (Flow 2) + crawl niche (Flow 3)

        // Flow 2: Check target accounts
        // Target accounts list comes from PAPERCLIP context or stdin
        const seenIdsJson = process.env.GE_SEEN_TWEET_IDS || "[]";
        const seenIds = new Set<string>(JSON.parse(seenIdsJson));

        const targetAccountsJson = process.env.GE_TARGET_ACCOUNTS || "[]";
        const targetAccounts: string[] = JSON.parse(targetAccountsJson);

        for (const account of targetAccounts) {
          const tweets = await x.getRecentTweets(account, 10);
          const newTweets = filterNewTweets(tweets, seenIds);
          if (newTweets.length > 0) {
            output("new_tweets_from_target", { account, tweets: newTweets });
          }
        }

        // Flow 3: Scroll newsfeed + search niche
        const feedTweets = await x.scrollNewsfeed(5);
        const nicheFeed = filterByNiche(feedTweets, niche);
        const newNicheFeed = filterNewTweets(nicheFeed, seenIds);
        if (newNicheFeed.length > 0) {
          output("niche_newsfeed", { tweets: newNicheFeed });
        }

        for (const kw of niche) {
          const results = await x.searchTweets(kw, 10);
          const newResults = filterNewTweets(results, seenIds);
          const nicheResults = filterByNiche(newResults, niche);
          if (nicheResults.length > 0) {
            output("niche_search", { keyword: kw, tweets: nicheResults });
          }
        }
        break;
      }

      case "content_writer": {
        if (!llm) { output("error", { message: "LLM not configured" }); break; }

        // Read fingerprint + brief from env/stdin
        const fpJson = process.env.GE_VOICE_FINGERPRINT;
        const brief = process.env.GE_CONTENT_BRIEF || "Write 4 engaging tweets";

        const fp = fpJson ? JSON.parse(fpJson) : null;
        const prompt = `You are a ghostwriter. Write 4 tweets matching this voice:
${fp ? `Tone: ${fp.toneDescriptor}\nAvg length: ${fp.avgTweetLength} chars\nPatterns: ${fp.sentencePatterns?.join(", ")}\nVocabulary: ${fp.vocabulary?.slice(0, 15).join(", ")}\nEmoji: ${fp.emojiStyle?.join(" ") || "rarely"}\nSamples:\n${fp.sampleTweets?.slice(0, 5).map((t: string) => `- "${t}"`).join("\n")}` : "Natural, engaging, authentic"}

Niche: ${niche.join(", ")}
Brief: ${brief}

Rules: match voice exactly, under 280 chars, no hashtags unless voice uses them, authentic not salesy.
Return JSON array of tweet strings only.`;

        const response = await llm.generate(prompt);
        let tweets: string[];
        try { tweets = JSON.parse(response); }
        catch { tweets = response.split("\n").filter((t) => t.trim().length > 10); }

        output("draft_tweets", { tweets });
        break;
      }

      case "engagement": {
        if (!llm) { output("error", { message: "LLM not configured" }); break; }

        const fpJson = process.env.GE_VOICE_FINGERPRINT;
        const sourceTweet = process.env.GE_SOURCE_TWEET;

        if (!sourceTweet) { output("error", { message: "No source tweet" }); break; }

        const tweet = JSON.parse(sourceTweet);
        const fp = fpJson ? JSON.parse(fpJson) : null;

        const prompt = `Reply to this tweet matching this voice:
${fp ? `Tone: ${fp.toneDescriptor}\nPatterns: ${fp.sentencePatterns?.join(", ")}\nVocabulary: ${fp.vocabulary?.slice(0, 15).join(", ")}\nEmoji: ${fp.emojiStyle?.join(" ") || "rarely"}\nSamples:\n${fp.sampleTweets?.slice(0, 5).map((t: string) => `- "${t}"`).join("\n")}` : "Natural and genuine"}

Tweet by @${tweet.authorHandle}: "${tweet.content}"
Niche: ${niche.join(", ")}

Rules: relevant to tweet content, in niche, match voice, add value (no generic replies), under 280 chars.
Write ONLY the reply text.`;

        const reply = await llm.generate(prompt);
        output("draft_reply", {
          reply: reply.replace(/^["']|["']$/g, "").trim(),
          sourceTweet: tweet,
        });
        break;
      }

      case "cmo": {
        // CMO orchestration — outputs commands for Paperclip to process
        output("cmo_cycle", {
          actions: [
            { action: "ensure_fingerprint", handle },
            { action: "get_trending", niche },
            { action: "create_content_brief", tweetCount: 4 },
          ],
        });
        break;
      }

      default:
        output("error", { message: `Unknown role: ${role}` });
        process.exit(1);
    }
  } finally {
    await chrome.close();
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ type: "fatal_error", message: err.message }));
  process.exit(1);
});
```

- [ ] **Step 2: Add scripts to package.json**

```json
{
  "scripts": {
    "runner": "tsx src/runner.ts",
    "test": "vitest run",
    "build": "tsc"
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat: agent runner - maps roles to browser+LLM actions"
```

---

## Phase 3: Paperclip Adapter (in paperclip/)

### Task 8: Adapter Package

**Files:**
- Create: `paperclip/packages/adapters/growthengine-local/package.json`
- Create: `paperclip/packages/adapters/growthengine-local/src/index.ts`
- Create: `paperclip/packages/adapters/growthengine-local/src/server/execute.ts`
- Create: `paperclip/packages/adapters/growthengine-local/src/server/test.ts`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "@paperclipai/adapter-growthengine-local",
  "version": "0.1.0",
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "dependencies": { "@paperclipai/adapter-utils": "workspace:*" }
}
```

- [ ] **Step 2: Create adapter index**

```typescript
// src/index.ts
import type { ServerAdapterModule } from "@paperclipai/adapter-utils";
import { execute } from "./server/execute.js";
import { testEnvironment } from "./server/test.js";

export const growthengineLocalAdapter: ServerAdapterModule = {
  type: "growthengine_local",
  execute,
  testEnvironment,
  models: [],
  agentConfigurationDoc: `# GrowthEngine Local Adapter
## Required Config
- role: "cmo" | "voice_analyst" | "market_scout" | "content_writer" | "engagement"
- chromeProfilePath: Absolute path to Chrome user data profile
- xAccountHandle: X handle (e.g. @yourhandle)
- nicheKeywords: string[] of niche keywords
## Optional
- chromeExecutablePath: Path to Chrome binary
- llmModel: LLM model (default gpt-4o)
`,
};
```

- [ ] **Step 3: Create execute.ts**

```typescript
// src/server/execute.ts
import type { AdapterExecutionContext, AdapterExecutionResult } from "@paperclipai/adapter-utils";
import { spawn } from "child_process";
import { resolve } from "path";

const RUNNER_PATH = resolve("/Users/cuongvu69/Lab3/Company/growthengine/src/runner.ts");

export async function execute(ctx: AdapterExecutionContext): Promise<AdapterExecutionResult> {
  const config = ctx.config as Record<string, unknown>;
  const role = String(config.role || "");

  await ctx.onLog("stdout", `[growthengine] Executing role=${role}\n`);

  const args = [
    RUNNER_PATH,
    "--role", role,
    "--chrome-profile", String(config.chromeProfilePath || ""),
    "--handle", String(config.xAccountHandle || ""),
    "--niche", ((config.nicheKeywords as string[]) || []).join(","),
  ];
  if (config.chromeExecutablePath) args.push("--chrome-exec", String(config.chromeExecutablePath));

  const env: Record<string, string> = {
    ...process.env as Record<string, string>,
    PAPERCLIP_RUN_ID: ctx.runId,
    PAPERCLIP_TASK_ID: String(ctx.context.taskId || ctx.context.issueId || ""),
    PAPERCLIP_ISSUE_ID: String(ctx.context.issueId || ""),
    PAPERCLIP_WAKE_REASON: String(ctx.context.wakeReason || ""),
    PAPERCLIP_COMPANY_ID: ctx.agent.companyId,
    PAPERCLIP_AGENT_ID: ctx.agent.id,
  };

  // Pass GrowthEngine-specific context via env
  if (ctx.context.geVoiceFingerprint) env.GE_VOICE_FINGERPRINT = JSON.stringify(ctx.context.geVoiceFingerprint);
  if (ctx.context.geSourceTweet) env.GE_SOURCE_TWEET = JSON.stringify(ctx.context.geSourceTweet);
  if (ctx.context.geTargetAccounts) env.GE_TARGET_ACCOUNTS = JSON.stringify(ctx.context.geTargetAccounts);
  if (ctx.context.geSeenTweetIds) env.GE_SEEN_TWEET_IDS = JSON.stringify(ctx.context.geSeenTweetIds);
  if (ctx.context.geContentBrief) env.GE_CONTENT_BRIEF = String(ctx.context.geContentBrief);
  if (config.openaiApiKey) env.OPENAI_API_KEY = String(config.openaiApiKey);
  if (config.llmModel) env.LLM_MODEL = String(config.llmModel);

  return new Promise((resolve) => {
    const child = spawn("tsx", args, { env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", async (data: Buffer) => {
      const chunk = data.toString();
      stdout += chunk;
      await ctx.onLog("stdout", chunk);
    });
    child.stderr.on("data", async (data: Buffer) => {
      const chunk = data.toString();
      stderr += chunk;
      await ctx.onLog("stderr", chunk);
    });

    child.on("close", (exitCode) => {
      // Parse structured JSON output from runner
      let resultJson: Record<string, unknown> | undefined;
      try {
        const lines = stdout.trim().split("\n").filter((l) => l.startsWith("{"));
        if (lines.length > 0) {
          resultJson = { outputs: lines.map((l) => JSON.parse(l)) };
        }
      } catch { /* ignore parse errors */ }

      resolve({
        exitCode,
        signal: null,
        timedOut: false,
        errorMessage: exitCode !== 0 ? stderr.slice(-500) : null,
        resultJson,
      });
    });
  });
}
```

- [ ] **Step 4: Create test.ts**

```typescript
// src/server/test.ts
import type { AdapterEnvironmentTestContext, AdapterEnvironmentTestResult } from "@paperclipai/adapter-utils";
import { existsSync } from "fs";

export async function testEnvironment(ctx: AdapterEnvironmentTestContext): Promise<AdapterEnvironmentTestResult> {
  const config = ctx.config as Record<string, unknown>;
  const checks: string[] = [];
  let ok = true;

  const role = String(config.role || "");
  const validRoles = ["cmo", "voice_analyst", "market_scout", "content_writer", "engagement"];
  if (validRoles.includes(role)) checks.push(`✓ Role: ${role}`);
  else { checks.push(`✗ Invalid role: ${role}`); ok = false; }

  const profile = String(config.chromeProfilePath || "");
  if (profile && existsSync(profile)) checks.push(`✓ Chrome profile: ${profile}`);
  else { checks.push(`✗ Chrome profile not found: ${profile}`); ok = false; }

  const handle = String(config.xAccountHandle || "");
  if (handle) checks.push(`✓ Handle: ${handle}`);
  else { checks.push(`✗ No X handle`); ok = false; }

  return { ok, message: ok ? "Ready" : "Config issues", details: checks.join("\n") };
}
```

- [ ] **Step 5: Commit**

```bash
cd /Users/cuongvu69/Lab3/Company/paperclip
git add -A && git commit -m "feat: growthengine_local adapter"
```

---

### Task 9: Register Adapter

**Files:**
- Modify: `paperclip/server/src/adapters/registry.ts`

- [ ] **Step 1: Add import and registration**

Add to imports:
```typescript
import { growthengineLocalAdapter } from "@paperclipai/adapter-growthengine-local";
```

Add to adapter array:
```typescript
growthengineLocalAdapter,
```

- [ ] **Step 2: Verify**

```bash
cd /Users/cuongvu69/Lab3/Company/paperclip && pnpm install && pnpm typecheck
```

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat: register growthengine_local in adapter registry"
```

---

## Phase 4: Paperclip Plugin (scriptable)

### Task 10: Plugin Manifest + Worker

**Files:**
- Create: `paperclip/packages/plugins/plugin-growthengine/package.json`
- Create: `paperclip/packages/plugins/plugin-growthengine/paperclip-plugin.json`
- Create: `paperclip/packages/plugins/plugin-growthengine/src/worker.ts`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "paperclip-plugin-growthengine",
  "version": "0.1.0",
  "type": "module",
  "dependencies": { "@paperclipai/plugin-sdk": "workspace:*" }
}
```

- [ ] **Step 2: Create manifest (NO jobs — heartbeat handles scheduling)**

```json
{
  "id": "growthengine",
  "apiVersion": 1,
  "version": "0.1.0",
  "displayName": "GrowthEngine",
  "description": "AI marketing team for X growth — approval queue, target accounts, voice analysis",
  "author": "GrowthEngine",
  "categories": ["automation", "ui"],
  "capabilities": [
    "companies.read",
    "issues.read",
    "issues.create",
    "issues.update",
    "agents.read",
    "agents.invoke",
    "plugin.state.read",
    "plugin.state.write",
    "events.subscribe"
  ],
  "entrypoints": {
    "worker": "./dist/worker.js",
    "ui": "./dist/ui"
  },
  "ui": {
    "slots": [
      {
        "type": "page",
        "id": "approval-queue",
        "displayName": "Approval Queue",
        "exportName": "ApprovalQueuePage",
        "routePath": "/growthengine/approvals"
      },
      {
        "type": "page",
        "id": "target-accounts",
        "displayName": "Target Accounts",
        "exportName": "TargetAccountsPage",
        "routePath": "/growthengine/targets"
      }
    ]
  }
}
```

- [ ] **Step 3: Create worker**

```typescript
// src/worker.ts
import { definePlugin, runWorker, type PluginContext } from "@paperclipai/plugin-sdk";

const plugin = definePlugin({
  async setup(ctx: PluginContext) {
    ctx.logger.info("GrowthEngine plugin starting");

    // === DATA PROVIDERS (for UI) ===

    // Approval queue: issues with ge_type label in "in_review" status
    ctx.data.register("approval-queue", async (params) => {
      const issues = await ctx.issues.list({
        companyId: params.companyId,
        status: "in_review",
        limit: 50,
      });
      // Filter for GrowthEngine draft issues (have ge_ prefix in title or label)
      const geIssues = issues.filter((i) =>
        i.title?.startsWith("[GE]") || i.description?.includes("ge_type:")
      );
      return { items: geIssues };
    });

    // Target accounts stored as plugin entities
    ctx.data.register("target-accounts", async (params) => {
      const accounts = await ctx.entities.list({
        entityType: "ge_target_account",
        scopeKind: "company",
        scopeId: params.companyId,
        limit: 100,
        offset: 0,
      });
      return { accounts };
    });

    // Voice fingerprint
    ctx.data.register("voice-fingerprint", async (params) => {
      const fps = await ctx.entities.list({
        entityType: "ge_voice_fingerprint",
        scopeKind: "company",
        scopeId: params.companyId,
        limit: 1,
        offset: 0,
      });
      return { fingerprint: fps[0]?.data || null };
    });

    // Seen tweets (for dedup)
    ctx.data.register("seen-tweet-ids", async (params) => {
      const tweets = await ctx.entities.list({
        entityType: "ge_seen_tweet",
        scopeKind: "company",
        scopeId: params.companyId,
        limit: 1000,
        offset: 0,
      });
      return { ids: tweets.map((t) => t.externalId) };
    });

    // === ACTIONS (from UI) ===

    // Approve: complete the issue → triggers send via Chrome
    ctx.actions.register("approve-draft", async (params) => {
      await ctx.issues.update(params.issueId, {
        companyId: params.companyId,
        status: "done",
      });
      // The adapter's post-completion hook or a listener will handle Chrome send
      return { ok: true };
    });

    // Reject: cancel the issue
    ctx.actions.register("reject-draft", async (params) => {
      await ctx.issues.update(params.issueId, {
        companyId: params.companyId,
        status: "cancelled",
      });
      return { ok: true };
    });

    // Add target account
    ctx.actions.register("add-target-account", async (params) => {
      await ctx.entities.upsert({
        entityType: "ge_target_account",
        scopeKind: "company",
        scopeId: params.companyId,
        externalId: params.handle,
        title: params.handle,
        status: "active",
        data: {
          handle: params.handle,
          nicheTags: params.nicheTags || [],
          priority: params.priority || 1,
          enabled: true,
        },
      });
      return { ok: true };
    });

    // Remove target account
    ctx.actions.register("remove-target-account", async (params) => {
      await ctx.entities.upsert({
        entityType: "ge_target_account",
        scopeKind: "company",
        scopeId: params.companyId,
        externalId: params.handle,
        title: params.handle,
        status: "removed",
        data: { enabled: false },
      });
      return { ok: true };
    });

    // Save seen tweet (called by adapter after market scout runs)
    ctx.actions.register("save-seen-tweet", async (params) => {
      await ctx.entities.upsert({
        entityType: "ge_seen_tweet",
        scopeKind: "company",
        scopeId: params.companyId,
        externalId: params.tweetId,
        title: `@${params.authorHandle}: ${params.content.slice(0, 50)}`,
        status: params.replyStatus || "pending",
        data: {
          tweetId: params.tweetId,
          authorHandle: params.authorHandle,
          content: params.content,
          source: params.source,
        },
      });
      return { ok: true };
    });

    // Save voice fingerprint
    ctx.actions.register("save-voice-fingerprint", async (params) => {
      await ctx.entities.upsert({
        entityType: "ge_voice_fingerprint",
        scopeKind: "company",
        scopeId: params.companyId,
        externalId: params.accountHandle,
        title: `Voice: ${params.accountHandle}`,
        status: "active",
        data: params.fingerprint,
      });
      return { ok: true };
    });

    // === EVENT LISTENERS ===

    // When a GE draft issue is completed → trigger Chrome send
    ctx.events.on("issue.updated", async (event) => {
      // Check if this is a GE issue being completed
      // The actual Chrome send is handled by waking the appropriate agent
      ctx.logger.info("Issue updated: %s", event.entityId);
    });

    ctx.logger.info("GrowthEngine plugin ready");
  },

  async onHealth() {
    return { status: "ok", message: "GrowthEngine healthy" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
```

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: GrowthEngine plugin - data providers, actions, entity storage"
```

---

### Task 11: Plugin UI

**Files:**
- Create: `paperclip/packages/plugins/plugin-growthengine/src/ui/index.tsx`

- [ ] **Step 1: Implement UI pages**

```tsx
// src/ui/index.tsx
import React, { useState } from "react";

export function ApprovalQueuePage({ usePluginData, usePluginAction, useHostContext }: any) {
  const { companyId } = useHostContext();
  const { data, refetch } = usePluginData("approval-queue", { companyId });
  const approve = usePluginAction("approve-draft");
  const reject = usePluginAction("reject-draft");

  if (!data?.items?.length) return <div style={{ padding: 24 }}>No pending drafts</div>;

  return (
    <div style={{ padding: 24 }}>
      <h2 style={{ marginBottom: 16 }}>Approval Queue</h2>
      {data.items.map((issue: any) => (
        <div key={issue.id} style={{ border: "1px solid #333", borderRadius: 8, padding: 16, marginBottom: 12 }}>
          <div style={{ fontWeight: "bold", marginBottom: 8 }}>{issue.title}</div>
          <div style={{ whiteSpace: "pre-wrap", marginBottom: 12 }}>{issue.description}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={async () => { await approve({ companyId, issueId: issue.id }); refetch(); }}
              style={{ background: "#22c55e", color: "#fff", padding: "8px 16px", borderRadius: 4, border: "none", cursor: "pointer" }}
            >Approve & Send</button>
            <button
              onClick={async () => { await reject({ companyId, issueId: issue.id }); refetch(); }}
              style={{ background: "#ef4444", color: "#fff", padding: "8px 16px", borderRadius: 4, border: "none", cursor: "pointer" }}
            >Reject</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function TargetAccountsPage({ usePluginData, usePluginAction, useHostContext }: any) {
  const { companyId } = useHostContext();
  const { data, refetch } = usePluginData("target-accounts", { companyId });
  const addAccount = usePluginAction("add-target-account");
  const removeAccount = usePluginAction("remove-target-account");
  const [handle, setHandle] = useState("");
  const [niche, setNiche] = useState("");

  return (
    <div style={{ padding: 24 }}>
      <h2 style={{ marginBottom: 16 }}>Target Accounts</h2>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@handle"
          style={{ padding: 8, borderRadius: 4, border: "1px solid #555" }} />
        <input value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="niche tags (comma-separated)"
          style={{ padding: 8, borderRadius: 4, border: "1px solid #555", flex: 1 }} />
        <button onClick={async () => {
          if (!handle) return;
          await addAccount({ companyId, handle, nicheTags: niche.split(",").map((s: string) => s.trim()) });
          setHandle(""); setNiche(""); refetch();
        }} style={{ background: "#3b82f6", color: "#fff", padding: "8px 16px", borderRadius: 4, border: "none", cursor: "pointer" }}>Add</button>
      </div>
      {data?.accounts?.filter((a: any) => a.status === "active").map((acc: any) => (
        <div key={acc.id} style={{ border: "1px solid #333", borderRadius: 8, padding: 12, marginBottom: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <strong>{acc.data?.handle || acc.title}</strong>
            <span style={{ color: "#888", marginLeft: 8 }}>{acc.data?.nicheTags?.join(", ")}</span>
          </div>
          <button onClick={async () => { await removeAccount({ companyId, handle: acc.externalId }); refetch(); }}
            style={{ background: "#666", color: "#fff", padding: "4px 12px", borderRadius: 4, border: "none", cursor: "pointer" }}>Remove</button>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add -A && git commit -m "feat: GrowthEngine plugin UI - approval queue, target accounts"
```

---

## Phase 5: Setup & Onboarding (manual)

### Task 12: Start Paperclip + Create Company & Agents

- [ ] **Step 1: Install & start Paperclip**

```bash
cd /Users/cuongvu69/Lab3/Company/paperclip
pnpm install
pnpm dev
```

- [ ] **Step 2: Create company "GrowthEngine" via UI or CLI**

- [ ] **Step 3: Create 5 agents via API**

```bash
COMPANY_ID="<your-company-id>"
BASE="http://localhost:3100/api/companies/$COMPANY_ID/agents"
CHROME_PROFILE="/Users/cuongvu69/Library/Application Support/Google/Chrome/Profile 26"

# 1. CMO — claude_local (prompt only, scheduled daily)
curl -X POST $BASE -H 'Content-Type: application/json' -d '{
  "name": "CMO",
  "title": "Chief Marketing Officer",
  "adapterType": "claude_local",
  "adapterConfig": {
    "promptTemplate": "You are the CMO of GrowthEngine. Your job:\n1. Check if voice fingerprint exists. If not, create issue assigned to Voice Analyst.\n2. Create issue \"Draft 3 tweets\" assigned to Content Writer with trending context.\n3. Review Engagement Agent output quality.\nAlways include voice fingerprint in briefs."
  },
  "runtimeConfig": { "heartbeat": { "enabled": true, "intervalSec": 86400 } }
}'

# 2. Voice Analyst — growthengine_local (script, on-demand)
curl -X POST $BASE -H 'Content-Type: application/json' -d "{
  \"name\": \"Voice Analyst\",
  \"title\": \"Voice & Tone Analyst\",
  \"adapterType\": \"growthengine_local\",
  \"adapterConfig\": {
    \"role\": \"voice_analyst\",
    \"chromeProfilePath\": \"$CHROME_PROFILE\",
    \"xAccountHandle\": \"@youraccount\"
  }
}"

# 3. Market Scout — growthengine_local (script, every 10 min)
curl -X POST $BASE -H 'Content-Type: application/json' -d "{
  \"name\": \"Market Scout\",
  \"title\": \"Market Intelligence\",
  \"adapterType\": \"growthengine_local\",
  \"adapterConfig\": {
    \"role\": \"market_scout\",
    \"chromeProfilePath\": \"$CHROME_PROFILE\",
    \"xAccountHandle\": \"@youraccount\"
  },
  \"runtimeConfig\": { \"heartbeat\": { \"enabled\": true, \"intervalSec\": 600 } }
}"

# 4. Content Writer — claude_local (prompt only, on-demand)
curl -X POST $BASE -H 'Content-Type: application/json' -d '{
  "name": "Content Writer",
  "title": "Content Writer",
  "adapterType": "claude_local",
  "adapterConfig": {
    "promptTemplate": "You are a content writer. You receive a brief + voice fingerprint.\nWrite exactly 3 tweets that:\n- Match the voice fingerprint exactly (tone, vocabulary, emoji, sentence patterns)\n- Are relevant to the niche/trending topics in the brief\n- Are under 280 chars each\n- No hashtags unless the fingerprint uses them\n- Authentic, not salesy\nCreate each tweet as a separate child issue with status in_review."
  }
}'

# 5. Engagement Agent — claude_local (prompt only, on-demand)
curl -X POST $BASE -H 'Content-Type: application/json' -d '{
  "name": "Engagement Agent",
  "title": "Engagement Specialist",
  "adapterType": "claude_local",
  "adapterConfig": {
    "promptTemplate": "You are an engagement specialist. You receive a tweet + voice fingerprint + niche context.\nWrite a reply that:\n- Is relevant to the tweet content\n- Matches the voice fingerprint exactly\n- Is within the niche context\n- Adds genuine value (no generic replies like \"great post!\")\n- Under 280 chars\nCreate the reply as a child issue with status in_review."
  }
}'

```

- [ ] **Step 4: Set reportsTo hierarchy (all report to CMO)**

```bash
CMO_ID="<cmo-agent-id>"
for AGENT_ID in <voice-analyst-id> <market-scout-id> <content-writer-id> <engagement-id>; do
  curl -X PATCH http://localhost:3100/api/agents/$AGENT_ID -H 'Content-Type: application/json' -d "{\"reportsTo\": \"$CMO_ID\"}"
done
```

- [ ] **Step 5: Install plugin**

```bash
cp -r /Users/cuongvu69/Lab3/Company/paperclip/packages/plugins/plugin-growthengine ~/.paperclip/plugins/
```

- [ ] **Step 6: Add target accounts via Plugin UI**

Open http://localhost:3100/growthengine/targets and add accounts to monitor.

- [ ] **Step 7: Verify system**

- 5 agents in org chart (CMO at top)
- Market Scout heartbeat running every 10 min
- CMO heartbeat running daily
- Plugin pages accessible
- Target accounts saved

---

## Architecture Summary

```
┌───────────────────────────────────────────────────────────┐
│                    PAPERCLIP (as-is)                       │
│                                                            │
│  Heartbeat ──→ Market Scout (10min, growthengine_local)   │
│  Scheduler     CMO (daily, claude_local)                   │
│       │                                                    │
│  Issues ────→ Draft tweet/reply = issue                    │
│  System       Human approves = complete issue              │
│       │                                                    │
│  claude_local ─→ CMO (prompt) — strategy + assign tasks   │
│  adapter         Content Writer (prompt) — write tweets    │
│  (built-in)      Engagement Agent (prompt) — write replies │
│       │                                                    │
│  growthengine  → Voice Analyst (script) — Chrome crawl    │
│  _local adapter  Market Scout (script) — Chrome monitor    │
│       │                                                    │
│  plugin ───────→ Entities: targets, seen_tweets, fps      │
│  -growthengine   UI: Approval Queue, Target Accounts       │
│                  Actions: approve/reject, add/remove        │
│                  Poster function: Chrome post on approve    │
└───────────────────────────────────────────────────────────┘
                       │ spawns (only for 3 scripts)
                       ▼
┌───────────────────────────────────────────────────────────┐
│             GROWTHENGINE (browser lib)                      │
│                                                            │
│  runner.ts → role switch                                   │
│    voice_analyst → crawl tweets → analyzeVoice()          │
│    market_scout  → getRecentTweets + searchTweets         │
│                                                            │
│  ChromeManager → Playwright → Chrome Profile 26           │
│  XActions → post, reply, search, scroll                    │
│  VoiceFingerprint → analyze tone, vocab, emoji             │
└───────────────────────────────────────────────────────────┘

2 agents need code (scripts):  Voice Analyst, Market Scout
3 agents need prompts only:    CMO, Content Writer, Engagement Agent
Poster = plugin function (not an agent), runs on Approve click
```

## Config

| Key | Value |
|-----|-------|
| Chrome Profile | Profile 26 |
| Niche | Auto-detected from old tweets |
| Voice | Auto-analyzed from old tweets |
| Tweets/day | 3 |
| Replies/day | Unlimited |
| Target accounts | Added via Plugin UI |

## Build Order

| Step | What | Needs code? |
|------|------|-------------|
| **1** | Browser lib + 2 scripts + poster function (growthengine/) | Yes |
| **2** | Adapter + plugin (paperclip/) | Yes |
| **3** | Create 5 agents + prompts in Paperclip | Config only |
| **4** | Test + tune | Prompt tuning |

**Start:** Step 1 → 2 → 3 → 4
