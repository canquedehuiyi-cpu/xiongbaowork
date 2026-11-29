import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup } from "@testing-library/react";
import type { AgentProfile } from "@/lib/agents/queries";
import type { AgentReadiness } from "@/lib/agents/readiness";
import type { AppAccess } from "@/lib/app-access/queries";
import { readSharedUse } from "@/lib/connections/shared-use";
import type { BotSharedApps } from "@/lib/plugins/shared-use";
import { queryClient } from "@/query-client";
import { appAccess } from "./app-access-fixture";
import {
  type AudienceName,
  OfflineWebSocket,
  renderAt,
} from "./settings-audience-kit";
import { settleReactWork } from "./settle-react-work";

/*
 * 应用的有效状态（spec §5.3.4 `#app-status`、§5.5 第二张表、§16.2，10.5）：连接与技能话题页上每个应用一行，
 * 按员工写能不能用、卡在哪、下一步找谁；员工自己的「技能与应用」页出现同样的行（S04）。判定是前端按现有读取
 * 拼的，行上标「据当前设置判断」。诊断详情只给团队版管理员和个人版。
 */

const originalFetch = globalThis.fetch;
const originalWebSocket = globalThis.WebSocket;

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost/" });
  globalThis.WebSocket = OfflineWebSocket as unknown as typeof WebSocket;
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  globalThis.fetch = originalFetch;
});
afterAll(async () => {
  await settleReactWork();
  globalThis.WebSocket = originalWebSocket;
  GlobalRegistrator.unregister();
});

const TEST_MS = 60000;

const bot = (id: string, name: string): AgentProfile => ({
  id,
  name,
  title: "",
  roleDescription: "",
  avatarSeed: id,
  visibility: "private",
  endpoint: null,
  builtIn: true,
  hasAuth: false,
  modelRef: null,
  persona: null,
  hasCallbackToken: false,
  hidden: false,
  pinned: false,
  systemOwned: false,
  canManage: true,
  mine: true,
  isolated: false,
  isolationActive: false,
  isolationOffReason: null,
});

const GEMINI = bot("agent-gemini", "测试-Gemini");
const CLERK = bot("agent-clerk", "资料员");
const DESK = bot("agent-desk", "桌面助理");

/** 一个应用（插件页 `/api/plugins` 的一行）和它的工具：每个工具写明读还是改、给了哪几位员工。 */
function server(
  id: string,
  title: string,
  tools: { name: string; effect: "read" | "write"; grantedTo: string[] }[],
  accountMode: "personal" | "shared" = "personal",
) {
  const key = id.replace(/^team:/, "");
  return {
    id,
    title,
    logo: null,
    vendor: title,
    url: `https://${key}.example/mcp`,
    summary: "",
    docsUrl: "",
    provenance: "catalogue",
    hasCredential: false,
    toolsRefreshedAt: null,
    lastError: null,
    addedBy: null,
    dynamicClient: false,
    adminConnectOnly: false,
    authScheme: null,
    tools: tools.map((tool) => ({
      serverId: id,
      name: tool.name,
      description: "",
      inputSchema: {},
      ref: `${key}/${tool.name}`,
      effect: tool.effect,
      destructive: false,
      grantedTo: tool.grantedTo,
    })),
    withdrawn: [],
    accountMode,
    sharedVendorConnected: accountMode === "shared",
    ownerGrants: "admin",
    ownerGrantsChosen: null,
  };
}

const pluginsPage = (servers: ReturnType<typeof server>[]) => ({
  catalogue: [],
  servers,
  skills: [],
  botsMayCallBack: true,
  redirectUri: null,
  composioConfigured: true,
  provider: "composio",
});

/** 你自己连上的账号（`/api/plugins/connections`）。 */
const connected = (...serverIds: string[]) => ({
  connections: serverIds.map((serverId) => ({
    serverId,
    scope: "",
    connectedAt: "2026-11-07T04:21:42.051Z",
  })),
  redirectUri: null,
});

const ready = (agentId: string): AgentReadiness => ({
  agentId,
  kind: "built_in",
  model: "openai/gpt-5.6-terra",
  source: "conversation",
  deploymentDefault: "openai/gpt-5.6-terra",
  lastTest: null,
  verdict: "ready",
  reason: null,
});

