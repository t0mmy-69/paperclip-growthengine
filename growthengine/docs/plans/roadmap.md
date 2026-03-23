# GrowthEngine — Roadmap

## Overview

GrowthEngine is an "AI company" running on the Paperclip platform, consisting of 5 AI employees doing marketing to grow followers for your X account.

You only need to do one thing: **approve content before it gets posted**.

---

## Your 5 AI Employees

| Who | What they do | Type | When they run |
|---|---|---|---|
| **CMO** | Head of strategy — plans and assigns tasks | Prompt only (built-in Claude) | Once a day |
| **Voice Analyst** | Opens Chrome, reads old tweets → creates a voice fingerprint | Script (requires Chrome) | When CMO requests |
| **Market Scout** | Opens Chrome, browses X, finds trending posts, checks target accounts | Script (requires Chrome) | Every 10 minutes |
| **Content Writer** | Writes new tweets matching your voice | Prompt only (built-in Claude) | When CMO requests |
| **Engagement Agent** | Writes replies matching your voice | Prompt only (built-in Claude) | When Market Scout finds a post |

When you click **Approve**, the system automatically opens Chrome and posts to X (no separate agent needed).

### Summary of what needs to be built

| Type | Which one | What needs to be done |
|---|---|---|
| **2 scripts** | Voice Analyst, Market Scout | Write code to control Chrome |
| **1 function** | Poster (in plugin) | Open Chrome to post when human approves |
| **3 prompts** | CMO, Content Writer, Engagement Agent | Write instructions for Claude |

---

## What do you need to do?

### During setup (one time)
1. Provide the system with your X account
2. Niche: Voice Analyst auto-detects from old tweets
3. Add a list of large X accounts you want to follow (can be added later via Plugin UI)
4. Chrome Profile 26 (already logged into X)

### Daily (~10 minutes/day)
Open the **Approval Queue** page → see the list of tweets/replies AI has pre-written → click **Approve** or **Reject** for each one.

Approve → the system automatically opens Chrome and posts to X.
Reject → skip it.

**You always have the final say. Nothing gets posted without your approval.**

---

## 3 ways the system creates content

### 1. Write new tweets (Content)

```
CMO (Claude) creates a daily plan
    ↓
Content Writer (Claude) writes 3 tweets/day based on:
  - Trending topics in your niche
  - Your voice (fingerprint)
    ↓
You approve → Chrome automatically posts to X
```

### 2. Reply to accounts you follow (Target Engagement)

```
You add @elonmusk, @sama, etc. to the list
    ↓
Market Scout (Chrome) checks every 10 minutes
    ↓
Detects new tweets from them
    ↓
Engagement Agent (Claude) writes a reply in your voice
    ↓
You approve → Chrome automatically replies on X
```

### 3. Reply to trending posts in your niche (Niche Discovery)

```
Market Scout (Chrome) scrolls newsfeed + searches by keyword
    ↓
Filters posts relevant to your niche
    ↓
Engagement Agent (Claude) writes a reply
    ↓
You approve → Chrome automatically replies on X
```

---

## Build Roadmap — 4 Steps

### Step 1: Write 3 Chrome scripts + 3 prompts
> *The only part that needs to be built*

**2 scripts** (code required):

| Script | What it does |
|---|---|
| `voice_analyst` | Opens Chrome → goes to X account profile → crawls 50 old tweets → analyzes voice → saves fingerprint |
| `market_scout` | Opens Chrome → checks target accounts (new tweets?) → scrolls newsfeed → searches keywords → filters by niche → creates issues for Engagement Agent |

**1 poster function** (inside the plugin, not a separate agent):
- When human clicks Approve → plugin calls this function → opens Chrome to post a tweet or reply on X

**3 prompts** (just text instructions for Claude):

