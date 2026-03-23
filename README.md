# GrowthEngine

An AI-powered marketing team that grows your X (Twitter) account autonomously. Built on [Paperclip](https://github.com/t0mmy-69/paperclip) — the control plane for autonomous AI companies.

## What It Does

GrowthEngine is a team of 5 AI agents that handle your entire X growth strategy:

| Agent | Role | Type |
|-------|------|------|
| **CMO** | Daily strategy planning, task delegation | Claude LLM |
| **Voice Analyst** | Analyzes your old tweets to learn your writing style | Browser automation |
| **Market Scout** | Monitors target accounts and searches niche trends every 10 minutes | Browser automation |
| **Content Writer** | Writes 3 original tweets per day matching your voice | Claude LLM |
| **Engagement Agent** | Writes replies to relevant tweets in your niche | Claude LLM |

**You stay in control** — nothing gets posted without your approval (~10 min/day).

## Content Generation Flows

### Flow 1: Original Content
```
CMO creates daily brief → Content Writer drafts 3 tweets → You approve → Auto-posted to X
```

### Flow 2: Target Account Engagement
```
Market Scout detects new tweet from target → Engagement Agent writes reply → You approve → Posted as reply
```

### Flow 3: Niche Discovery
```
Market Scout finds trending niche tweets → Engagement Agent writes reply → You approve → Posted as reply
```

## Architecture

```
growthengine/
├── src/
│   ├── browser/              # Chrome automation (Puppeteer)
│   │   ├── chrome-manager.ts # Browser lifecycle
│   │   ├── x-actions.ts      # Post, reply, scroll, search on X
│   │   └── human-delay.ts    # Human-like interaction delays
│   ├── services/
│   │   ├── voice-fingerprint.ts  # Tweet analysis → voice profile
│   │   └── tweet-filter.ts       # Filter by ID + niche keywords
│   ├── runner.ts             # CLI entry point (voice_analyst, market_scout, poster)
│   └── index.ts
├── plugin/                   # Paperclip plugin
│   └── src/
│       ├── manifest.ts       # Plugin metadata
│       ├── worker.ts         # Data providers, actions
│       └── ui/index.tsx      # Dashboard UI (Approval Queue, Targets, Voice)
└── tests/
```

## Tech Stack

- **Browser automation:** Puppeteer (puppeteer-core)
- **Language:** TypeScript
- **LLM agents:** Claude via Paperclip's `claude_local` adapter
- **Testing:** Vitest
- **Logging:** Pino
- **Validation:** Zod
- **Plugin UI:** React 19

## Prerequisites

- [Paperclip](https://github.com/t0mmy-69/paperclip) running locally
- Node.js 20+
- pnpm 9+
- Chrome browser (logged into your X account)

## Quick Start

```bash
# Install dependencies
cd growthengine
pnpm install

# Run tests
pnpm test

# Build
pnpm build

# Run a specific role manually
pnpm runner -- --role=voice_analyst
pnpm runner -- --role=market_scout
pnpm runner -- --role=poster
```

## How It Works on Paperclip

1. Create a company "GrowthEngine" in Paperclip
2. Configure 5 agents (CMO, Voice Analyst, Market Scout, Content Writer, Engagement Agent)
3. Install the GrowthEngine plugin for the dashboard UI
4. Set target accounts and niche keywords via the plugin UI
5. Agents run on heartbeat schedules — you just approve drafts

## Related

- [Paperclip](https://github.com/t0mmy-69/paperclip) — The control plane for autonomous AI companies
