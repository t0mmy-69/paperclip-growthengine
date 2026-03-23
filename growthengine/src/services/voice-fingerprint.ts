export interface VoiceFingerprint {
  vocabulary: string[];
  sentencePatterns: string[];
  emojiStyle: string[];
  toneDescriptor: string;
  avgTweetLength: number;
  sampleTweets: string[];
}

const emojiRe =
  /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;

export function analyzeVoice(tweets: string[]): VoiceFingerprint {
  const all = tweets.join(" ");
  const words = all
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 3);

  const freq = new Map<string, number>();
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);
  const vocabulary = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([w]) => w);

  const emojis = all.match(emojiRe) || [];
  const ef = new Map<string, number>();
  for (const e of emojis) ef.set(e, (ef.get(e) || 0) + 1);
  const emojiStyle = [...ef.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([e]) => e);

  const sentencePatterns: string[] = [];
  if (tweets.filter((t) => /^[a-z]/.test(t)).length > tweets.length * 0.5)
    sentencePatterns.push("lowercase_start");
  if (tweets.filter((t) => t.includes("#")).length > tweets.length * 0.3)
    sentencePatterns.push("uses_hashtags");
  sentencePatterns.push(
    tweets.filter((t) => t.length < 100).length > tweets.length * 0.6
      ? "short_form"
      : "long_form",
  );
  if (tweets.filter((t) => t.includes("?")).length > tweets.length * 0.3)
    sentencePatterns.push("asks_questions");

  const text = all.toLowerCase();
  const tones: string[] = [];
  if (/lol|lmao|haha/.test(text)) tones.push("humorous");
  if (/honestly|hot take|unpopular/.test(text)) tones.push("opinionated");
  if (/ship|build|launch|deploy/.test(text)) tones.push("builder");
  if (/🔥|💪|lfg/.test(text)) tones.push("hype");
  if (/think|consider|perhaps|maybe/.test(text)) tones.push("thoughtful");

  return {
    vocabulary,
    sentencePatterns,
    emojiStyle,
    toneDescriptor: tones.join(", ") || "neutral",
    avgTweetLength: Math.round(
      tweets.reduce((s, t) => s + t.length, 0) / tweets.length,
    ),
    sampleTweets: tweets.slice(0, 10),
  };
}
