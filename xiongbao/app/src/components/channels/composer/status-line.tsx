import { useQuery } from "@tanstack/react-query";
import { Link, type LinkOptions, linkOptions } from "@tanstack/react-router";
import { useId, useState } from "react";
import {
  APP_STATUS_BASIS,
  mayAct,
  unreadableText,
  useAppStatus,
} from "@/components/settings/app-status-section";
import { runtimeOf } from "@/lib/agents/external";
import type { AgentProfile, ExternalRun } from "@/lib/agents/queries";
import { agentReadinessQueryOptions } from "@/lib/agents/readiness";
import { type AppAccess, botAppsQueryOptions } from "@/lib/app-access/queries";
import { useSettingsAudience } from "@/lib/settings/audience";
import {
  appStatusLine,
  MODEL_SOURCE_LABEL,
  modelStatusLine,
  type StatusLine,
  sourceLabel,
} from "@/lib/settings/status-words";
import { cn } from "@/lib/utils";
import { saveReturnPoint } from "./draft";

/*
 * 发送区状态行（settings consolidation §5.7.3、§16.2）：输入框上方一行，写这条消息发给谁、它在哪儿执行、相关
 * 能力现在能不能用。执行环境只读，后面跟「去员工设置改」。能力是一排状态点，词照 `modelStatusLine` /
 * `appStatusLine`；点开一个才展开它的数据范围、权限和下一步。
 *
 * 从这里离开对话页的每个链接，点之前都先记一个返回点（`saveReturnPoint`），输入框卸载时把草稿和附件存下，
 * 连接页和应用页顶部给「回到原来的对话」。
 */

/** 员工在哪儿执行（§5.7.3 的三种说法）。 */
export type ExecutionPlace = "员工云端工作区" | "已配对电脑" | "仅对话";

/**
 * 外部员工看它跑在云电脑还是招聘人配对的电脑上；在熊宝里跑的员工用自己的云端工作区；按地址接入的员工在别人
 * 的服务上跑，熊宝只和它对话，不给它电脑。
 */
export function executionPlaceOf(
  agent: Pick<AgentProfile, "builtIn" | "external">,
): ExecutionPlace {
  if (agent.external)
    // 只有招聘人读得到 `runtime`；别人读到的只有是哪一家，按配对的电脑说。
    return runtimeOf(agent.external as Pick<ExternalRun, "runtime">) === "cloud"
      ? "员工云端工作区"
      : "已配对电脑";
  return agent.builtIn ? "员工云端工作区" : "仅对话";
}

/** 一个状态点：模型，或者一个应用。 */
type Capability = {
  id: string;
  label: string;
  line: StatusLine;
  /** 点上和展开后写的那句。 */
  text: string;
  /** 用谁的账号、能看到什么。 */
  range?: string;
  /** 只读还是会改动。 */
  permission?: string;
  /** 下一步没有地址时补的去处（申请管理员授权去员工的「技能与应用」页，那里有申请的按钮）。 */
  fallbackTo?: LinkOptions;
};

const TONE_ORDER: Record<StatusLine["tone"], number> = {
  blocked: 0,
  warn: 1,
  unknown: 2,
  ok: 3,
};

const TONE_DOT: Record<StatusLine["tone"], string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  blocked: "bg-destructive",
  unknown: "bg-muted-foreground/50",
};

/** 员工用谁的账号调这个应用。 */
function rangeOf(held: AppAccess | undefined): string | undefined {
  if (!held) return undefined;
  if (held.account === "shared") return "用团队账号。";
  if (held.accountHolder === "owner") return "用它主人的账号。";
  if (held.account === "personal")
    return "用你的账号，只能看到你能看到的内容。";
  return undefined;
}

