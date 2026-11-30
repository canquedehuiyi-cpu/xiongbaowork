import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateAgentDialog } from "@/components/agents/create-agent-dialog";
import type { AgentProfile } from "@/lib/agents/queries";
import type { AgentReadiness } from "@/lib/agents/readiness";
import { authKeys } from "@/lib/auth/queries";
import { deploymentKeys } from "@/lib/deployment/queries";
import { settleReactWork } from "./settle-react-work";

/**
 * 建员工对话框（settings consolidation §5.7.2、T04）：名字和谁能看到它在第一步最上面；角色由模板预填，
 * 选了模板直接往下走不报必填；运行位置用任务语言「自己的云端工作区」「连接的电脑」，取值不变；建好以后
 * 留在成功页，主按钮「选模型并开始对话」去员工设置，分开写「已选模型」和「运行检查」（readiness 的词）。
 *
 * 写法同 `create-agent-from-template.test.tsx`：打桩的 `fetch` 记下每次写入，真对话框放在只有一条路由的
 * 路由器里。
 */

beforeAll(() => GlobalRegistrator.register());
afterEach(cleanup);
afterAll(async () => {
  await settleReactWork();
  GlobalRegistrator.unregister();
});

const originalFetch = globalThis.fetch;
let writes: { request: string; body: Record<string, unknown> }[] = [];
/** `GET /api/agents/agent_new/readiness` 的回答；null 表示读失败（500）。 */
let readiness: AgentReadiness | null = null;

const OWN = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "后端工程师",
  profile: {
    identity: {
      title: "后端工程师",
      roleDescription: "按需求写实现、跑测试。",
    },
    persona: { tone: "", principles: "", habits: "" },
    bible: "",
  },
  version: 1,
  updatedAt: "2026-11-04T00:00:00.000Z",
  official: false,
};
/** 自己存的模板，没写角色说明。 */
const BARE = {
  ...OWN,
  id: "33333333-3333-4333-8333-333333333333",
  name: "值班助理",
  profile: {
    ...OWN.profile,
    identity: { title: "", roleDescription: "" },
  },
};

const CREATED: AgentProfile = {
  id: "agent_new",
  name: "小后",
  title: "后端工程师",
  roleDescription: "按需求写实现、跑测试。",
  avatarSeed: "agent_new",
  visibility: "private",
  endpoint: null,
  builtIn: true,
  modelRef: null,
  persona: null,
  hasAuth: false,
  hasCallbackToken: false,
  hidden: false,
  pinned: false,
  systemOwned: false,
  canManage: true,
  mine: true,
  isolated: false,
  isolationActive: false,
  isolationOffReason: null,
};

const NO_MODEL: AgentReadiness = {
  agentId: "agent_new",
  kind: "built_in",
  model: null,
  source: "conversation",
  deploymentDefault: null,
  lastTest: null,
  verdict: "blocked",
  reason: "no_model",
};

