/*
 * 首页起点（settings consolidation §5.7.1、T03）：「开始新对话」下面的三张示例，只显示当前走得通的。点一张只
 * 把交办草稿填进输入框、收件人选成推荐员工，不发送；没有可派发员工时不画示例，只给一行去选模型。
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { agentKeys } from "@/lib/agents/queries";
import type { AgentReadiness } from "@/lib/agents/readiness";
import { authKeys } from "@/lib/auth/queries";
import { channelKeys } from "@/lib/channels/queries";
import { availableStarters, recommendBot, STARTERS } from "@/lib/home/starters";
import { wakerGroupKeys } from "@/lib/waker-groups/queries";
import { Route as HomeRoute } from "@/routes/_authed/_app/index";
import { settleReactWork } from "./settle-react-work";

type Sent = { url: string; method: string };
const sent: Sent[] = [];
let respond: (request: Sent) => Promise<Response> | Response | undefined;
let originalFetch: typeof fetch;
const clients: QueryClient[] = [];
/** `/` mounts the rich-text composer as well, so a find there needs more than the default second. */
const SLOW = { timeout: 5000 };

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost:3010" });
  originalFetch = globalThis.fetch;
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = { url: String(input), method: init?.method ?? "GET" };
      sent.push(request);
      return (
        (await respond(request)) ??
        Response.json({ error: "not served" }, { status: 404 })
      );
    },
    { preconnect: originalFetch.preconnect },
  );
});
beforeEach(() => {
  window.localStorage.clear();
  sent.length = 0;
  respond = () => undefined;
});
afterEach(() => {
  cleanup();
  for (const client of clients) client.clear();
  clients.length = 0;
});
afterAll(async () => {
  await settleReactWork();
  globalThis.fetch = originalFetch;
  GlobalRegistrator.unregister();
});

function agent(id: string, name: string) {
  return {
    id,
    name,
    title: "",
    roleDescription: "",
    avatarSeed: id,
    visibility: "private",
    hidden: false,
    pinned: false,
    mine: true,
    summonKind: null,
    summoned: true,
  };
}

function readiness(
  agentId: string,
  verdict: AgentReadiness["verdict"],
): AgentReadiness {
  return {
    agentId,
    kind: "built_in",
    model: "qwen-max",
    source: "deployment_default",
    deploymentDefault: "qwen-max",
    lastTest: null,
    verdict,
    reason: verdict === "blocked" ? "no_model" : null,
  };
}

function app(key: string) {
  return {
    key,
    displayName: key,
    logo: null,
    provider: "catalogue",
    account: "personal",
    connect: "oauth",
    authScheme: null,
    accountMode: "personal",
    state: "ready",
    unavailable: null,
    accountHolder: "you",
    asksFirst: false,
    granted: true,
  };
}

type Setup = {
  verdicts: Record<string, AgentReadiness["verdict"]>;
  /** 本人已连接的应用。 */
  connected?: string[];
  /** 每位员工拿到的应用。 */
  apps?: Record<string, string[]>;
  /** 读 readiness 时一直不回。 */
  holdReadiness?: boolean;
};

/** 按 `Setup` 回答首页起点读的三种请求。 */
function serve(setup: Setup) {
  respond = ({ url }) => {
    const ready = url.match(/^\/api\/agents\/([^/]+)\/readiness$/);
    if (ready?.[1]) {
      if (setup.holdReadiness) return new Promise<Response>(() => {});
      const id = decodeURIComponent(ready[1]);
      const verdict = setup.verdicts[id];
      return verdict
        ? Response.json(readiness(id, verdict))
        : Response.json({ error: "没有这位员工" }, { status: 404 });
    }
    if (url === "/api/plugins/connections?shared=1")
      return Response.json({
        connections: (setup.connected ?? []).map((serverId) => ({
          serverId,
          scope: "",
          connectedAt: "2026-11-01T00:00:00Z",
        })),
        redirectUri: null,
      });
    const apps = url.match(/^\/api\/plugins\/for\/([^/]+)\/apps$/);
    if (apps?.[1])
      return Response.json({
        apps: (setup.apps?.[decodeURIComponent(apps[1])] ?? []).map(app),
      });
    return undefined;
  };
}

const AGENTS = [
  agent("bot-blocked", "没模型的员工"),
  agent("bot-untested", "小周"),
  agent("bot-ready", "小林"),
];

function renderHome() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  clients.push(queryClient);
  queryClient.setQueryData(authKeys.currentUser(), {
    id: "user",
    email: "user@example.com",
    name: "熊宝用户",
    role: "user",
    onboarding: null,
  });
  queryClient.setQueryData(agentKeys.list(false), AGENTS);
  queryClient.setQueryData(wakerGroupKeys.list(), []);
  queryClient.setQueryData(channelKeys.list(), {
    pages: [{ channels: [], nextCursor: null }],
    pageParams: [""],
  });
  const rootRoute = createRootRoute({ component: () => <Outlet /> });
  const routeTree = rootRoute.addChildren([
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      validateSearch: HomeRoute.options.validateSearch,
      component: HomeRoute.options.component,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/start/$startId",
      component: () => <p>Starting</p>,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/settings/models",
      component: () => null,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/bots",
      component: () => null,
    }),
  ]);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  return { view, router };
}

async function starters(view: ReturnType<typeof renderHome>["view"]) {
  return within(await view.findByRole("region", { name: "示例" }, SLOW));
}

function labels(region: ReturnType<typeof within>) {
  return region
    .getAllByRole("button")
    .map(
      (card: HTMLElement) =>
        card.querySelector("[data-starter-label]")?.textContent,
    );
}

