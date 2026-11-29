import { describe, expect, test } from "bun:test";
import { redactDiagnostic } from "@/lib/settings/redact";

/*
 * 诊断详情的脱敏（spec §5.5：诊断详情给工具名、原因码、请求 ID，可复制，已脱敏）。两面都要守：密钥、令牌原文
 * 不出现；工具名、路径、主机名、文件名、请求 ID 原样留着，遮掉它们诊断详情就没用了。
 */

describe("原样保留", () => {
  for (const kept of [
    "工具：gmail_send_email_v2_beta",
    "工具：GOOGLEDRIVE_LIST_FILES_V2",
    "工具：GoogleDriveListFilesV2",
    "GET /api/v1/plugins/shared-use 失败",
    "连不上 foo2.internal.example.com",
    "附件 Q3_2024_financial_report.xlsx",
    "请求 ID：5f3a9c2e7b1d4a6f8e0c2b4d",
    "请求 ID：5F3A9C2E7B1D4A6F8E0C2B4D",
    "请求 ID：0b8c1e54-3f7a-4d2b-9c6e-1a2b3c4d5e6f",
    "请求 ID：req-7f3a 原因码：shared_not_approved",
    "原因码：capability_off",
    "工具：get_api_key、list_tokens",
    "模型：openai/gpt-5.6-terra",
  ]) {
    test(kept, () => {
      expect(redactDiagnostic(kept)).toBe(kept);
    });
  }
});

describe("遮掉", () => {
  const cases: [string, string, string][] = [
    // [写法, 原文里的密钥, 期望的结果]
    [
      'JSON 键值 {"api_key":"abcd1234efgh"}',
      "abcd1234efgh",
      'JSON 键值 {"api_key":"***"}',
    ],
    ["{'access_token': 'zz99yy88'}", "zz99yy88", "{'access_token': '***'}"],
    ['{"password":"hunter two"}', "two", '{"password":"***"}'],
    ["password='hunter two' 之后", "hunter", "password='***' 之后"],
    ["csrf_token=abc123def", "abc123def", "csrf_token=***"],
    ["client_secret: s3cr3tvalue", "s3cr3tvalue", "client_secret: ***"],
    ["x_api_key=k-998877", "k-998877", "x_api_key=***"],
    ["X-Api-Key: 998877aa", "998877aa", "X-Api-Key: ***"],
    ["password=hunter2", "hunter2", "password=***"],
    [
      "Authorization: Bearer sk-live-1234567890abcdefABCDEF",
      "sk-live-1234567890abcdefABCDEF",
      "Authorization: Bearer ***",
    ],
    ["key AKIAIOSFODNN7EXAMPLE here", "AKIAIOSFODNN7EXAMPLE", "key *** here"],
    [
      "github_pat_11ABCDEFG0123456789_abcdefghijklmnop",
      "github_pat_11ABCDEFG0123456789",
      "***",
    ],
    ["ghp_a1B2c3D4e5F6g7H8i9J0", "a1B2c3D4e5F6g7H8i9J0", "***"],
    [
      "令牌 Zq9aB8cD7eF6gH5iJ4kL3mN2oP1qR0sT9uV8wX7y 失效",
      "Zq9aB8cD7eF6gH5iJ4kL3mN2oP1qR0sT9uV8wX7y",
      "令牌 *** 失效",
    ],
    ["wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", "wJalrXUtnFEMI", "***"],
  ];
  for (const [input, secret, expected] of cases) {
    test(input, () => {
      const out = redactDiagnostic(input);
      expect(out).not.toContain(secret);
      expect(out).toBe(expected);
    });
  }
});
