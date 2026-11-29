import type { AgentReadiness } from "@/lib/agents/readiness";
import type { AppAccess } from "@/lib/app-access/queries";
import type { PluginServer } from "@/lib/plugins/queries";
import type { AppStatusInput } from "@/lib/settings/status-words";
import type { SharedUseRead } from "./shared-use";

/*
 * 应用的有效状态（spec §5.3.4 `#app-status`、§5.5 第二张表）：每个应用一行，按员工写能不能用。判定在前端用现有
 * 读取拼，所以页面上每行标「据当前设置判断」，运行时以服务器结果为准（§5.5「数据从哪来」）。
 *
 * 判定顺序照服务器运行入口：先看有没有（员工持有没有），再看连不连得上（账号），再看准不准用（团队规则、团队
 * 账号的批准），最后看在哪儿跑（电脑在不在线）。原因词一律交给 `appStatusLine`，这里只决定是哪一种。
 */

/** 一位员工的几份读取。`apps` 为 null：读不到这位员工持有哪些应用。 */
export type BotAppFacts = {
  bot: { id: string; name: string };
  apps: AppAccess[] | null;
  /** 读不到时为 null；它只用来看电脑在不在线、能力开关有没有关。 */
  readiness: AgentReadiness | null;
  /** 只在员工持有团队账号的应用时读；没读、还在读为 null。 */
  sharedUse: SharedUseRead | null;
};

export type AppStatusEntry = {
  /** null：这一条说的是应用本身（你的账号），不分员工。 */
  bot: { id: string; name: string } | null;
  input: AppStatusInput;
  /** 诊断详情的原文（显示前再脱敏）：员工、原因码、工具名、读取出错的原因。 */
  diagnostics: string[];
};

export type AppStatusRow = {
  /** 服务器行 id（`team:notion`），也是员工持有的应用和你的连接共同的名字。 */
  id: string;
  /** 应用页 `/settings/connections/apps/$key` 的 key。 */
  pageKey: string;
  title: string;
  entries: AppStatusEntry[];
};

const READ_FAILED = "读不到这位员工用团队账号的情况";

function pageKeyOf(id: string, server: PluginServer | undefined): string {
  const ref = server?.tools?.[0]?.ref;
  const slash = ref?.indexOf("/") ?? -1;
  if (ref && slash > 0) return ref.slice(0, slash);
  return id.startsWith("team:") ? id.slice(5) : id;
}

/** 这位员工在这个应用上拿到的工具，和其中有没有会改动东西的。读不到工具时按会改动算（宁可说宽）。 */
function toolsOf(server: PluginServer | undefined, botId: string) {
  const tools = (server?.tools ?? []).filter((tool) =>
    tool.grantedTo.includes(botId),
  );
  return {
    names: tools.map((tool) => tool.name),
    writes: tools.length === 0 || tools.some((tool) => tool.effect === "write"),
  };
}

