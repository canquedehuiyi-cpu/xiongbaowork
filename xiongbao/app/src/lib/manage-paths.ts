import { useQuery } from "@tanstack/react-query";
import { linkOptions } from "@tanstack/react-router";
import { productName } from "@/lib/brand";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";

export type BrokerDirectory = "composio" | "arcade";

/** 应用列表的名字：设置 › 连接与技能 › 连接（§5.8），两个版本一样。 */
const APPS_LABEL = "连接";

/**
 * 回到应用列表的返回按钮。看得见的字是「连接」（§5.8）；读屏念「返回连接」：应用页上自己就有一个叫「连接」的
 * 按钮（去厂商那边授权），两个同名的控件分不清哪个是走开、哪个是连上。
 */
function backTo<T>(linkProps: T) {
  return { label: APPS_LABEL, ariaLabel: `返回${APPS_LABEL}`, linkProps };
}

/**
 * 应用页的返回按钮：两个版本、不论谁在看，都回连接子页顶上（团队版管理员的工具页、员工页另回团队的应用
 * 一节，见 `managePaths().pluginsBack`）。
 */
export const APPS_BACK = backTo(
  linkOptions({ to: "/settings/connections/apps" }),
);

/**
 * Where the pages that set up what Bots can reach live. Apps are under 设置 › 连接与技能 › 连接 in both
 * editions (Task 22: an app's page is one page, with the admin's part as its 团队设置 section), and
 * skills under 设置 › 连接与技能 › 技能 (Task 24); the rest is under Admin in the team edition and
 * under 设置 in the personal one. Both render the same
 * page components, so every link between those pages goes through here rather than naming `/admin`.
 */
export function managePaths(edition: "team" | "personal") {
  if (edition === "personal") {
    return {
      /*
       * What the list of apps is called where a back button names it: 连接 in both editions (§5.8),
       * the 连接 page under 设置 › 连接与技能. A back button says it through `pluginsBack`, which also
       * gives it the spoken name 返回连接: an app's page has a Connect button of its own called 连接.
       */
      pluginsLabel: APPS_LABEL,
      // 设置 › 连接与技能 › 连接（U04）。
      plugins: () => linkOptions({ to: "/settings/connections/apps" }),
      pluginsBack: () =>
        backTo(linkOptions({ to: "/settings/connections/apps" })),
      plugin: (key: string) =>
        linkOptions({ to: "/settings/connections/apps/$key", params: { key } }),
      /*
       * The app's own page for both: every Bot has every tool of a connected app here, so there is
       * no page for one tool or one Bot. See `personal-defaults.ts` on the server.
       */
      pluginTool: (key: string, _tool: string) =>
        linkOptions({ to: "/settings/connections/apps/$key", params: { key } }),
      pluginBot: (key: string, _agentId: string) =>
        linkOptions({ to: "/settings/connections/apps/$key", params: { key } }),
      brokerDirectory: (directory: BrokerDirectory) =>
        directory === "composio"
          ? linkOptions({ to: "/settings/connections/apps/browse/composio" })
          : linkOptions({ to: "/settings/connections/apps/browse/arcade" }),
      // 设置 › 连接与技能 › 技能的技能管理一节（U26）；写技能、详情是它下面的两页。
      skills: () =>
        linkOptions({
          to: "/settings/connections/skills",
          hash: "team-skills",
        }),
      newSkill: () => linkOptions({ to: "/settings/connections/skills/new" }),
      skill: (slug: string) =>
        linkOptions({
          to: "/settings/connections/skills/$slug",
          params: { slug },
        }),
      // Under Settings, and linked from Connections beside the apps that use them.
      credentialsLabel: "密钥",
      credentials: () => linkOptions({ to: "/settings/credentials" }),
      newCredential: () => linkOptions({ to: "/settings/credentials/new" }),
      // 电脑与设备里个人版的电脑一节；锚点与 SETTINGS_MOVES 的 U52 一致。
      computers: () =>
        linkOptions({ to: "/settings/devices", hash: "this-computer" }),
      /*
       * What the trail is called, on its page and wherever another page sends a person to it: 审计记录
       * in both editions, a page under 审批与安全. Here a person reads what their own Bots did; in the
       * team edition an admin reads everybody's.
       */
      auditLabel: "审计记录",
      audit: () => linkOptions({ to: "/settings/approvals/audit" }),
      /*
       * 审批与安全里团队版管理员那几行指向的子页。个人版进不去这些页（守卫送回 /settings），这几个只是让
       * 两个版本的形状一致。
       */
      reviewerGuidance: () =>
        linkOptions({ to: "/settings/approvals/guidance" }),
      describeTeamRules: () =>
        linkOptions({ to: "/settings/approvals/describe" }),
      boundaries: () => linkOptions({ to: "/settings/approvals/boundaries" }),
      whatIf: () => linkOptions({ to: "/settings/approvals/what-if" }),
      // 「使用员工」的开关：个人版没有管理页，回到设置。
      capabilities: () => linkOptions({ to: "/settings" }),
      // 员工与模型里的模型库；个人版没有团队的模型，「去允许」也落在模型库。
      modelLibrary: () =>
        linkOptions({ to: "/settings/models", hash: "model-library" }),
      providers: () =>
        linkOptions({ to: "/settings/models", hash: "model-library" }),
      /** What a sentence calls the product itself: its name alone, "本部署" for an admin. */
      deploymentName: productName(),
      /** Which edition these paths are for, for the sentences that differ beyond a name. */
      edition: "personal" as const,
    };
  }
  return {
    pluginsLabel: APPS_LABEL,
    // 连接子页里团队的应用一节（U11）。
    plugins: () =>
      linkOptions({ to: "/settings/connections/apps", hash: "team-apps" }),
    // 工具页、员工页、目录页是管理员从团队的应用一节进去的，回到那一节。
    pluginsBack: () =>
      backTo(
        linkOptions({ to: "/settings/connections/apps", hash: "team-apps" }),
      ),
    // 应用页（Task 22）：与个人版、成员同一页，管理员多一节团队设置。
    plugin: (key: string) =>
      linkOptions({ to: "/settings/connections/apps/$key", params: { key } }),
    pluginTool: (key: string, tool: string) =>
      linkOptions({
        to: "/settings/connections/apps/$key/tools/$tool",
        params: { key, tool },
      }),
    pluginBot: (key: string, agentId: string) =>
      linkOptions({
        to: "/settings/connections/apps/$key/bots/$agentId",
        params: { key, agentId },
      }),
    brokerDirectory: (directory: BrokerDirectory) =>
      directory === "composio"
        ? linkOptions({ to: "/settings/connections/apps/browse/composio" })
        : linkOptions({ to: "/settings/connections/apps/browse/arcade" }),
    // 技能子页里团队的技能一节（U23）；写团队技能、详情与个人版同两页。
    skills: () =>
      linkOptions({ to: "/settings/connections/skills", hash: "team-skills" }),
    newSkill: () => linkOptions({ to: "/settings/connections/skills/new" }),
    skill: (slug: string) =>
      linkOptions({
        to: "/settings/connections/skills/$slug",
        params: { slug },
      }),
    credentialsLabel: "凭据",
    credentials: () => linkOptions({ to: "/admin/credentials" }),
    newCredential: () => linkOptions({ to: "/admin/credentials/new" }),
    // 电脑与设备里团队的电脑一节；锚点与 SETTINGS_MOVES 的 U51 一致。
    computers: () =>
      linkOptions({ to: "/settings/devices", hash: "team-computers" }),
    auditLabel: "审计记录",
    audit: () => linkOptions({ to: "/settings/approvals/audit" }),
    /* 审批与安全里团队版管理员那几行指向的子页（N17、N18、N04、N45）。 */
    reviewerGuidance: () => linkOptions({ to: "/settings/approvals/guidance" }),
    describeTeamRules: () =>
      linkOptions({ to: "/settings/approvals/describe" }),
    boundaries: () => linkOptions({ to: "/settings/approvals/boundaries" }),
    whatIf: () => linkOptions({ to: "/settings/approvals/what-if" }),
    // 能力开关（使用员工等）今天在 /admin/permissions；团队页建好后改这一处。
    capabilities: () => linkOptions({ to: "/admin/permissions" }),
    // 员工与模型里的模型库，和团队的模型一节（提供方、允许的模型）；锚点与 U33、U34 一致。
    modelLibrary: () =>
      linkOptions({ to: "/settings/models", hash: "model-library" }),
    providers: () =>
      linkOptions({ to: "/settings/models", hash: "team-models" }),
    deploymentName: "本部署",
    edition: "team" as const,
  };
}

