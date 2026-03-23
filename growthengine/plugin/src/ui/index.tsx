import React, { useState } from "react";
import { usePluginData, usePluginAction, useHostContext } from "@paperclipai/plugin-sdk/ui";
import type { PluginPageProps } from "@paperclipai/plugin-sdk/ui";

// ==========================================
// Main Dashboard — 1 page with 3 tabs
// ==========================================
export function GrowthEngineDashboard(_props: PluginPageProps) {
  const [tab, setTab] = useState<"approvals" | "targets" | "voice">("approvals");

  return (
    <div style={styles.container}>
      <h1 style={styles.mainTitle}>GrowthEngine</h1>

      <div style={styles.tabs}>
        <button
          onClick={() => setTab("approvals")}
          style={tab === "approvals" ? styles.tabActive : styles.tab}
        >
          Approval Queue
        </button>
        <button
          onClick={() => setTab("targets")}
          style={tab === "targets" ? styles.tabActive : styles.tab}
        >
          Target Accounts
        </button>
        <button
          onClick={() => setTab("voice")}
          style={tab === "voice" ? styles.tabActive : styles.tab}
        >
          Voice Fingerprint
        </button>
      </div>

      <div style={styles.tabContent}>
        {tab === "approvals" && <ApprovalQueue />}
        {tab === "targets" && <TargetAccounts />}
        {tab === "voice" && <VoiceFingerprint />}
      </div>
    </div>
  );
}

// ==========================================
// Sidebar link
// ==========================================
export function GrowthEngineSidebar() {
  return <span>GrowthEngine</span>;
}