/** 一组员工、每位员工持有的应用（`/api/plugins/for/:id/apps`）和 readiness 的读取。 */
function roster(
  bots: AgentProfile[],
  held: Record<string, AppAccess[]>,
  readiness: Record<string, AgentReadiness> = {},
): Record<string, unknown> {
  const reads: Record<string, unknown> = { "/api/agents": { agents: bots } };
  for (const entry of bots) {
    reads[`/api/agents/${entry.id}`] = { agent: entry };
    reads[`/api/plugins/for/${entry.id}/apps`] = {
      apps: held[entry.id] ?? [],
    };
    reads[`/api/agents/${entry.id}/readiness`] =
      readiness[entry.id] ?? ready(entry.id);
  }
  return reads;
}

const BAIDU = "team:baidu";
const baiduHeld = appAccess({ key: BAIDU, displayName: "百度网盘" });

/** 百度网盘：你连上了，只给了资料员（只读），测试-Gemini 没有。 */
const BAIDU_ONLY_CLERK: Record<string, unknown> = {
  ...roster([GEMINI, CLERK], { [CLERK.id]: [baiduHeld] }),
  "/api/plugins": pluginsPage([
    server(BAIDU, "百度网盘", [
      { name: "list_files", effect: "read", grantedTo: [CLERK.id] },
    ]),
  ]),
  "/api/plugins/connections": connected(BAIDU),
};

function section(container: HTMLElement): HTMLElement {
  const found = container.querySelector("section#app-status");
  if (!found) throw new Error("没有 #app-status 一节");
  return found as HTMLElement;
}

function rowOf(container: HTMLElement, key: string): HTMLElement {
  const found = section(container).querySelector(`[data-app="${key}"]`);
  if (!found) throw new Error(`没有 ${key} 这一行`);
  return found as HTMLElement;
}

function linkNamed(root: HTMLElement, label: string): HTMLAnchorElement {
  const found = [...root.querySelectorAll("a")].find(
    (a) => a.textContent?.trim() === label,
  );
  if (!found) throw new Error(`没有「${label}」链接`);
  return found;
}

test("百度网盘已连接、只授予了别的员工：写「测试-Gemini 还不能用百度网盘」，下一步「查看可用员工」或「申请管理员授权」", async () => {
  const admin = await renderAt("/settings/connections", "team-admin", {
    reads: BAIDU_ONLY_CLERK,
  });
  const row = rowOf(admin.container, BAIDU);
  // 按员工写，不写总数（§5.5）；用的是共用的原因词（`appStatusLine`）。
  expect(row.textContent).toContain("测试-Gemini还不能用百度网盘");
  expect(row.textContent).toContain("资料员：可以读取百度网盘");
  expect(row.textContent).not.toMatch(/授予了 ?\d+ ?位员工/);
  expect(linkNamed(row, "查看可用员工").getAttribute("href")).toBe("/bots");
  expect(row.textContent).toContain("据当前设置判断");
  // 点应用名进应用页。
  expect(linkNamed(row, "百度网盘").getAttribute("href")).toBe(
    "/settings/connections/apps/baidu",
  );
  cleanup();
  queryClient.clear();

  const member = await renderAt("/settings/connections", "team-member", {
    reads: BAIDU_ONLY_CLERK,
  });
  const memberRow = rowOf(member.container, BAIDU);
  expect(memberRow.textContent).toContain("测试-Gemini还不能用百度网盘");
  expect(memberRow.textContent).toContain("申请管理员授权");
  expect(memberRow.textContent).not.toContain("查看可用员工");
}, 120000);

