import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMcpApiKey, mcpApiKeyMatches } from "../lib/mcp/auth";

beforeEach(() => {
  vi.unstubAllEnvs();
});

describe("mcpApiKeyMatches", () => {
  it("accepts the configured bearer token", () => {
    vi.stubEnv("MCP_API_KEY", "test-mcp-key");
    expect(getMcpApiKey()).toBe("test-mcp-key");
    expect(mcpApiKeyMatches("test-mcp-key")).toBe(true);
    expect(mcpApiKeyMatches("wrong-key")).toBe(false);
    expect(mcpApiKeyMatches(undefined)).toBe(false);
  });

  it("rejects every token when the key is missing", () => {
    vi.stubEnv("MCP_API_KEY", "");
    expect(getMcpApiKey()).toBeNull();
    expect(mcpApiKeyMatches("anything")).toBe(false);
  });
});
