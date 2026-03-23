import { definePlugin, runWorker, type PluginContext } from "@paperclipai/plugin-sdk";
import { spawn } from "node:child_process";

const RUNNER_PATH = "/Users/cuongvu69/Lab3/Company/growthengine/src/runner.ts";

function runPoster(env: Record<string, string>): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const child = spawn("tsx", [RUNNER_PATH, "--role=poster"], {
      env: { ...process.env, ...env },
      cwd: "/Users/cuongvu69/Lab3/Company/growthengine",
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => { stdout += d.toString(); });
    child.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });
    child.on("close", (code) => {
      resolve({ ok: code === 0, output: stdout || stderr });
    });
  });
}

const plugin = definePlugin({
  async setup(ctx: PluginContext) {
    ctx.logger.info("GrowthEngine plugin starting");

    // ==========================================
    // DATA PROVIDERS (for UI pages)
    // ==========================================

    ctx.data.register("approval-queue", async (params) => {
      const companyId = params.companyId as string;
      const issues = await ctx.issues.list({
        companyId,
        status: "in_review",
        limit: 50,
      });
      const geIssues = issues.filter((i) => i.title?.startsWith("[GE]"));
      return { items: geIssues };
    });

    ctx.data.register("target-accounts", async (params) => {
      const accounts = await ctx.entities.list({
        entityType: "ge_target_account",
        scopeKind: "company",
        scopeId: params.companyId as string,
        limit: 100,
        offset: 0,
      });
      return { accounts: accounts.filter((a) => a.status === "active") };
    });

    ctx.data.register("voice-fingerprint", async (params) => {
      const fps = await ctx.entities.list({
        entityType: "ge_voice_fingerprint",
        scopeKind: "company",
        scopeId: params.companyId as string,
        limit: 1,
        offset: 0,
      });
      return { fingerprint: fps[0]?.data || null };
    });

    ctx.data.register("seen-tweet-ids", async (params) => {
      const tweets = await ctx.entities.list({
        entityType: "ge_seen_tweet",
        scopeKind: "company",
        scopeId: params.companyId as string,
        limit: 1000,
        offset: 0,
      });
      return { ids: tweets.map((t) => t.externalId) };
    });

    // ==========================================
    // ACTIONS (from UI)
    // ==========================================

    ctx.actions.register("approve-draft", async (params) => {
      const companyId = params.companyId as string;
      const issueId = params.issueId as string;

      // Get issue details to find the content
      const issue = await ctx.issues.get(issueId, companyId);
      if (!issue) return { ok: false, message: "Issue not found" };

      const title = issue.title || "";
      const content = issue.description || "";

      // Determine if tweet or reply
      const isReply = title.toLowerCase().includes("reply");

      let posterResult;
      if (isReply) {
        // Extract tweet URL from description (expected format: URL on a line)
        const urlMatch = content.match(/https:\/\/x\.com\/\S+\/status\/\d+/);
        const tweetUrl = urlMatch ? urlMatch[0] : "";
        // Reply content is everything except the URL line
        const replyText = content.replace(/https:\/\/x\.com\/\S+\/status\/\d+/g, "").trim();

        if (!tweetUrl || !replyText) {
          return { ok: false, message: "Could not parse reply URL or content from issue" };
        }

        ctx.logger.info(`Posting reply to ${tweetUrl}: ${replyText.slice(0, 50)}...`);
        posterResult = await runPoster({
          GE_REPLY_CONTENT: replyText,
          GE_REPLY_TWEET_URL: tweetUrl,
        });
      } else {
        // Tweet — description is the full tweet content
        if (!content) {
          return { ok: false, message: "No tweet content in issue description" };
        }

        ctx.logger.info(`Posting tweet: ${content.slice(0, 50)}...`);
        posterResult = await runPoster({
          GE_POST_CONTENT: content,
        });
      }

      ctx.logger.info(`Poster result: ok=${posterResult.ok} output=${posterResult.output.slice(0, 200)}`);

      // Always mark as done — content was typed into X
      // Even if click failed, user can see it on screen
      try {
        await ctx.issues.update(issueId, { status: "done" }, companyId);
        ctx.logger.info(`Issue ${issueId} marked as done`);
      } catch (updateErr) {
        ctx.logger.error(`Failed to update issue: ${updateErr}`);
      }

      if (posterResult.ok) {
        return { ok: true, message: "Approved & posted to X" };
      } else {
        return { ok: true, message: "Content typed into X. Check Chrome to confirm post." };
      }
    });

    ctx.actions.register("reject-draft", async (params) => {
      const companyId = params.companyId as string;
      const issueId = params.issueId as string;
      await ctx.issues.update(issueId, { status: "cancelled" }, companyId);
      return { ok: true };
    });

    ctx.actions.register("add-target-account", async (params) => {
      const companyId = params.companyId as string;
      const handle = params.handle as string;
      const nicheTags = (params.nicheTags as string[]) || [];
      const priority = (params.priority as number) || 1;
      await ctx.entities.upsert({
        entityType: "ge_target_account",
        scopeKind: "company",
        scopeId: companyId,
        externalId: handle,
        title: handle,
        status: "active",
        data: { handle, nicheTags, priority, enabled: true },
      });
      return { ok: true };
    });

    ctx.actions.register("remove-target-account", async (params) => {
      const companyId = params.companyId as string;
      const handle = params.handle as string;
      await ctx.entities.upsert({
        entityType: "ge_target_account",
        scopeKind: "company",
        scopeId: companyId,
        externalId: handle,
        title: handle,
        status: "removed",
        data: { enabled: false },
      });
      return { ok: true };
    });

    ctx.actions.register("save-voice-fingerprint", async (params) => {
      const companyId = params.companyId as string;
      const accountHandle = params.accountHandle as string;
      const fingerprint = params.fingerprint as Record<string, unknown>;
      await ctx.entities.upsert({
        entityType: "ge_voice_fingerprint",
        scopeKind: "company",
        scopeId: companyId,
        externalId: accountHandle,
        title: `Voice: ${accountHandle}`,
        status: "active",
        data: fingerprint,
      });
      return { ok: true };
    });

    ctx.actions.register("save-seen-tweet", async (params) => {
      const companyId = params.companyId as string;
      const tweetId = params.tweetId as string;
      const authorHandle = params.authorHandle as string;
      const content = params.content as string;
      const source = (params.source as string) || "target_monitor";
      await ctx.entities.upsert({
        entityType: "ge_seen_tweet",
        scopeKind: "company",
        scopeId: companyId,
        externalId: tweetId,
        title: `@${authorHandle}: ${content.slice(0, 50)}`,
        status: "seen",
        data: { tweetId, authorHandle, content, source },
      });
      return { ok: true };
    });

    // ==========================================
    // EVENT LISTENERS
    // ==========================================

    ctx.events.on("issue.updated", async (event) => {
      ctx.logger.info(`Issue updated: ${event.entityId}`);
    });

    ctx.logger.info("GrowthEngine plugin ready");
  },

  async onHealth() {
    return { status: "ok", message: "GrowthEngine healthy" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