/** 输入框里的各行：编辑器用 `<br>` 换行。 */
function boxLines(box: HTMLElement): string[] {
  return [...box.childNodes]
    .map((node) => (node.nodeName === "BR" ? "\n" : (node.textContent ?? "")))
    .join("")
    .split("\n");
}

const ASK_MODEL = "先给员工选一个能用的模型";

test("有可派发员工时显示三张示例；没连网盘不显示第三张", async () => {
  serve({
    verdicts: {
      "bot-blocked": "blocked",
      "bot-untested": "untested",
      "bot-ready": "ready",
    },
  });
  const first = renderHome();
  expect(labels(await starters(first.view))).toEqual([
    "整理这份附件",
    "在工作区生成清单",
  ]);
  expect(first.view.queryByText(ASK_MODEL)).toBeNull();
  cleanup();

  serve({
    verdicts: {
      "bot-blocked": "blocked",
      "bot-untested": "untested",
      "bot-ready": "ready",
    },
    connected: ["baidu-netdisk"],
    apps: { "bot-ready": ["baidu-netdisk"] },
  });
  const second = renderHome();
  const region = await starters(second.view);
  await waitFor(() =>
    expect(labels(region)).toEqual([
      "整理这份附件",
      "在工作区生成清单",
      "列出我能读取的网盘资料",
    ]),
  );
  // 网盘示例交给拿到网盘应用的那位，不是第一位可派发的。
  expect(
    region.getByRole("button", { name: /列出我能读取的网盘资料/ }).textContent,
  ).toContain("小林");
  expect(
    region.getByRole("button", { name: /整理这份附件/ }).textContent,
  ).toContain("小周");
});

test("没有可派发员工：不显示示例，显示「先给员工选一个能用的模型」并链到 /settings/models#model-status", async () => {
  serve({
    verdicts: {
      "bot-blocked": "blocked",
      "bot-untested": "blocked",
      "bot-ready": "remote",
    },
  });
  const { view } = renderHome();
  const link = await view.findByRole("link", { name: ASK_MODEL }, SLOW);
  expect(link.getAttribute("href")).toBe("/settings/models#model-status");
  expect(view.queryByRole("region", { name: "示例" })).toBeNull();
  expect(view.queryByText("整理这份附件")).toBeNull();
});

test("readiness 还在读时，示例和「先选模型」都不画", async () => {
  serve({ verdicts: {}, holdReadiness: true });
  const { view } = renderHome();
  await view.findByRole("textbox", { name: "消息" }, SLOW);
  await waitFor(() =>
    expect(
      sent.filter((request) => request.url.endsWith("/readiness")),
    ).toHaveLength(AGENTS.length),
  );
  expect(view.queryByRole("region", { name: "示例" })).toBeNull();
  expect(view.queryByText(ASK_MODEL)).toBeNull();
});

test("点「整理这份附件」：草稿开头是员工、资料、预期产物、验收条件四项，收件人是推荐员工，没有发送", async () => {
  serve({
    verdicts: {
      "bot-blocked": "blocked",
      "bot-untested": "untested",
      "bot-ready": "ready",
    },
  });
  const { view, router } = renderHome();
  const region = await starters(view);
  await userEvent.click(region.getByRole("button", { name: /整理这份附件/ }));
  const box = await view.findByRole("textbox", { name: "消息" });
  await waitFor(() => expect(box.textContent).toContain("资料："));
  const lines = boxLines(box);
  expect(lines.slice(0, 4).map((line) => line.split("：")[0])).toEqual([
    "员工",
    "资料",
    "预期产物",
    "验收条件",
  ]);
  expect(lines[0]).toBe("员工：@小周");
  const recipients = [...box.querySelectorAll("[data-chip-trigger='@']")].map(
    (chip) => chip.getAttribute("data-chip-value"),
  );
  expect(recipients).toEqual(["bot-untested"]);
  expect(router.state.location.pathname).toBe("/");
  expect(sent.filter((request) => request.method !== "GET")).toEqual([]);
});

describe("starters", () => {
  const bots = [
    { id: "a", readiness: readiness("a", "blocked"), apps: ["googledrive"] },
    { id: "b", readiness: readiness("b", "remote"), apps: ["google-drive"] },
    { id: "c", readiness: readiness("c", "untested"), apps: [] },
    {
      id: "d",
      readiness: readiness("d", "ready"),
      apps: ["composio-googledrive"],
    },
  ];
  const byId = (id: string) => {
    const starter = STARTERS.find((entry) => entry.id === id);
    if (!starter) throw new Error(id);
    return starter;
  };

  test("推荐员工：第一位可派发的；网盘示例要拿到网盘应用", () => {
    expect(recommendBot(byId("attachment"), bots)).toBe("c");
    expect(recommendBot(byId("workspace-list"), bots)).toBe("c");
    expect(recommendBot(byId("netdisk"), bots)).toBe("d");
    expect(recommendBot(byId("netdisk"), bots.slice(0, 3))).toBeNull();
    expect(recommendBot(byId("attachment"), bots.slice(0, 2))).toBeNull();
  });

  test("没连网盘去掉 netdisk", () => {
    expect(
      availableStarters({ netdiskConnected: false }).map((s) => s.id),
    ).toEqual(["attachment", "workspace-list"]);
    expect(
      availableStarters({ netdiskConnected: true }).map((s) => s.label),
    ).toEqual(["整理这份附件", "在工作区生成清单", "列出我能读取的网盘资料"]);
  });
});