// ==========================================
// Approval Queue Tab
// ==========================================
function ApprovalQueue() {
  const { companyId } = useHostContext();
  const { data, loading, refresh } = usePluginData("approval-queue", { companyId });
  const approve = usePluginAction("approve-draft");
  const reject = usePluginAction("reject-draft");
  const [processing, setProcessing] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  if (loading) return <div>Loading...</div>;

  const allItems = (data as any)?.items || [];
  const items = allItems.filter((i: any) => !dismissed.has(i.id));

  const handleApprove = (issueId: string) => {
    // Remove from UI immediately (optimistic)
    setDismissed((prev) => new Set([...prev, issueId]));
    // Fire and forget — poster runs in background
    approve({ companyId, issueId }).catch(() => {});
  };

  const handleReject = (issueId: string) => {
    setDismissed((prev) => new Set([...prev, issueId]));
    reject({ companyId, issueId }).catch(() => {});
  };

  return (
    <div>
      <p style={styles.subtitle}>
        {items.length} draft{items.length !== 1 ? "s" : ""} waiting for review
      </p>

      {items.length === 0 && (
        <div style={styles.empty}>No pending drafts. Check back later.</div>
      )}

      {items.map((issue: any) => (
        <div key={issue.id} style={{
          ...styles.card,
          opacity: processing === issue.id ? 0.5 : 1,
        }}>
          <div style={styles.cardHeader}>
            <span style={styles.badge}>
              {issue.title?.toLowerCase().includes("reply") ? "Reply" : "Tweet"}
            </span>
            <span style={styles.time}>
              {new Date(issue.createdAt).toLocaleString()}
            </span>
          </div>
          <div style={styles.cardTitle}>{issue.title}</div>
          <div style={styles.content}>{issue.description}</div>
          <div style={styles.actions}>
            {processing === issue.id ? (
              <span style={{ color: "#22c55e", fontWeight: "bold" }}>Posting to X...</span>
            ) : (
              <>
                <button
                  onClick={() => handleApprove(issue.id)}
                  style={styles.approveBtn}
                  disabled={!!processing}
                >
                  Approve & Post
                </button>
                <button
                  onClick={() => handleReject(issue.id)}
                  style={styles.rejectBtn}
                  disabled={!!processing}
                >
                  Reject
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ==========================================
// Target Accounts Tab
// ==========================================
function TargetAccounts() {
  const { companyId } = useHostContext();
  const { data, loading, refresh } = usePluginData("target-accounts", { companyId });
  const addAccount = usePluginAction("add-target-account");
  const removeAccount = usePluginAction("remove-target-account");

  const [handle, setHandle] = useState("");
  const [niche, setNiche] = useState("");

  const handleAdd = async () => {
    if (!handle.trim()) return;
    await addAccount({
      companyId,
      handle: handle.trim().replace("@", ""),
      nicheTags: niche.split(",").map((s: string) => s.trim()).filter(Boolean),
    });
    setHandle("");
    setNiche("");
    refresh();
  };

  if (loading) return <div>Loading...</div>;

  const accounts = ((data as any)?.accounts || []);

  return (
    <div>
      <p style={styles.subtitle}>
        Accounts to monitor for new tweets. Market Scout checks every 10 minutes.
      </p>

      <div style={styles.addForm}>
        <input
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          placeholder="@handle"
          style={styles.input}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
        />
        <input
          value={niche}
          onChange={(e) => setNiche(e.target.value)}
          placeholder="niche tags (comma-separated)"
          style={{ ...styles.input, flex: 1 }}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
        />
        <button onClick={handleAdd} style={styles.addBtn}>Add</button>
      </div>

      {accounts.length === 0 && (
        <div style={styles.empty}>No target accounts yet. Add some above.</div>
      )}

      {accounts.map((acc: any) => (
        <div key={acc.id} style={styles.accountRow}>
          <div>
            <strong>@{acc.data?.handle || acc.externalId}</strong>
            <span style={styles.tags}>{acc.data?.nicheTags?.join(", ")}</span>
          </div>
          <button
            onClick={async () => { await removeAccount({ companyId, handle: acc.externalId }); refresh(); }}
            style={styles.removeBtn}
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}

// ==========================================
// Voice Fingerprint Tab
// ==========================================
function VoiceFingerprint() {
  const { companyId } = useHostContext();
  const { data, loading } = usePluginData("voice-fingerprint", { companyId });

  if (loading) return <div>Loading...</div>;

  const fp = (data as any)?.fingerprint;

  return (
    <div>
      <p style={styles.subtitle}>How your AI agents mimic your writing style.</p>

      {!fp && (
        <div style={styles.empty}>No fingerprint yet. Voice Analyst needs to run first.</div>
      )}

      {fp && (
        <div style={styles.card}>
          <div style={styles.fpRow}><strong>Tone:</strong> {fp.toneDescriptor}</div>
          <div style={styles.fpRow}><strong>Avg tweet length:</strong> {fp.avgTweetLength} chars</div>
          <div style={styles.fpRow}><strong>Patterns:</strong> {fp.sentencePatterns?.join(", ") || "none"}</div>
          <div style={styles.fpRow}><strong>Top vocabulary:</strong> {fp.vocabulary?.slice(0, 15).join(", ")}</div>
          <div style={styles.fpRow}><strong>Emoji style:</strong> {fp.emojiStyle?.join(" ") || "rarely uses emojis"}</div>
          <div style={styles.fpRow}><strong>Sample tweets:</strong></div>
          {fp.sampleTweets?.slice(0, 5).map((t: string, i: number) => (
            <div key={i} style={styles.sampleTweet}>
              &ldquo;{t.slice(0, 120)}{t.length > 120 ? "..." : ""}&rdquo;
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==========================================
// Styles
// ==========================================
const styles: Record<string, React.CSSProperties> = {
  container: { padding: 24, maxWidth: 800, margin: "0 auto" },
  mainTitle: { fontSize: 28, fontWeight: "bold", marginBottom: 16 },
  tabs: { display: "flex", gap: 4, marginBottom: 20, borderBottom: "1px solid #333", paddingBottom: 0 },
  tab: { padding: "10px 20px", background: "transparent", color: "#888", border: "none", borderBottom: "2px solid transparent", cursor: "pointer", fontSize: 14 },
  tabActive: { padding: "10px 20px", background: "transparent", color: "#fff", border: "none", borderBottom: "2px solid #3b82f6", cursor: "pointer", fontSize: 14, fontWeight: "bold" },
  tabContent: { minHeight: 300 },
  subtitle: { color: "#888", marginBottom: 16 },
  empty: { padding: 40, textAlign: "center", color: "#666", border: "1px dashed #444", borderRadius: 8 },
  card: { border: "1px solid #333", borderRadius: 8, padding: 16, marginBottom: 12 },
  cardHeader: { display: "flex", justifyContent: "space-between", marginBottom: 8 },
  cardTitle: { fontWeight: "bold", marginBottom: 4 },
  badge: { background: "#3b82f6", color: "#fff", padding: "2px 8px", borderRadius: 4, fontSize: 12 },
  time: { color: "#888", fontSize: 12 },
  content: { whiteSpace: "pre-wrap", marginBottom: 12, lineHeight: 1.5 },
  actions: { display: "flex", gap: 8 },
  approveBtn: { background: "#22c55e", color: "#fff", padding: "8px 16px", borderRadius: 4, border: "none", cursor: "pointer", fontWeight: "bold" },
  rejectBtn: { background: "#ef4444", color: "#fff", padding: "8px 16px", borderRadius: 4, border: "none", cursor: "pointer" },
  addForm: { display: "flex", gap: 8, marginBottom: 20 },
  input: { padding: 8, borderRadius: 4, border: "1px solid #555", background: "#1a1a1a", color: "#fff" },
  addBtn: { background: "#3b82f6", color: "#fff", padding: "8px 16px", borderRadius: 4, border: "none", cursor: "pointer" },
  accountRow: { display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #333", borderRadius: 8, padding: 12, marginBottom: 8 },
  tags: { color: "#888", marginLeft: 8 },
  removeBtn: { background: "#666", color: "#fff", padding: "4px 12px", borderRadius: 4, border: "none", cursor: "pointer" },
  fpRow: { marginBottom: 8 },
  sampleTweet: { color: "#aaa", fontStyle: "italic", marginLeft: 16, marginBottom: 4 },
};
