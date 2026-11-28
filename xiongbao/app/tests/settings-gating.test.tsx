import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import { SettingsSection } from "@/components/settings/settings-section";
import {
  type SectionAudience,
  useSettingsAudience,
} from "@/lib/settings/audience";
import { queryClient } from "@/query-client";
import {
  type AudienceName,
  OfflineWebSocket,
  renderAt,
  stubFetchFor,
} from "./settings-audience-kit";
import { settleReactWork } from "./settle-react-work";

/*
 * 节组件本身的门控（spec §10.2）。页面级的「每种受众每页有哪些节」随各话题页一起加。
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

const ADMIN_NOTE = "只有管理员看得到。改动对所有成员生效。";

function Ready() {
  return useSettingsAudience().ready ? <i data-testid="ready" /> : null;
}

/** 一节受众受限的、一节人人可见的，外加「受众读完」的标记。 */
function Page({ audience }: { audience: SectionAudience }) {
  return (
    <QueryClientProvider client={queryClient}>
      <Ready />
      <SettingsSection id="open" title="人人可见">
        <p>开放内容</p>
      </SettingsSection>
      <SettingsSection
        audience={audience}
        description="说明文字"
        id="gated"
        title="受限的节"
      >
        <p>受限内容</p>
      </SettingsSection>
    </QueryClientProvider>
  );
}

async function readyView(audienceName: AudienceName, section: SectionAudience) {
  stubFetchFor(audienceName);
  const view = render(<Page audience={section} />);
  // 读失败的受众（unknown-edition）要等查询重试用完才算读完。
  await waitFor(() => expect(view.queryByTestId("ready")).not.toBeNull(), {
    timeout: 20000,
  });
  return view;
}

const TEAM_ADMIN: SectionAudience = { who: "team-admin", edition: "both" };

describe("受众不满足时不画", () => {
  test("成员看不到 team-admin 的节，人人可见的节还在", async () => {
    const view = await readyView("team-member", TEAM_ADMIN);
    expect(view.queryByText("受限内容")).toBeNull();
    expect(view.queryByText("受限的节")).toBeNull();
    expect(view.queryByText("开放内容")).not.toBeNull();
  });

  test("管理员看得到", async () => {
    const view = await readyView("team-admin", TEAM_ADMIN);
    expect(view.queryByText("受限内容")).not.toBeNull();
  });

  test("个人版看不到 team-admin 的节（即便是同一个管理员账号）", async () => {
    const view = await readyView("personal", TEAM_ADMIN);
    expect(view.queryByText("受限内容")).toBeNull();
  });

  test("edition 限定：team 的节个人版不画，personal 的节团队版不画", async () => {
    const team = await readyView("team-member", {
      who: "everyone",
      edition: "team",
    });
    expect(team.queryByText("受限内容")).not.toBeNull();
    cleanup();
    queryClient.clear();
    const personal = await readyView("personal", {
      who: "everyone",
      edition: "team",
    });
    expect(personal.queryByText("受限内容")).toBeNull();
    cleanup();
    queryClient.clear();
    const personalOnly = await readyView("personal", {
      who: "everyone",
      edition: "personal",
    });
    expect(personalOnly.queryByText("受限内容")).not.toBeNull();
  });

  test("读不到版本按团队版：管理员仍看得到 team-admin 的节", async () => {
    const view = await readyView("unknown-edition", TEAM_ADMIN);
    expect(view.queryByText("受限内容")).not.toBeNull();
  }, 30000);
});

test("ready 之前受众受限的节不出现，人人可见的节照常画", async () => {
  // 读取一直挂着：受众永远不 ready。
  globalThis.fetch = Object.assign(() => new Promise<Response>(() => {}), {
    preconnect: originalFetch.preconnect,
  });
  const view = render(<Page audience={TEAM_ADMIN} />);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(view.queryByTestId("ready")).toBeNull();
  expect(view.queryByText("受限的节")).toBeNull();
  expect(view.queryByText("受限内容")).toBeNull();
  expect(view.queryByText("开放内容")).not.toBeNull();
});

describe("team-admin 的节描述", () => {
  test("描述前固定加「只有管理员看得到。改动对所有成员生效。」", async () => {
    const view = await readyView("team-admin", TEAM_ADMIN);
    const section = view.container.querySelector("section#gated");
    expect(section?.querySelector("p")?.textContent).toBe(
      `${ADMIN_NOTE}说明文字`,
    );
  });

  test("没有描述时只有这一句；人人可见的节不加", async () => {
    stubFetchFor("team-admin");
    const view = render(
      <QueryClientProvider client={queryClient}>
        <Ready />
        <SettingsSection audience={TEAM_ADMIN} id="bare" title="无描述">
          <p>内容</p>
        </SettingsSection>
        <SettingsSection id="plain" description="普通说明" title="普通">
          <p>内容</p>
        </SettingsSection>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(view.queryByTestId("ready")).not.toBeNull());
    expect(view.container.querySelector("#bare p")?.textContent).toBe(
      ADMIN_NOTE,
    );
    expect(view.container.querySelector("#plain p")?.textContent).toBe(
      "普通说明",
    );
  });
});

