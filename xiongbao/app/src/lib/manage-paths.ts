import { useQuery } from "@tanstack/react-query";
import { linkOptions } from "@tanstack/react-router";
import { productName } from "@/lib/brand";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";

export type BrokerDirectory = "composio" | "arcade";

/**
 * Where the pages that set up what Bots can reach live: under Admin in the team edition. In the
 * personal one, where there is no Admin, apps are part of 连接 (Connections) and the rest is under
 * 设置（M5b 起与上游一致）。Both render the same page components, so every link between those pages
 * goes through here rather than naming `/admin`.
 */
export function managePaths(edition: "team" | "personal") {
  if (edition === "personal") {
    return {
      /*
       * What the list of apps is called where a back button names it. §5.8 calls it 连接, but on an
       * app's page that collides with the page's own Connect button; Task 22 renames it with the page.
       */
      pluginsLabel: "全部连接",
      // 设置 › 连接与技能 › 连接（U04）。
      plugins: () => linkOptions({ to: "/settings/connections/apps" }),
      plugin: (key: string) =>
        linkOptions({ to: "/connections/$key", params: { key } }),
      /*
       * The app's own page for both: every Bot has every tool of a connected app here, so there is
       * no page for one tool or one Bot. See `personal-defaults.ts` on the server.
       */
      pluginTool: (key: string, _tool: string) =>
        linkOptions({ to: "/connections/$key", params: { key } }),
      pluginBot: (key: string, _agentId: string) =>
        linkOptions({ to: "/connections/$key", params: { key } }),
      brokerDirectory: (directory: BrokerDirectory) =>
        directory === "composio"
          ? linkOptions({ to: "/connections/browse/composio" })
          : linkOptions({ to: "/connections/browse/arcade" }),
      skills: () => linkOptions({ to: "/settings/skills" }),
      newSkill: () => linkOptions({ to: "/settings/skills/new" }),
      skill: (slug: string) =>
        linkOptions({ to: "/settings/skills/$slug", params: { slug } }),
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
    pluginsLabel: "插件",
    // 连接子页里团队的应用一节（U11）。
    plugins: () =>
      linkOptions({ to: "/settings/connections/apps", hash: "team-apps" }),
    plugin: (key: string) =>
      linkOptions({ to: "/admin/plugins/$key", params: { key } }),
    pluginTool: (key: string, tool: string) =>
      linkOptions({
        to: "/admin/plugins/$key/tools/$tool",
        params: { key, tool },
      }),
    pluginBot: (key: string, agentId: string) =>
      linkOptions({
        to: "/admin/plugins/$key/bots/$agentId",
        params: { key, agentId },
      }),
    brokerDirectory: (directory: BrokerDirectory) =>
      directory === "composio"
        ? linkOptions({ to: "/admin/plugins/composio" })
        : linkOptions({ to: "/admin/plugins/arcade" }),
    skills: () => linkOptions({ to: "/admin/skills" }),
    newSkill: () => linkOptions({ to: "/admin/skills/new" }),
    skill: (slug: string) =>
      linkOptions({ to: "/admin/skills/$slug", params: { slug } }),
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
 * address: the same page under Connections, with the directories under `/connections/browse`.
 */
export function personalAppsAddress(rest: string): string {
  const path = rest.replace(/^\/+|\/+$/g, "");
  if (path === "composio" || path === "arcade")
    return `/connections/browse/${path}`;
  return path ? `/connections/${path}` : "/connections";
}

/** Each other Admin page the personal edition keeps, and where it is now. */
const MOVED: readonly (readonly [admin: string, settings: string])[] = [
  ["/admin/skills", "/settings/skills"],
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