/** A name from these paths at the start of a sentence: "This deployment", and "XiongBao" as it is. */
export function atStart(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export type ManagePaths = ReturnType<typeof managePaths>;

/**
 * Where an app's address goes in the personal edition, given what followed `/plugins` in its old
 * address: the same page under 设置 › 连接与技能 › 连接, with the directories under `browse`. Nothing
 * after it is the list itself (U16, and the last old `/admin/plugins/...` a personal deployment opens).
 */
export function personalAppsAddress(rest: string): string {
  const path = rest.replace(/^\/+|\/+$/g, "");
  if (path === "composio" || path === "arcade")
    return `/settings/connections/apps/browse/${path}`;
  return path
    ? `/settings/connections/apps/${path}`
    : "/settings/connections/apps";
}

/** Each other Admin page the personal edition keeps, and where it is now. */
const MOVED: readonly (readonly [admin: string, settings: string])[] = [
  ["/admin/credentials", "/settings/credentials"],
];

/**
 * Where an old Admin address goes in the personal edition: an app's page under 连接, the same page
 * under 设置 with whatever followed it (`/admin/credentials/new` keeps `/new`), or Settings itself
 * for a page the personal edition does not have.
 */
export function personalAdminRedirect(pathname: string): string {
  if (pathname === "/admin/plugins" || pathname.startsWith("/admin/plugins/"))
    return personalAppsAddress(pathname.slice("/admin/plugins".length));
  for (const [admin, settings] of MOVED) {
    if (pathname === admin || pathname.startsWith(`${admin}/`)) {
      return `${settings}${pathname.slice(admin.length)}`.replace(/\/$/, "");
    }
  }
  return "/settings";
}

/**
 * The paths for this deployment. The edition is read once per page load and cached for good, so
 * this is a lookup, not a request; until it answers, the team edition's paths, which are what every
 * deployment from before the switch has.
 */
export function useManagePaths(): ManagePaths {
  const { data } = useQuery(deploymentCapabilitiesQueryOptions());
  return managePaths(data?.edition ?? "team");
}
