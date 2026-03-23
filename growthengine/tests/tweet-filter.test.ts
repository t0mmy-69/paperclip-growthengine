import { describe, it, expect } from "vitest";
import { filterNewTweets, filterByNiche } from "../src/services/tweet-filter.js";

describe("Tweet Filter", () => {
  it("filters out seen tweets", () => {
    const tweets = [
      { tweetId: "1", authorHandle: "u", content: "hello" },
      { tweetId: "2", authorHandle: "u", content: "world" },
    ];
    const result = filterNewTweets(tweets, new Set(["1"]));
    expect(result).toHaveLength(1);
    expect(result[0].tweetId).toBe("2");
  });

  it("returns all if none seen", () => {
    const tweets = [
      { tweetId: "1", authorHandle: "u", content: "hello" },
    ];
    expect(filterNewTweets(tweets, new Set())).toHaveLength(1);
  });

  it("filters by niche keywords", () => {
    const tweets = [
      { tweetId: "1", authorHandle: "u", content: "AI is changing everything" },
      { tweetId: "2", authorHandle: "u", content: "great weather today" },
    ];
    const result = filterByNiche(tweets, ["ai"]);
    expect(result).toHaveLength(1);
    expect(result[0].tweetId).toBe("1");
  });

  it("case insensitive niche filter", () => {
    const tweets = [
      { tweetId: "1", authorHandle: "u", content: "Machine Learning rocks" },
    ];
    expect(filterByNiche(tweets, ["machine learning"])).toHaveLength(1);
  });
});
