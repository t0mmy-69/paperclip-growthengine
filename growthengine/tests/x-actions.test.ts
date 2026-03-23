import { describe, it, expect } from "vitest";
import { buildTweetUrl, buildProfileUrl } from "../src/browser/x-actions.js";

describe("X Actions URLs", () => {
  it("builds tweet URL", () => {
    expect(buildTweetUrl("user", "123")).toBe(
      "https://x.com/user/status/123",
    );
  });

  it("builds profile URL", () => {
    expect(buildProfileUrl("user")).toBe("https://x.com/user");
  });

  it("strips @ from handle", () => {
    expect(buildProfileUrl("@user")).toBe("https://x.com/user");
    expect(buildTweetUrl("@user", "456")).toBe(
      "https://x.com/user/status/456",
    );
  });
});
