import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { TEAM_ADMIN_NOTE } from "@/components/settings/settings-section";
import { queryClient } from "@/query-client";
import {
  type AudienceName,
  OfflineWebSocket,
  renderAt,
  settingKeysIn,
} from "./settings-audience-kit";
import { settleReactWork } from "./settle-react-work";

/*
 * 连接与技能 `/settings/connections` 与它的子页 连接 `/settings/connections/apps`（spec §5.3.4，U04、U11、
 * Q05、N21–N23、O09、O10、X04）：话题页一行进子页；子页是原来 `/connections` 的格子、搜索、浏览应用，团队版
 * 管理员多「团队的应用」和「只用已批准的 MCP 服务器」两节。同一套路由树、同一份 parity 夹具，按受众渲染。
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

/** 个人版的应用目录：一个要先设置的（不是一步就能连的）、一个能直接连接的，代理目录已经设置。 */
const PERSONAL_PLUGINS = {
  catalogue: [
    {
      key: "notion",
      title: "Notion",
      vendor: "Notion",
      summary: "读写你的 Notion 页面。",
      docsUrl: "",
      auth: "user-oauth",
      perInstance: false,
      oneStep: true,
    },
    {
      key: "jira",
      title: "Jira",
      vendor: "Atlassian",
      summary: "读写工单。",
      docsUrl: "",
      auth: "deployment-bearer",
      perInstance: true,
    },
  ],
  servers: [],
  skills: [],
  botsMayCallBack: true,
  redirectUri: null,
  composioConfigured: true,
  provider: "composio",
};

/** 团队版的应用目录：一个已为团队打开的、一个还没打开的。 */
const TEAM_PLUGINS = {
  catalogue: [
    {
      key: "notion",
      title: "Notion",
      vendor: "Notion",
      summary: "读写你的 Notion 页面。",
      docsUrl: "",
      auth: "user-oauth",
      perInstance: false,
    },
    {
      key: "jira",
      title: "Jira",
      vendor: "Atlassian",
      summary: "读写工单。",
      docsUrl: "",
      auth: "deployment-bearer",
      perInstance: true,
    },
  ],
  servers: [
    {
      id: "team:notion",
      title: "Notion",
      logo: null,
      vendor: "Notion",
      url: "https://notion.example/mcp",
      summary: "读写你的 Notion 页面。",
      docsUrl: "",
      provenance: "first-party",
      hasCredential: false,
      toolsRefreshedAt: null,
      lastError: null,
      addedBy: "admin@example.com",
      dynamicClient: true,
      adminConnectOnly: false,
      authScheme: null,
      tools: [],
      withdrawn: [],
      accountMode: null,
      sharedVendorConnected: false,
      ownerGrants: "any",
      ownerGrantsChosen: null,
    },
  ],
  skills: [],
  botsMayCallBack: true,
  redirectUri: null,
  composioConfigured: true,
  provider: "composio",
};

const h1 = (container: HTMLElement) =>
  container.querySelector("h1")?.textContent ?? null;

/* ------------------------------ U04 ------------------------------ */

test(
  "U04 /connections?error=x&foo=1 去 /settings/connections/apps，参数全部带上",
  async () => {
    const { container, finalHref } = await renderAt(
      "/connections?error=x&foo=1",
      "team-member",
    );
    expect(finalHref()).toBe("/settings/connections/apps?error=x&foo=1");
    expect(h1(container)).toBe("连接");
  },
  TEST_MS,
);

/* ------------------------------ 话题页 ------------------------------ */

for (const audience of [
  "team-admin",
  "team-member",
  "personal",
] as AudienceName[]) {
  test(
    `${audience}：话题页「连接与技能」只有应用一节，一行进连接子页；4b 和 Task 23 的节不画空壳`,
    async () => {
      const { container } = await renderAt("/settings/connections", audience);
      expect(h1(container)).toBe("连接与技能");
      const apps = container.querySelector("section#apps");
      if (!apps) throw new Error("没有 #apps 一节");
      const row = [...apps.querySelectorAll("a")].find(
        (a) => a.getAttribute("href") === "/settings/connections/apps",
      );
      expect(row).toBeTruthy();
      expect(row?.textContent).toContain("连接");
      expect(row?.textContent).toMatch(/已连接 \d+ 个应用/);
      for (const id of ["app-status", "skills", "learning", "logins", "keys"]) {
        expect(container.querySelector(`#${id}`)).toBeNull();
      }
      expect(container.querySelectorAll("section").length).toBe(1);
      // 侧栏亮「连接与技能」。
      const current = container.querySelector(
        'nav[aria-label="设置导航"] [aria-current="page"]',
      );
      expect(current?.textContent).toContain("连接与技能");
    },
    TEST_MS,
  );
}