beforeEach(() => {
  writes = [];
  readiness = NO_MODEL;
  globalThis.fetch = Object.assign(
    async (
      path: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ) => {
      const method = init?.method ?? "GET";
      if (method !== "GET") {
        writes.push({
          request: `${method} ${path}`,
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
        });
      }
      if (path === "/api/agents/capabilities") {
        return Response.json({
          capabilities: { builtInAvailable: true, isolationAvailable: true },
        });
      }
      if (path === "/api/admin/enterprise/me") {
        return Response.json({ capabilities: { isolatedComputers: true } });
      }
      if (path === "/api/role-templates") {
        return Response.json({ templates: [OWN, BARE], official: [] });
      }
      if (path === "/api/agents" && method === "POST") {
        return Response.json({ agent: CREATED }, { status: 201 });
      }
      if (path === "/api/agents/agent_new/readiness") {
        return readiness
          ? Response.json(readiness)
          : Response.json({ error: "出错了" }, { status: 500 });
      }
      return new Response(null, { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function draw(
  options: { role?: "admin" | "user"; onCreated?: (id: string) => void } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(deploymentKeys.capabilities(), { edition: "team" });
  queryClient.setQueryData(authKeys.currentUser(), {
    id: "owner",
    email: "owner@example.test",
    role: options.role ?? "user",
  });
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: createRootRoute({
      component: () => (
        <CreateAgentDialog
          onClose={() => {}}
          onCreated={options.onCreated ?? (() => {})}
          open
        />
      ),
    }),
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

type View = ReturnType<typeof draw>;

/** 第一步写名字，第二步选模板，到第三步选「自己的云端工作区」。 */
async function toWhereItWorks(view: View) {
  const user = userEvent.setup({ document: view.container.ownerDocument });
  await user.type(await view.findByLabelText("名字"), "小后");
  await user.click(view.getByRole("button", { name: "下一步" }));
  await view.findByText("第 2 步，共 3 步");
  await user.selectOptions(await view.findByLabelText("从模板开始"), OWN.id);
  await user.click(view.getByRole("button", { name: "下一步" }));
  await view.findByText("第 3 步，共 3 步");
  return user;
}

async function create(view: View) {
  const user = await toWhereItWorks(view);
  await user.click(view.getByRole("radio", { name: /自己的云端工作区/ }));
  await user.click(view.getByRole("button", { name: "创建员工" }));
  await settle();
  return user;
}

/** 成功页一行的全部文字：行名所在的那一行。 */
function row(view: View, title: string): string {
  const cell = view.getByText(title);
  const item = cell.closest('[data-slot="item"]');
  if (!item) throw new Error(`no row for ${title}`);
  return item.textContent ?? "";
}

test("名字和谁能看到它在第一步最上面，角色在第二步", async () => {
  const view = draw();
  const name = await view.findByLabelText("名字");
  expect(view.getByText("第 1 步，共 3 步")).toBeTruthy();
  const choices = view.getAllByRole("radio");
  expect(choices.map((choice) => choice.getAttribute("value"))).toEqual([
    "private",
    "public",
  ]);
  // 名字在前，可见范围紧跟着。
  expect(
    name.compareDocumentPosition(choices[0] as Node) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(view.queryByLabelText("角色")).toBeNull();
  expect(view.queryByLabelText("从模板开始")).toBeNull();
});

test("选了模板，角色说明已预填，直接提交不报必填", async () => {
  const view = draw();
  const user = userEvent.setup({ document: view.container.ownerDocument });
  await user.type(await view.findByLabelText("名字"), "小后");
  await user.click(view.getByRole("button", { name: "下一步" }));
  await view.findByText("第 2 步，共 3 步");

  // 模板里没写角色说明，也给填上，不留空。
  await user.selectOptions(await view.findByLabelText("从模板开始"), BARE.id);
  expect(
    (view.getByLabelText("角色") as HTMLTextAreaElement).value.trim(),
  ).not.toBe("");

  await user.selectOptions(view.getByLabelText("从模板开始"), OWN.id);
  expect((view.getByLabelText("角色") as HTMLTextAreaElement).value).toBe(
    "按需求写实现、跑测试。",
  );
  await user.click(view.getByRole("button", { name: "下一步" }));
  expect(await view.findByText("第 3 步，共 3 步")).toBeTruthy();
  expect(view.queryByText("角色说明为必填项。")).toBeNull();

  await user.click(view.getByRole("radio", { name: /自己的云端工作区/ }));
  await user.click(view.getByRole("button", { name: "创建员工" }));
  await settle();
  expect(writes.map((write) => write.request)).toEqual(["POST /api/agents"]);
  expect(writes[0]?.body).toMatchObject({
    name: "小后",
    roleDescription: "按需求写实现、跑测试。",
    visibility: "private",
    roleTemplate: { id: OWN.id, version: 1 },
  });
});

test("运行位置写「自己的云端工作区」「连接的电脑」", async () => {
  const view = draw();
  const body = view.container.ownerDocument.body;
  await view.findByLabelText("名字");
  // 对话框普通成员也能打开：三步里都不出现「部署」。
  expect(body.textContent).not.toContain("部署");
  const user = await toWhereItWorks(view);
  expect(body.textContent).not.toContain("部署");

  expect(view.getByText("它在哪里工作？")).toBeTruthy();
  const cloud = view.getByRole("radio", { name: /自己的云端工作区/ });
  const computer = view.getByRole("radio", { name: /连接的电脑/ });
  // 只改文字，取值不变。
  expect(cloud.getAttribute("value")).toBe("builtin");
  expect(computer.getAttribute("value")).toBe("managed");
  expect(view.queryByText("内置")).toBeNull();
  expect(view.queryByText("自托管")).toBeNull();

  await user.click(computer);
  expect(view.getByLabelText("员工地址")).toBeTruthy();
  expect(body.textContent).not.toContain("部署");
  await user.click(view.getByRole("button", { name: "创建员工" }));
  expect(
    await view.findByText("选了连接的电脑，就要填写员工地址。"),
  ).toBeTruthy();
  expect(writes).toEqual([]);
});

test("成功页主按钮「选模型并开始对话」，有「已选模型」和「运行检查」两行", async () => {
  const created: string[] = [];
  const view = draw({ onCreated: (id) => created.push(id) });
  const user = await create(view);

  const primary = await view.findByRole("link", { name: "选模型并开始对话" });
  expect(primary.getAttribute("href")).toBe("/bots/agent_new/setup");
  expect(row(view, "已选模型")).toContain("还没选");
  expect(row(view, "运行检查")).toContain("这位员工还没选模型");
  const pick = view.getByRole("link", { name: "选模型" });
  expect(pick.getAttribute("href")).toBe("/bots/agent_new/setup");
  // 建好了不马上走：调用方的 onCreated 等人点「完成」。
  expect(created).toEqual([]);

  await user.click(view.getByRole("button", { name: "完成" }));
  expect(created).toEqual(["agent_new"]);
});

test("运行检查用 readiness 的原话；读不到写「读不到」", async () => {
  readiness = {
    ...NO_MODEL,
    model: "示例模型",
    deploymentDefault: "示例模型",
    verdict: "ready",
    reason: null,
  };
  const ready = draw();
  await create(ready);
  await ready.findByRole("link", { name: "选模型并开始对话" });
  await settle();
  expect(row(ready, "运行检查")).toContain("可以派活 · 示例模型");
  // 员工自己没绑模型，还是「还没选」。
  expect(row(ready, "已选模型")).toContain("还没选");
  cleanup();
  writes = [];

  readiness = null;
  const broken = draw();
  await create(broken);
  await broken.findByRole("link", { name: "选模型并开始对话" });
  await settle();
  expect(row(broken, "运行检查")).toContain("读不到");
});

test("管理员和成员看到的下一步不同，照 status-words", async () => {
  readiness = { ...NO_MODEL, reason: "key_rejected" };
  const member = draw({ role: "user" });
  await create(member);
  await settle();
  expect(row(member, "运行检查")).toContain("模型服务商不认这把密钥");
  expect(row(member, "运行检查")).toContain("告诉管理员");
  cleanup();
  writes = [];

  const admin = draw({ role: "admin" });
  await create(admin);
  await settle();
  expect(admin.getByRole("link", { name: "改密钥" })).toBeTruthy();
});
