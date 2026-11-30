import { describe, expect, test } from "bun:test";
import { OLD_ENV_PREFIX } from "../../scripts/brand/guard/words";
import { envName } from "../../shared/env-name";
import { loadConfig } from "../src/config";

const environment = {
  DATABASE_URL: "postgres://xiongbao:xiongbao@127.0.0.1:5432/xiongbao",
  KEY_ENCRYPTION_KEY: "b3BlbmJvdC1wcm9kdWN0aW9uLXRlc3Qta2V5LTMyMzI=",
  XIONGBAO_SINGLE_USER: "true",
};

function refusal(overrides: Record<string, string>): string {
  try {
    loadConfig({ ...environment, ...overrides });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("loadConfig accepted a value it should have refused");
}

describe("envName", () => {
  test("puts the XIONGBAO_ prefix on a suffix", () => {
    expect(envName("PUBLIC_URL")).toBe("XIONGBAO_PUBLIC_URL");
  });

  test("a start-up refusal for a bad value names the setting by its name", () => {
    const message = refusal({ XIONGBAO_BROKER_PROVIDER: "not-a-provider" });
    expect(message).toContain("XIONGBAO_BROKER_PROVIDER");
    expect(message).not.toContain(OLD_ENV_PREFIX);
  });
});