test(
  "话题页的「已连接 N 个应用」数的是你自己连上的应用",
  async () => {
    const { container } = await renderAt(
      "/settings/connections",
      "team-member",
      {
        reads: {
          "/api/plugins/connections": {
            connections: [
              { serverId: "team:notion", status: "connected" },
              { serverId: "team:jira", status: "connected" },
            ],
          },
        },
      },
    );
    expect(container.querySelector("section#apps")?.textContent).toContain(
      "已连接 2 个应用",
    );
  },
  TEST_MS,
);

/* ------------------------------ 连接子页 ------------------------------ */

test(
  "连接子页：搜索、格子、显示 N 个需要先设置的应用、浏览应用；没有登录信息和密钥两行",
  async () => {
    const { container, finalHref } = await renderAt(
      "/settings/connections/apps",
      "personal",
      { reads: { "/api/plugins": PERSONAL_PLUGINS } },
    );
    expect(finalHref()).toBe("/settings/connections/apps");
    expect(h1(container)).toBe("连接");
    const view = within(container);
    expect(view.getByRole("textbox", { name: "搜索连接" })).toBeTruthy();
    expect(view.getByTestId("account-notion")).toBeTruthy();
    expect(view.getByTestId("account-browse").textContent).toContain(
      "浏览应用",
    );
    expect(
      view.getByRole("button", { name: "显示 1 个需要先设置的应用" }),
    ).toBeTruthy();
    // Q05：话题页上已有登录信息和密钥两行（4b），子页不再重复。
    // 只看页面本身：设置侧栏的过渡分组里还有「已保存的登录」「密钥」两项（4b 搬走）。
    const page = container.cloneNode(true) as HTMLElement;
    page.querySelector('nav[aria-label="设置导航"]')?.remove();
    expect(page.textContent).not.toContain("登录信息和密钥");
    expect(page.textContent).not.toContain("保存的登录");
    expect(page.textContent).not.toContain("密钥");
    // 返回按钮回连接与技能的应用一节。
    const back = [...page.querySelectorAll("a")].find(
      (a) => a.textContent?.trim() === "连接与技能",
    );
    expect(back?.getAttribute("href")).toBe("/settings/connections#apps");
    // 个人版没有团队的应用和 MCP 服务器。
    expect(container.querySelector("#team-apps")).toBeNull();
    expect(container.querySelector("#mcp-servers")).toBeNull();
  },
  TEST_MS,
);

test(
  "团队版管理员在连接子页看到团队的应用（已为团队打开、发现应用）和只用已批准的 MCP 服务器",
  async () => {
    const { container } = await renderAt(
      "/settings/connections/apps",
      "team-admin",
      { reads: { "/api/plugins": TEAM_PLUGINS } },
    );
    const team = container.querySelector("section#team-apps");
    if (!team) throw new Error("没有 #team-apps 一节");
    const teamView = within(team as HTMLElement);
    expect(teamView.getByRole("heading", { level: 2 }).textContent).toBe(
      "团队的应用",
    );
    expect(team.textContent).toContain(TEAM_ADMIN_NOTE);
    const parts = teamView
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(parts).toEqual(["已为团队打开", "发现应用", "更多应用"]);
    // 已为团队打开的 Notion 指向它的管理页；还没打开的 Jira 在发现应用里。
    const notion = teamView.getByTestId("plugin-team:notion");
    expect(notion.getAttribute("href")).toBe("/admin/plugins/notion");
    expect(teamView.getByTestId("plugin-jira").textContent).toContain("未添加");
    expect(teamView.getByTestId("plugin-directory").textContent).toContain(
      "浏览应用",
    );
    // 旧名不再出现（N21、N22）。
    for (const old of ["已连接", "发现插件", "浏览插件", "插件"]) {
      expect(
        teamView
          .getAllByRole("heading")
          .some((heading) => heading.textContent === old),
      ).toBe(false);
    }

    const mcp = container.querySelector("section#mcp-servers");
    if (!mcp) throw new Error("没有 #mcp-servers 一节");
    const mcpView = within(mcp as HTMLElement);
    expect(mcpView.getByRole("heading", { level: 2 }).textContent).toBe(
      "MCP 服务器",
    );
    expect(
      mcpView.getByRole("switch", { name: "只用已批准的 MCP 服务器" }),
    ).toBeTruthy();
    expect(settingKeysIn(mcp)).toEqual(["enterprise.mcpAllowlist"]);
    // 节的顺序：你的格子、员工可用的连接器、团队的应用、MCP 服务器。
    const titles = [...container.querySelectorAll("section > div h2, h2")]
      .map((heading) => heading.textContent)
      .filter((text, index, all) => all.indexOf(text) === index);
    expect(titles.indexOf("团队的应用")).toBeLessThan(
      titles.indexOf("MCP 服务器"),
    );
    expect(titles.indexOf("员工可用的连接器")).toBeLessThan(
      titles.indexOf("团队的应用"),
    );
  },
  TEST_MS,
);

