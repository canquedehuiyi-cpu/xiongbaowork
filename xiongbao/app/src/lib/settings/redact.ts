/*
 * 诊断详情的脱敏（spec §5.5「已脱敏」）：服务器的原话偶尔带着它收到的请求头或密钥。显示、复制之前都过这里；
 * 要截短的原因也是先脱敏再截，否则截断处会留下一段短到认不出来的令牌前半截。
 */

const KEY_NAMES =
  "api[_-]?key|apikey|access[_-]?key|secret[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|client[_-]?secret|token|secret|password|passwd|cookie|authorization";

const SECRET_PATTERNS: [RegExp, string][] = [
  // 「Authorization: Bearer xxx」「Bearer xxx」
  [/\b(Bearer|Basic|Token)\s+[^\s"'，。,;]+/gi, "$1 ***"],
  // 「api_key=xxx」「token: xxx」，以及 JSON 和引号写法 `"api_key":"xxx"`、`'token': 'xxx'`
  [
    new RegExp(
      `(["']?\\b(?:${KEY_NAMES})["']?\\s*[=:]\\s*["']?)(?!(?:Bearer|Basic|Token)\\s)(?!\\*\\*\\*)[^\\s"'，。,;&}]+`,
      "gi",
    ),
    "$1***",
  ],
  // 常见的密钥前缀：sk-…、ghp_…、xoxb-…；AWS 的访问密钥 AKIA…
  [
    /\b(sk|pk|rk|ghp|gho|ghs|github_pat|xox[abprs])[-_][A-Za-z0-9_-]{8,}/g,
    "***",
  ],
  [/\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, "***"],
  // 无前缀、同时有字母和数字、20 位以上的一串：多半是密钥或令牌原文。工具名没有数字，请求 ID 带连字符分段，
  // 都不会被误伤。
  [
    /\b(?=[A-Za-z0-9+/=_.]*\d)(?=[A-Za-z0-9+/=_.]*[A-Za-z])[A-Za-z0-9+/=_.]{20,}/g,
    "***",
  ],
];

/** 把看起来像密钥、令牌原文的部分换成 `***`。 */
export function redactDiagnostic(text: string): string {
  return SECRET_PATTERNS.reduce(
    (out, [pattern, replacement]) => out.replace(pattern, replacement),
    text,
  );
}