test("id 落在节自己的 <section> 上，标题和内容都在它里面", async () => {
  const view = await readyView("team-admin", TEAM_ADMIN);
  const section = view.container.querySelector("section#gated");
  expect(section).not.toBeNull();
  expect(section?.querySelector("h2")?.textContent).toBe("受限的节");
  expect(section?.textContent).toContain("受限内容");
  expect(view.container.querySelectorAll("#gated")).toHaveLength(1);
});

describe("renderAt 夹具", () => {
  test("team-admin 经真实路由树：/plans 落到 /settings/plans", async () => {
    const { finalHref } = await renderAt("/plans", "team-admin");
    expect(finalHref()).toBe("/settings/plans");
  }, 60000);

  test("角色是读出来的：管理员留在 /admin，成员被送回首页", async () => {
    const admin = await renderAt("/admin/proactive", "team-admin");
    expect(admin.finalHref()).toBe("/admin/proactive");
    cleanup();
    queryClient.clear();
    const member = await renderAt("/admin/proactive", "team-member");
    expect(member.finalHref()).toBe("/");
  }, 60000);
});

/* -------------------- 审批与安全（Task 9，spec §5.3.3 前五项） -------------------- */

describe("审批与安全页", () => {
  test("页标题审批与安全；第一节「你的设置」里第一个开关叫「改动前先问我」", async () => {
    const { container } = await renderAt("/settings/approvals", "team-admin");
    expect(container.querySelector("h1")?.textContent).toBe("审批与安全");
    const first = container.querySelector("section#my-approvals");
    expect(first?.querySelector("h2")?.textContent).toBe("你的设置");
    expect(
      first?.querySelector('[role="switch"]')?.getAttribute("aria-label"),
    ).toBe("改动前先问我");
    expect(first?.textContent).toContain("自动审查");
    expect(first?.textContent).not.toContain("自动审核");
    expect(container.textContent).not.toContain("员工动手之前");
    expect(container.textContent).not.toContain("做任何改动前都先问我");
  }, 60000);

  test("没有「等你处理」，也没有「团队设置……在 管理 → 审批」的提示（D02、D03）", async () => {
    const { container } = await renderAt("/settings/approvals", "team-admin");
    expect(container.textContent).not.toContain("等你处理");
    expect(container.textContent).not.toContain("管理 → 审批");
    expect(container.textContent).not.toContain("团队设置、共享账号申请");
  }, 60000);

  test("节的锚点：你的设置、规则、共享给你的员工、审计记录，然后是管理员的团队节", async () => {
    const { container } = await renderAt("/settings/approvals", "team-admin");
    const ids = [...container.querySelectorAll("section[id]")].map(
      (node) => node.id,
    );
    expect(ids).toEqual([
      "my-approvals",
      "my-rules",
      "shared-consents",
      "audit",
      "team-approvals",
      "always-ask",
      "desktop-words",
      "team-rules",
      "boundaries",
      "records",
      "what-if",
    ]);
    expect(container.querySelector("section#my-rules h2")?.textContent).toBe(
      "对所有员工生效的规则",
    );
    expect(container.querySelector("section#audit h2")?.textContent).toBe(
      "审计记录",
    );
  }, 60000);

  test("共享给你的员工只在团队版画（▲）", async () => {
    const member = await renderAt("/settings/approvals", "team-member");
    expect(
      member.container.querySelector("section#shared-consents"),
    ).not.toBeNull();
    cleanup();
    queryClient.clear();
    const personal = await renderAt("/settings/approvals", "personal");
    expect(
      personal.container.querySelector("section#my-approvals"),
    ).not.toBeNull();
    expect(
      personal.container.querySelector("section#shared-consents"),
    ).toBeNull();
    expect(personal.container.textContent).not.toContain("共享给你的员工");
  }, 60000);

  test("审计记录一行：个人版所有人看得到；团队版只有管理员看得到（D11）", async () => {
    const row = (container: HTMLElement) =>
      container.querySelector("section#audit a");
    const personal = await renderAt("/settings/approvals", "personal");
    expect(row(personal.container)?.getAttribute("href")).toBe(
      "/settings/activity",
    );
    cleanup();
    queryClient.clear();
    const admin = await renderAt("/settings/approvals", "team-admin");
    expect(row(admin.container)?.getAttribute("href")).toBe("/admin/audit");
    cleanup();
    queryClient.clear();
    const member = await renderAt("/settings/approvals", "team-member");
    expect(
      member.container.querySelector("section#my-approvals"),
    ).not.toBeNull();
    expect(member.container.querySelector("section#audit")).toBeNull();
    expect(member.container.textContent).not.toContain("审计记录");
  }, 120000);

  test("地址里的锚点滚到对应的节", async () => {
    const original = Element.prototype.scrollIntoView;
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id);
    };
    try {
      await renderAt("/settings/approvals#my-rules", "team-admin");
      await waitFor(() => expect(scrolled).toContain("my-rules"));
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  }, 60000);
});