test(
  "只用已批准的 MCP 服务器：开关和每个服务器的批准开关写 mcpAllowlist",
  async () => {
    const seen: string[] = [];
    const enterprise = {
      capabilities: [],
      settings: {
        ssoRequired: false,
        actionRecording: false,
        inactiveComputerDays: 7,
        modelAllowlist: { enabled: false, models: [] },
        mcpAllowlist: { enabled: true, servers: [] },
        proactiveDailyRuns: 24,
        modelSelection: false,
      },
      groups: [],
      network: [],
      defaultDestinations: [],
      mcpServers: [
        {
          id: "notion",
          rowIds: ["team:notion"],
          title: "Notion",
          url: "https://notion.example/mcp",
        },
      ],
      builtInModel: null,
      scim: {
        configured: false,
        connectionId: "",
        baseUrl: null,
        rotating: false,
      },
      otel: { configured: false },
      actionRecordRetentionDays: 30,
    };
    const bodies: unknown[] = [];
    const { container } = await renderAt(
      "/settings/connections/apps",
      "team-admin",
      { reads: { "/api/admin/enterprise": enterprise }, seen },
    );
    const mcp = within(
      container.querySelector("section#mcp-servers") as HTMLElement,
    );
    expect(mcp.getByText("已批准 0 个")).toBeTruthy();
    const stub = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "PUT") bodies.push(JSON.parse(String(init.body)));
        return stub(input, init);
      },
      { preconnect: stub.preconnect },
    );
    fireEvent.click(mcp.getByRole("switch", { name: "批准 Notion" }));
    await waitFor(() =>
      expect(seen).toContain("PUT /api/admin/enterprise/settings/mcpAllowlist"),
    );
    expect(bodies[0]).toEqual({
      value: { enabled: true, servers: ["notion"] },
    });
  },
  TEST_MS,
);

test(
  "团队版成员在连接子页看不到团队的应用和 MCP 服务器，也不去读管理员的接口",
  async () => {
    const seen: string[] = [];
    const { container } = await renderAt(
      "/settings/connections/apps",
      "team-member",
      { seen },
    );
    expect(h1(container)).toBe("连接");
    expect(container.querySelector("#team-apps")).toBeNull();
    expect(container.querySelector("#mcp-servers")).toBeNull();
    expect(seen).not.toContain("GET /api/admin/enterprise");
    // ▲ 员工可用的连接器团队版所有人都有。
    expect(container.textContent).toContain("员工可用的连接器");
  },
  TEST_MS,
);

test(
  "U11 /admin/plugins 落到连接子页的团队的应用一节",
  async () => {
    const { container, finalHref } = await renderAt(
      "/admin/plugins",
      "team-admin",
    );
    expect(finalHref()).toBe("/settings/connections/apps#team-apps");
    expect(container.querySelector("section#team-apps")).not.toBeNull();
  },
  TEST_MS,
);

test(
  "U11 /admin/plugins 对成员落在连接子页页顶，团队的应用一节不画、不报错",
  async () => {
    const { container, finalHref } = await renderAt(
      "/admin/plugins",
      "team-member",
    );
    expect(finalHref()).toBe("/settings/connections/apps#team-apps");
    expect(h1(container)).toBe("连接");
    expect(container.querySelector("#team-apps")).toBeNull();
    expect(container.textContent).not.toContain("出了点问题");
  },
  TEST_MS,
);

/* ------------------------------ 企业管控 ------------------------------ */

test(
  "企业管控不再有 MCP 服务器",
  async () => {
    const { container } = await renderAt("/admin/enterprise", "team-admin");
    expect(h1(container)).toBe("企业管控");
    expect(container.textContent).not.toContain("MCP 服务器");
    expect(container.textContent).not.toContain("只用已批准的服务器");
  },
  TEST_MS,
);