export function ComposerStatusLine({
  agent,
  channelId,
}: {
  agent: AgentProfile;
  channelId: string;
}) {
  const audience = useSettingsAudience();
  const readiness = useQuery(agentReadinessQueryOptions(agent.id));
  const apps = useQuery(botAppsQueryOptions(agent.id));
  const status = useAppStatus([agent]);
  const [open, setOpen] = useState<string | null>(null);
  const panelId = useId();
  const leave = () => saveReturnPoint(channelId);

  const capabilities: Capability[] = [];
  if (readiness.error) {
    const line = appStatusLine(
      { kind: "unreadable", reason: "这位员工现在能不能派活" },
      { isAdmin: mayAct(audience) },
    );
    capabilities.push({
      id: "model",
      label: "模型",
      line,
      text: unreadableText(line),
    });
  } else if (readiness.data && readiness.data.verdict !== "remote") {
    const r = readiness.data;
    const line = modelStatusLine(r, {
      isAdmin: audience.isAdmin,
      edition: audience.edition,
      modelLabel: r.model ?? MODEL_SOURCE_LABEL.deployment_default,
      sourceLabel: sourceLabel(r.source, r.deploymentDefault),
    });
    capabilities.push({ id: "model", label: "模型", line, text: line.text });
  }
  if (!status.waiting) {
    for (const row of status.rows) {
      const entry = row.entries[0];
      if (!entry) continue;
      const line = appStatusLine(entry.input, { isAdmin: mayAct(audience) });
      const held = apps.data?.find((app) => app.key === row.id);
      const range = rangeOf(held);
      capabilities.push({
        id: `app:${row.id}`,
        label: row.title,
        line,
        text:
          entry.input.kind === "unreadable" ? unreadableText(line) : line.text,
        ...(range ? { range } : {}),
        ...(entry.input.kind === "granted"
          ? {
              permission: entry.input.writes
                ? "可以读取，也能改动内容。"
                : "只能读取，不会改动内容。",
            }
          : {}),
        ...(entry.input.kind === "not_granted"
          ? {
              fallbackTo: linkOptions({
                to: "/bots/$agentId/access",
                params: { agentId: agent.id },
              }),
            }
          : {}),
      });
    }
    const failure = status.failures[0];
    if (failure)
      capabilities.push({
        id: "apps-unread",
        label: "应用",
        line: { tone: "unknown", text: failure.text, next: null },
        text: failure.text,
      });
  }
  // 卡住的排前面，能用的排后面；同样的保持原来的先后（模型在前）。
  capabilities.sort(
    (left, right) => TONE_ORDER[left.line.tone] - TONE_ORDER[right.line.tone],
  );
  const shown = capabilities.find((capability) => capability.id === open);

  return (
    <div
      className="min-w-0 pb-2 text-muted-foreground text-xs"
      data-slot="composer-status"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className="min-w-0 break-words">
          发给<span className="text-foreground">{agent.name}</span>
        </span>
        <span aria-hidden>·</span>
        <span data-slot="composer-place">{executionPlaceOf(agent)}</span>
        {agent.canManage ? (
          <Link
            className="underline underline-offset-2 hover:text-foreground"
            onClick={leave}
            params={{ agentId: agent.id }}
            to="/bots/$agentId/setup"
          >
            去员工设置改
          </Link>
        ) : null}
        {capabilities.length > 0 ? <span aria-hidden>·</span> : null}
        {capabilities.map((capability) => (
          <button
            aria-controls={open === capability.id ? panelId : undefined}
            aria-expanded={open === capability.id}
            aria-label={`${capability.label}：${capability.text}`}
            className={cn(
              "inline-flex max-w-full items-center gap-1 rounded-full px-1.5 py-0.5 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              open === capability.id ? "bg-muted text-foreground" : null,
            )}
            data-capability={capability.id}
            data-tone={capability.line.tone}
            key={capability.id}
            onClick={() =>
              setOpen((current) =>
                current === capability.id ? null : capability.id,
              )
            }
            title={capability.text}
            type="button"
          >
            <span
              aria-hidden
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                TONE_DOT[capability.line.tone],
              )}
            />
            <span className="truncate">{capability.label}</span>
          </button>
        ))}
      </div>
      {shown ? (
        <div
          className="mt-1.5 space-y-0.5 rounded-lg border border-border bg-card px-3 py-2"
          data-slot="composer-status-detail"
          id={panelId}
        >
          <p
            className={cn(
              "break-words",
              shown.line.tone === "blocked"
                ? "text-destructive"
                : "text-foreground",
            )}
          >
            {shown.text}
            {shown.line.detail && !shown.text.endsWith(shown.line.detail)
              ? ` · ${shown.line.detail}`
              : null}
          </p>
          {shown.range ? <p>数据范围：{shown.range}</p> : null}
          {shown.permission ? <p>权限：{shown.permission}</p> : null}
          <Steps capability={shown} onLeave={leave} />
          {shown.id.startsWith("app:") ? <p>{APP_STATUS_BASIS}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/** 下一步：有地址的是链接（点之前记返回点），没地址的是一句话；要在这里按的（重测）不画。 */
function Steps({
  capability,
  onLeave,
}: {
  capability: Capability;
  onLeave: () => void;
}) {
  const steps = [capability.line.next, capability.line.alt].filter(
    (step): step is NonNullable<StatusLine["next"]> =>
      Boolean(step) && !(step && "action" in step && step.action),
  );
  if (steps.length === 0) return null;
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-0.5">
      {steps.map((step) => {
        const to = step.to ?? capability.fallbackTo;
        return to ? (
          <Link
            {...to}
            className="text-foreground underline underline-offset-2"
            key={step.label}
            onClick={onLeave}
          >
            {step.label}
          </Link>
        ) : (
          <span key={step.label}>{step.label}</span>
        );
      })}
    </p>
  );
}