function entryFor(
  facts: BotAppFacts,
  held: AppAccess,
  server: PluginServer | undefined,
  ctx: { isAdmin: boolean; edition: "team" | "personal" },
): AppStatusEntry {
  const app = held.displayName;
  const tools = toolsOf(server, facts.bot.id);
  const shared = held.account === "shared" ? facts.sharedUse : null;
  const diagnostics = [
    `员工：${facts.bot.name}`,
    `原因码：${held.state}`,
    ...(tools.names.length ? [`工具：${tools.names.join("、")}`] : []),
    ...(shared?.kind === "error"
      ? [`团队账号的使用记录：${shared.reason}`]
      : shared?.kind === "identity_mismatch"
        ? ["团队账号的使用记录：身份不符，只有员工的主人和管理员看得到"]
        : []),
  ];
  const perBot = (input: AppStatusInput, more: string[] = []) => ({
    bot: facts.bot,
    input,
    diagnostics: [...diagnostics, ...more],
  });
  const appLevel = (input: AppStatusInput) => ({
    bot: null,
    input,
    diagnostics,
  });

  // 连不连得上：你的账号、团队账号、应用本身没打开。
  switch (held.state) {
    case "not_connected":
    case "reconnect":
      // 别人的 Team Bot 用的是它主人的账号，只有主人能连。
      return appLevel({
        kind: "not_connected",
        app,
        canConnect: held.accountHolder !== "owner",
      });
    case "shared_not_connected":
    case "disabled":
      return appLevel({ kind: "not_connected", app, canConnect: ctx.isAdmin });
    case "not_granted":
    case "owner_grantable":
      // 个人版每位员工都有每个连上的应用，没有「授予」这一步。
      return ctx.edition === "personal"
        ? appLevel({ kind: "not_connected", app, canConnect: true })
        : perBot({ kind: "not_granted", app, bot: facts.bot.name });
    case "shared_not_approved":
      return perBot({ kind: "blocked_by_rule" });
  }

  // 准不准用：能力开关（服务器 readiness 的 capability_off）、团队账号的批准。
  const readiness = facts.readiness;
  const blocked = readiness?.verdict === "blocked" ? readiness.reason : null;
  const readinessCode = blocked ? [`原因码：${blocked}`] : [];
  if (blocked === "capability_off")
    return perBot({ kind: "blocked_by_rule" }, readinessCode);
  // 团队账号：读不到记录就说读不到，不当成没授予，也不当成能用（§5.5 末）；身份不符时照服务器的状态说。
  if (shared?.kind === "error")
    return perBot({ kind: "unreadable", reason: READ_FAILED });
  if (shared?.kind === "ok") {
    const record = shared.grants.apps.find((one) => one.serverId === held.key);
    if (record && !record.covered)
      return perBot({ kind: "blocked_by_rule" }, [
        "原因码：shared_use_not_covered",
      ]);
  }

  // 在哪儿跑：它要用的电脑不在线。
  if (blocked === "device_offline" || blocked === "remote_offline")
    return perBot(
      { kind: "needs_device", bot: { id: facts.bot.id } },
      readinessCode,
    );

  return perBot({ kind: "granted", app, writes: tools.writes });
}

/**
 * 每个应用一行：你自己连上的应用，加上任何一位员工持有的应用，按名字排。一行里每位员工一条；说应用本身的那条
 * （你的账号没连上）只写一次。团队版里，你连上了而员工没持有的应用，写「<员工>还不能用<应用>」（§5.5：按员工写，
 * 不写总数）。
 */
export function appStatusRows(input: {
  bots: BotAppFacts[];
  /** 你自己连上的应用（服务器行 id），不含团队账号。 */
  connected: string[];
  servers: PluginServer[];
  isAdmin: boolean;
  edition: "team" | "personal";
}): AppStatusRow[] {
  const servers = new Map(input.servers.map((server) => [server.id, server]));
  const connected = new Set(input.connected);
  const titles = new Map<string, string>();
  for (const id of connected) titles.set(id, servers.get(id)?.title ?? id);
  for (const facts of input.bots)
    for (const held of facts.apps ?? []) titles.set(held.key, held.displayName);

  const rows: AppStatusRow[] = [];
  for (const [id, title] of titles) {
    const server = servers.get(id);
    const entries: AppStatusEntry[] = [];
    let appLevel: AppStatusEntry | null = null;
    for (const facts of input.bots) {
      if (!facts.apps) continue;
      const held = facts.apps.find((app) => app.key === id);
      if (!held) {
        if (connected.has(id) && input.edition === "team")
          entries.push({
            bot: facts.bot,
            input: { kind: "not_granted", app: title, bot: facts.bot.name },
            diagnostics: [`员工：${facts.bot.name}`, "原因码：not_held"],
          });
        continue;
      }
      const entry = entryFor(facts, held, server, input);
      if (entry.bot === null) {
        // 说应用本身的那条只写一次；后面几位员工的诊断并进同一条。
        if (appLevel) appLevel.diagnostics.push(...entry.diagnostics);
        else {
          appLevel = { ...entry, diagnostics: [...entry.diagnostics] };
          entries.unshift(appLevel);
        }
        continue;
      }
      entries.push(entry);
    }
    if (entries.length > 0)
      rows.push({ id, pageKey: pageKeyOf(id, server), title, entries });
  }
  return rows.sort((left, right) =>
    left.title.localeCompare(right.title, "zh"),
  );
}
