import type { TweetData } from "../browser/x-actions.js";

export function filterNewTweets(
  tweets: TweetData[],
  seenIds: Set<string>,
): TweetData[] {
  return tweets.filter((t) => t.tweetId && !seenIds.has(t.tweetId));
}

export function filterByNiche(
  tweets: TweetData[],
  keywords: string[],
): TweetData[] {
  return tweets.filter((t) =>
    keywords.some((k) => t.content.toLowerCase().includes(k.toLowerCase())),
  );
}
