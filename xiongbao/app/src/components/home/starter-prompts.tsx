import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { chip, type Segment, text } from "prompt-area/helpers";
import {
  AGENT_TRIGGER,
  type AgentOption,
} from "@/components/channels/composer";
import { agentReadinessQueryOptions } from "@/lib/agents/readiness";
import { botAppsQueryOptions } from "@/lib/app-access/queries";
import {
  availableStarters,
  isDispatchable,
  isNetdiskApp,
  recommendBot,
  type Starter,
} from "@/lib/home/starters";
import {
  connectionsQueryOptions,
  personalConnections,
} from "@/lib/plugins/queries";

type Recipient = Pick<AgentOption, "id" | "name">;

/**
 * 一张示例填进输入框的样子：草稿原样，「员工：」后面放推荐员工的 `@`，和人自己用 `@` 选出来的一样。
 */
export function starterSegments(
  starter: Starter,
  recipient: Recipient,
): Segment[] {
  const firstBreak = starter.draft.indexOf("\n");
  const head =
    firstBreak < 0 ? starter.draft : starter.draft.slice(0, firstBreak);
  const rest = firstBreak < 0 ? "" : starter.draft.slice(firstBreak);
  return [
    text(head),
    chip({
      trigger: AGENT_TRIGGER,
      value: recipient.id,
      displayText: recipient.name,
    }),
    ...(rest ? [text(rest)] : []),
  ];
}

type Plan =
  /** 还在读，或没有员工：什么都不画，读完后不会先画一样再撤掉。 */
  | { kind: "nothing" }
  | { kind: "no-bot" }
  | { kind: "starters"; starters: { starter: Starter; bot: Recipient }[] };

/**
 * 读每位员工的 readiness、本人的连接，网盘已连接时再读可派发员工拿到的应用；都读完才给答案。读不到的员工按
 * 不可派发算，读不到连接按没连网盘算。
 */
function useStarterPlan(agents: readonly AgentOption[]): Plan {
  const readiness = useQueries({
    queries: agents.map((agent) => agentReadinessQueryOptions(agent.id)),
  });
  const connections = useQuery({
    ...connectionsQueryOptions(),
    enabled: agents.length > 0,
  });
  const netdiskConnected = personalConnections(
    connections.data?.connections ?? [],
  ).some((row) => isNetdiskApp(row.serverId));
  const dispatchable = agents.flatMap((agent, index) => {
    const verdict = readiness[index]?.data;
    return verdict && isDispatchable(verdict)
      ? [{ agent, readiness: verdict }]
      : [];
  });
  const apps = useQueries({
    queries: dispatchable.map(({ agent }) => ({
      ...botAppsQueryOptions(agent.id),
      enabled: netdiskConnected,
    })),
  });

  if (agents.length === 0) return { kind: "nothing" };
  if (
    readiness.some((query) => query.isPending) ||
    connections.isPending ||
    (netdiskConnected && apps.some((query) => query.isPending))
  )
    return { kind: "nothing" };
  if (dispatchable.length === 0) return { kind: "no-bot" };

  const bots = dispatchable.map(({ agent, readiness }, index) => ({
    id: agent.id,
    readiness,
    // 拿到、此刻用得上的应用。
    apps: (apps[index]?.data ?? [])
      .filter((app) => app.granted && app.state === "ready")
      .map((app) => app.key),
  }));
  const starters = availableStarters({ netdiskConnected }).flatMap(
    (starter) => {
      const id = recommendBot(starter, bots);
      const bot = id ? agents.find((agent) => agent.id === id) : undefined;
      return bot ? [{ starter, bot }] : [];
    },
  );
  return { kind: "starters", starters };
}

/**
 * 首页起点（settings consolidation §5.7.1、T03）：「开始新对话」下面的示例，只画当前走得通的。点一张只把草稿
 * 交给 `onPick` 填进输入框，不发送。没有可派发的员工时只画一行，去给员工选模型。
 */
export function StarterPrompts({
  agents,
  disabled = false,
  onPick,
}: {
  /** 首页 `@` 能选的员工，按它的顺序推荐。 */
  agents: readonly AgentOption[];
  disabled?: boolean;
  onPick: (draft: Segment[]) => void;
}) {
  const plan = useStarterPlan(agents);
  if (agents.length === 0) return null;
  return (
    /*
     * 桌面上首页一栏竖直居中，这块读完才定下画什么；先按一排示例的高度占住位置，输入框不会在读完时往上跳。
     * 手机上一栏从顶上排，不占。
     */
    <div className="mt-5 w-full max-w-2xl md:min-h-[86px]">
      {plan.kind === "no-bot" ? (
        <p className="text-center text-[13px]">
          <Link
            className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
            hash="model-status"
            to="/settings/models"
          >
            先给员工选一个能用的模型
          </Link>
        </p>
      ) : plan.kind === "starters" && plan.starters.length > 0 ? (
        <Starters
          disabled={disabled}
          onPick={onPick}
          starters={plan.starters}
        />
      ) : null}
    </div>
  );
}

function Starters({
  starters,
  disabled,
  onPick,
}: {
  starters: { starter: Starter; bot: Recipient }[];
  disabled: boolean;
  onPick: (draft: Segment[]) => void;
}) {
  return (
    <section aria-label="示例">
      <p className="text-[12px] text-faint text-center">
        选一个示例填进输入框，改好再发送。
      </p>
      <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {starters.map(({ starter, bot }) => (
          <li className="min-w-0" key={starter.id}>
            <button
              className="flex h-full w-full flex-col items-start gap-0.5 rounded-[12px] border border-border bg-card px-3 py-2.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-50"
              disabled={disabled}
              onClick={() => onPick(starterSegments(starter, bot))}
              type="button"
            >
              <span
                className="font-medium text-[13px] text-foreground"
                data-starter-label
              >
                {starter.label}
              </span>
              <span className="w-full truncate text-[12px] text-muted-foreground">
                交给{bot.name}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