| Agent | Prompt summary |
|---|---|
| CMO | "You are the CMO. Every day: review voice fingerprint, check trends, create content brief, assign to Content Writer. Verify Engagement Agent is replying within the right niche." |
| Content Writer | "You are a content writer. Receive brief + voice fingerprint. Write tweets matching the voice and niche, under 280 characters. No hashtags unless the fingerprint uses them." |
| Engagement Agent | "You are an engagement specialist. Receive a tweet + voice fingerprint + niche. Write a valuable reply matching the voice, relevant to the tweet content, under 280 characters." |

**Result:** 3 working scripts + 3 prompts ready to go.

---

### Step 2: Integrate with Paperclip (adapter + plugin)
> *Connect scripts to Paperclip + add UI*

**No custom adapter needed** — use the built-in `process` adapter in Paperclip:
- Voice Analyst: `process` adapter runs `tsx runner.ts --role=voice_analyst`
- Market Scout: `process` adapter runs `tsx runner.ts --role=market_scout`

The remaining 3 agents use the built-in `claude_local` — just fill in the prompts.

**Plugin** — adds 2 pages to Paperclip:
- **Approval Queue** — list of tweets/replies waiting for approval, click Approve/Reject
- **Target Accounts** — add/remove X accounts to monitor

The plugin also:
- Stores data (targets, processed tweets, fingerprint) in Paperclip
- Contains the **poster** function — opens Chrome to post when Approve is clicked

**Result:** Paperclip runs all 5 agents automatically + you have an approval UI.

---

### Step 3: Create company + 5 employees in Paperclip
> *One-time setup*

- Start Paperclip
- Create company "GrowthEngine"
- Create 5 agents:
  - Voice Analyst + Market Scout → adapter `growthengine_local` (Chrome script)
  - CMO + Content Writer + Engagement Agent → adapter `claude_local` (prompt)
- CMO is the boss, the other 4 agents report to CMO
- Add target accounts
- Fill in X account + niche + Chrome profile

**Result:** System is ready.

---

### Step 4: Test run + fine-tune
> *Run for real, review results, adjust*

- Turn on the system, let it run for 1-2 days
- Open Approval Queue to review content
- Content not matching your voice? → Edit Content Writer / Engagement Agent prompts
- Finding wrong niche? → Edit keywords in Market Scout config
- Rejecting a lot → AI gradually learns what you like

**Result:** System runs automatically, you only review ~10 minutes/day.

---

## After launch — what does a typical day look like?

**Morning:**
- CMO (Claude) runs automatically → creates brief → assigns to Content Writer
- Content Writer (Claude) writes 3 tweets → pushes to Approval Queue

**Throughout the day (every 10 minutes):**
- Market Scout (Chrome) browses X → finds new tweets → creates issues
- Engagement Agent (Claude) writes replies → pushes to Approval Queue

**You (whenever you have time):**
- Open Approval Queue → review → Chrome automatically posts to X

---

## Specific Config

| Config | Value |
|---|---|
| Chrome Profile | Profile 26 |
| Niche | Voice Analyst auto-detects from old tweets |
| Voice/Tone | Voice Analyst auto-analyzes from old tweets |
| Tweets/day | 3 |
| Replies/day | Unlimited (depends on Market Scout findings) |
| Target accounts | Added later via Plugin UI |

## What do you need to prepare?

1. **X account** that already exists (with old tweets for AI to learn your voice)
2. **Chrome Profile 26** already logged into X
3. **List of large accounts** you want to follow + reply to (can be added later via UI)

---

## FAQ

**Will I get banned from X?**
→ The system uses your real Chrome, and all content is reviewed by you before posting.

**Will the AI write like me?**
→ Voice Analyst analyzes dozens of old tweets to learn your voice. Results improve over time as you reject ones that don't match.

**How much time does it take per day?**
→ About 5-10 minutes to review content. Everything else is automated.

**Does it cost money?**
→ Claude API for 3 agents writing content. Cost depends on usage.

**What if I want to stop?**
→ Pause agents in Paperclip. Nothing is lost.