/** 5.5 第二张表的另外五种，每种一条。 */
const NOTION = "team:notion";
const FEISHU = "team:feishu";
const DRIVE = "team:drive";
const FIVE_KINDS: Record<string, unknown> = {
  ...roster(
    [GEMINI, CLERK, DESK],
    {
      [GEMINI.id]: [
        appAccess({
          key: NOTION,
          displayName: "Notion",
          state: "not_connected",
        }),
        baiduHeld,
      ],
      [CLERK.id]: [
        appAccess({ key: FEISHU, displayName: "飞书文档" }),
        appAccess({
          key: DRIVE,
          displayName: "团队网盘",
          account: "shared",
          accountMode: "shared",
          accountHolder: null,
          state: "shared_not_approved",
        }),
      ],
      [DESK.id]: [baiduHeld],
    },
    {
      [DESK.id]: {
        ...ready(DESK.id),
        verdict: "blocked",
        reason: "device_offline",
      },
    },
  ),
  "/api/plugins": pluginsPage([
    server(NOTION, "Notion", [
      { name: "search", effect: "read", grantedTo: [GEMINI.id] },
    ]),
    server(BAIDU, "百度网盘", [
      { name: "list_files", effect: "read", grantedTo: [GEMINI.id, DESK.id] },
    ]),
    server(FEISHU, "飞书文档", [
      { name: "read_doc", effect: "read", grantedTo: [CLERK.id] },
      { name: "edit_doc", effect: "write", grantedTo: [CLERK.id] },
    ]),
    server(
      DRIVE,
      "团队网盘",
      [{ name: "list", effect: "read", grantedTo: [CLERK.id] }],
      "shared",
    ),
  ]),
  "/api/plugins/connections": connected(BAIDU, FEISHU),
  // 资料员持有团队网盘的团队账号，管理员还没批准它现在的开放范围。
  [`/api/plugins/shared-use/bot/${CLERK.id}`]: {
    apps: [
      {
        serverId: DRIVE,
        title: "团队网盘",
        approval: null,
        needed: { audience: "owner", outsideInput: false, members: [] },
        covered: false,
      },
    ],
    pending: [],
  },
};

test(
  "未连接 / 已授予只读 / 已授予会改动 / 需要在线设备 / 规则阻止 各一条",
  async () => {
    const { container } = await renderAt(
      "/settings/connections",
      "team-admin",
      {
        reads: FIVE_KINDS,
      },
    );
    // 未连接：你的账号没连上，按应用写一次，不按员工重复。
    const notion = rowOf(container, NOTION);
    expect(notion.textContent).toContain("Notion尚未连接");
    expect(notion.textContent?.split("Notion尚未连接").length).toBe(2);
    expect(linkNamed(notion, "去连接").getAttribute("href")).toBe(
      "/settings/connections/apps",
    );
    // 已授予只读。
    const baidu = rowOf(container, BAIDU);
    expect(baidu.textContent).toContain("测试-Gemini：可以读取百度网盘");
    expect(baidu.textContent).toContain("发原任务或缩小资料范围");
    // 需要在线设备：它要用的电脑不在线（§16.2：第二条路写「去员工设置改执行位置」）。
    expect(baidu.textContent).toContain("桌面助理：这项能力需要在线设备");
    expect(linkNamed(baidu, "查看设备").getAttribute("href")).toBe(
      "/settings/devices",
    );
    expect(linkNamed(baidu, "去员工设置改执行位置").getAttribute("href")).toBe(
      "/bots/agent-desk/setup",
    );
    // 已授予会改动。
    const feishu = rowOf(container, FEISHU);
    expect(feishu.textContent).toContain("资料员：可以使用飞书文档");
    expect(feishu.textContent).not.toContain("资料员：可以读取飞书文档");
    // 规则阻止：团队账号没批准这位员工现在的开放范围。
    const drive = rowOf(container, DRIVE);
    expect(drive.textContent).toContain("资料员：当前动作受团队规则限制");
    expect(linkNamed(drive, "查看原因").getAttribute("href")).toBe(
      "/settings/approvals/audit",
    );
    expect(drive.textContent).toContain("按授权流程申请");
    // 每行都标「据当前设置判断」。
    for (const row of [notion, baidu, feishu, drive]) {
      expect(row.textContent).toContain("据当前设置判断");
    }
  },
  TEST_MS,
);

test(
  "shared-use 404（正文 404 Not Found）显示「读不到」，不显示「未授予」；诊断详情里有原因",
  async () => {
    const reads: Record<string, unknown> = {
      ...roster([GEMINI], {
        [GEMINI.id]: [
          appAccess({
            key: DRIVE,
            displayName: "团队网盘",
            account: "shared",
            accountMode: "shared",
            accountHolder: null,
          }),
        ],
      }),
      "/api/plugins": pluginsPage([
        server(
          DRIVE,
          "团队网盘",
          [{ name: "list", effect: "read", grantedTo: [GEMINI.id] }],
          "shared",
        ),
      ]),
      "/api/plugins/connections": connected(),
      [`/api/plugins/shared-use/bot/${GEMINI.id}`]: () =>
        new Response("404 Not Found", {
          status: 404,
          headers: { "content-type": "text/plain", "x-request-id": "req-7f3a" },
        }),
    };
    const { container } = await renderAt(
      "/settings/connections",
      "team-admin",
      {
        reads,
      },
    );
    const drive = rowOf(container, DRIVE);
    expect(drive.textContent).toContain("测试-Gemini：读不到");
    expect(drive.textContent).not.toContain("还不能用");
    expect(drive.textContent).not.toContain("未授予");
    expect(drive.textContent).not.toContain("可以读取");
    const details = drive.querySelector("details");
    if (!details) throw new Error("没有诊断详情");
    expect(details.querySelector("summary")?.textContent).toBe("诊断详情");
    expect(details.textContent).toContain("404 Not Found");
    expect(details.textContent).toContain("req-7f3a");
    expect(details.textContent).toContain("list");
  },
  TEST_MS,
);

