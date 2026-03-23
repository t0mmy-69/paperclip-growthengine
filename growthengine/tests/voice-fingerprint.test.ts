import { describe, it, expect } from "vitest";
import { analyzeVoice } from "../src/services/voice-fingerprint.js";

describe("Voice Fingerprint", () => {
  it("extracts fingerprint from tweets", () => {
    const fp = analyzeVoice([
      "just shipped a new feature. feels good man",
      "hot take: most AI wrappers are just vibes",
      "building in public is underrated. ship fast, learn faster",
    ]);
    expect(fp.avgTweetLength).toBeGreaterThan(0);
    expect(fp.vocabulary.length).toBeGreaterThan(0);
    expect(fp.toneDescriptor).toContain("builder");
  });

  it("detects emoji patterns", () => {
    const fp = analyzeVoice([
      "love this project 🔥🔥🔥",
      "shipped it 🚀",
      "great thread 🔥",
    ]);
    expect(fp.emojiStyle).toContain("🔥");
  });

  it("detects lowercase start pattern", () => {
    const fp = analyzeVoice([
      "no caps needed here",
      "just vibes honestly",
      "shipping is everything",
    ]);
    expect(fp.sentencePatterns).toContain("lowercase_start");
  });

  it("detects short form pattern", () => {
    const fp = analyzeVoice(["short tweet", "another one", "yep"]);
    expect(fp.sentencePatterns).toContain("short_form");
  });
});
