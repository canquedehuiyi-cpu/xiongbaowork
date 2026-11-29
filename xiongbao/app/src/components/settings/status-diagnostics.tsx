import { useState } from "react";
import { Button } from "@/components/ui/button";

/*
 * 有效状态每行可展开的「诊断详情」（spec §5.5）：员工、原因码、工具名、读取出错的原因和请求 ID，可复制。
 * 只给团队版管理员和个人版（调用方用 `showsToAdminOrPersonal` 判断），日常用户只看见能做的那一步。
 *
 * 显示和复制的都是脱敏后的文字：服务器的原话偶尔带着它收到的请求头或密钥。
 */

const SECRET_PATTERNS: [RegExp, string][] = [
  // 「Authorization: Bearer xxx」「Bearer xxx」
  [/\b(Bearer|Basic|Token)\s+[^\s"'，。,;]+/gi, "$1 ***"],
  // 「api_key=xxx」「token: xxx」「password=xxx」
  [
    /\b(api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password|passwd|cookie)(\s*[=:]\s*)[^\s"'，。,;&]+/gi,
    "$1$2***",
  ],
  // 常见的密钥前缀：sk-…、ghp_…、xoxb-…
  [/\b(sk|pk|rk|ghp|gho|ghs|xox[abprs])[-_][A-Za-z0-9_-]{8,}/g, "***"],
  // 又长又同时有字母和数字的一串：多半是密钥或令牌原文。
  [
    /\b(?=[A-Za-z0-9+/=_]*\d)(?=[A-Za-z0-9+/=_]*[A-Za-z])[A-Za-z0-9+/=_]{32,}/g,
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

export function StatusDiagnostics({ lines }: { lines: string[] }) {
  const [copied, setCopied] = useState(false);
  if (lines.length === 0) return null;
  const shown = lines.map(redactDiagnostic);
  const copy = () => {
    void navigator.clipboard
      ?.writeText(shown.join("\n"))
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };
  return (
    <details className="relative z-10 mt-1 text-muted-foreground text-xs">
      <summary className="cursor-pointer select-none">诊断详情</summary>
      <div className="mt-1 flex items-start gap-2">
        <ul className="min-w-0 flex-1 space-y-0.5 break-all">
          {shown.map((line, index) => (
            // 同一行可能重复出现（两位员工同一个原因码），用位置区分。
            // biome-ignore lint/suspicious/noArrayIndexKey: 只读的一列文字，顺序不变。
            <li key={index}>{line}</li>
          ))}
        </ul>
        <Button onClick={copy} size="xs" type="button" variant="outline">
          {copied ? "已复制" : "复制"}
        </Button>
      </div>
    </details>
  );
}