test("readSharedUse 分清确实没有记录、身份不符、接口出错和有记录", async () => {
  const answer = (response: () => Response) => {
    globalThis.fetch = Object.assign(async () => response(), {
      preconnect: originalFetch.preconnect,
    });
  };
  answer(() => Response.json({ apps: [], pending: [] }));
  expect(await readSharedUse("b")).toEqual({ kind: "none" });
  answer(() =>
    Response.json({ error: "只有员工的主人可以看。" }, { status: 403 }),
  );
  expect(await readSharedUse("b")).toEqual({ kind: "identity_mismatch" });
  answer(() => new Response("404 Not Found", { status: 404 }));
  const missing = await readSharedUse("b");
  expect(missing.kind).toBe("error");
  if (missing.kind !== "error") throw new Error("应当是 error");
  expect(missing.reason).toContain("404 Not Found");
  answer(() => Response.json({ error: "这位员工没有主人。" }, { status: 409 }));
  const conflict = await readSharedUse("b");
  if (conflict.kind !== "error") throw new Error("409 应当是 error");
  expect(conflict.reason).toContain("这位员工没有主人。");
  const grants: BotSharedApps = {
    apps: [
      {
        serverId: DRIVE,
        title: "团队网盘",
        approval: null,
        needed: { audience: "owner", outsideInput: false, members: [] },
        covered: true,
      },
    ],
    pending: [],
  };
  answer(() => Response.json(grants));
  expect(await readSharedUse("b")).toEqual({ kind: "ok", grants });
});

test("诊断详情只对团队版管理员和个人版可见", async () => {
  const reads: Record<string, unknown> = {
    ...FIVE_KINDS,
    // 读出错时服务器的原话里带着密钥：诊断详情要脱敏。
    [`/api/plugins/shared-use/bot/${CLERK.id}`]: () =>
      Response.json(
        {
          error:
            "上游失败 Authorization: Bearer sk-live-1234567890abcdefABCDEF",
        },
        { status: 500 },
      ),
  };
  for (const [audience, sees] of [
    ["team-admin", true],
    ["team-member", false],
    ["personal", true],
  ] as [AudienceName, boolean][]) {
    const { container } = await renderAt("/settings/connections", audience, {
      reads,
    });
    const part = section(container);
    const details = part.querySelectorAll("details");
    if (sees) {
      expect(details.length).toBeGreaterThan(0);
      expect(part.textContent).toContain("诊断详情");
      expect(part.textContent).toContain("Bearer ***");
    } else {
      expect(details.length).toBe(0);
      expect(part.textContent).not.toContain("诊断详情");
    }
    expect(part.textContent).not.toContain("sk-live-1234567890abcdefABCDEF");
    cleanup();
    queryClient.clear();
  }
}, 180000);

test(
  "员工的技能与应用页出现同样的状态行",
  async () => {
    const { container, finalHref } = await renderAt(
      `/bots/${GEMINI.id}/access`,
      "team-admin",
      { reads: BAIDU_ONLY_CLERK },
    );
    expect(finalHref()).toBe(`/bots/${GEMINI.id}/access`);
    const row = rowOf(container, BAIDU);
    expect(row.textContent).toContain("测试-Gemini还不能用百度网盘");
    expect(linkNamed(row, "查看可用员工").getAttribute("href")).toBe("/bots");
    expect(row.textContent).toContain("据当前设置判断");
    // 这一页只说这一位员工：别的员工的行不在这里。
    expect(section(container).textContent).not.toContain("资料员");
  },
  TEST_MS,
);
