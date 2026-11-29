/*
 * 诊断详情的脱敏（spec §5.5：诊断详情给工具名、原因码、请求 ID，可复制，已脱敏）。服务器的原话偶尔带着它收到的
 * 请求头或密钥。显示、复制之前都过这里；要截短的原因也是先脱敏再截，否则截断处会留下一段短到认不出来的令牌前半截。
 *
 * 两面都要守：密钥、令牌原文不能出现；工具名、路径、主机名、文件名、请求 ID 要原样留着，遮掉它们诊断详情就没用了。
 * 所以无前缀的长串只遮「像随机生成的」那一种（见 `looksRandom`），不按长度一刀切。
 */

/**
 * 键名：以这些词结尾或就是这些词（`csrf_token`、`client_secret`、`x_api_key`、`X-Api-Key`、`password`）。
 * 前面可以有用 `_`、`-` 连起来的修饰词。
 */
const KEY_NAME =
  "(?:[A-Za-z0-9]+[_-])*(?:token|secret|passw(?:or)?d|pwd|cookie|authorization|credentials?|api[_-]?key|apikey|key)s?";

/**
 * 键 + 分隔符 + 值。键可以带引号（JSON 写法）；值在引号里时整段遮掉（含空格），不在引号里遮到空白或标点为止。
 * 值是「Bearer xxx」时交给前一条规则（它已经遮成 `Bearer ***`）。
 */
const KEY_VALUE = new RegExp(
  `(["']?)\\b(${KEY_NAME})\\b\\1(\\s*[=:]\\s*)(?:"([^"]*)"|'([^']*)'|(?!(?:Bearer|Basic|Token)\\s)(?!\\*\\*\\*)([^\\s"'，。,;&}]+))`,
  "gi",
);

/** 无前缀的候选长串：20 位以上的字母、数字和 base64 的 `+/=`，两边不再接着这些字符。 */
const LONG_RUN = /(?<![A-Za-z0-9+/=])[A-Za-z0-9+/=]{20,}(?![A-Za-z0-9+/=])/g;

/**
 * 这串像不像随机生成的密钥或令牌：
 * - 纯十六进制、短于 40 位的留着：请求 ID、追踪 ID（24、32 位）都是这个样子。40 位以上的十六进制多半是令牌。
 * - 至少两类字符（大写、小写、数字、`+/=`）。
 * - 有小写字母时，小写连续段平均短于 2.5 个字符：驼峰写的标识符（`GoogleDriveListFilesV2`、路径
 *   `/api/v1/plugins/shared`）一段一个词，随机串的大小写和数字交错得密。
 * - 没有小写字母时，数字至少 4 个。
 */
function looksRandom(run: string): boolean {
  if (/^[0-9a-f]+$/i.test(run)) return run.length >= 40;
  const classes = [/[A-Z]/, /[a-z]/, /\d/, /[+/=]/].filter((pattern) =>
    pattern.test(run),
  ).length;
  if (classes < 2) return false;
  const lower = run.match(/[a-z]+/g);
  if (lower) {
    const average = lower.join("").length / lower.length;
    return average < 2.5;
  }
  return (run.match(/\d/g)?.length ?? 0) >= 4;
}

const RULES: ((text: string) => string)[] = [
  // 「Authorization: Bearer xxx」「Bearer xxx」
  (text) => text.replace(/\b(Bearer|Basic|Token)\s+[^\s"'，。,;]+/gi, "$1 ***"),
  (text) =>
    text.replace(
      KEY_VALUE,
      (
        _all,
        quote: string,
        key: string,
        separator: string,
        doubleQuoted,
        singleQuoted,
      ) =>
        `${quote}${key}${quote}${separator}${
          doubleQuoted !== undefined
            ? '"***"'
            : singleQuoted !== undefined
              ? "'***'"
              : "***"
        }`,
    ),
  // 常见的密钥前缀：sk-…、ghp_…、github_pat_…、xoxb-…
  (text) =>
    text.replace(
      /\b(sk|pk|rk|ghp|gho|ghs|ghu|github_pat|xox[abprs])[-_][A-Za-z0-9_-]{8,}/g,
      "***",
    ),
  // AWS 的访问密钥 AKIA…、ASIA…
  (text) => text.replace(/\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, "***"),
  (text) => text.replace(LONG_RUN, (run) => (looksRandom(run) ? "***" : run)),
];

/** 把看起来像密钥、令牌原文的部分换成 `***`。 */
export function redactDiagnostic(text: string): string {
  return RULES.reduce((out, rule) => rule(out), text);
}
