import { describe, expect, test } from "bun:test";
import {
  managePaths,
  personalAdminRedirect,
  personalAppsAddress,
} from "@/lib/manage-paths";

/** The address a link goes to: its route with the params put in. */
function href(link: {
  to: string;
  params?: Record<string, string>;
  hash?: unknown;
}): string {
  const path = Object.entries(link.params ?? {}).reduce(
    (path, [name, value]) => path.replace(`$${name}`, value),
    link.to,
  );
  return typeof link.hash === "string" ? `${path}#${link.hash}` : path;
}

/*
 * 团队版在「管理」下；个人版（M5b 起与上游一致）应用在「连接」，其余在设置的个人版分页。
 */
describe("where the pages a person manages live", () => {
  test("in the team edition, under Admin", () => {
    const paths = managePaths("team");
    // 列表是连接子页里团队的应用一节（U11，Task 21）；应用页、工具页、员工页与目录页都在它下面（Task 22）。
    expect(href(paths.plugins())).toBe("/settings/connections/apps#team-apps");
    expect(href(paths.plugin("notion"))).toBe(
      "/settings/connections/apps/notion",
    );
    expect(href(paths.pluginTool("notion", "search"))).toBe(
      "/settings/connections/apps/notion/tools/search",
    );
    expect(href(paths.pluginBot("notion", "bot-1"))).toBe(
      "/settings/connections/apps/notion/bots/bot-1",
    );
    expect(href(paths.brokerDirectory("composio"))).toBe(
      "/settings/connections/apps/browse/composio",
    );
    // 技能子页里团队的技能一节（U23，Task 24）；写团队技能、详情是它下面的两页。
    expect(href(paths.skills())).toBe(
      "/settings/connections/skills#team-skills",
    );
    expect(href(paths.newSkill())).toBe("/settings/connections/skills/new");
    expect(href(paths.skill("triage"))).toBe(
      "/settings/connections/skills/triage",
    );
    // 密钥两个版本同一处、同名（U19、U20，Task 25）。
    expect(href(paths.credentials())).toBe("/settings/connections/keys");
    expect(href(paths.newCredential())).toBe("/settings/connections/keys/new");
    expect(paths.credentialsLabel).toBe("密钥");
    // 电脑与设备的团队的电脑一节，与 movedHref("/admin/computers") 同一处（U51）。
    expect(href(paths.computers())).toBe("/settings/devices#team-computers");
    expect(href(paths.audit())).toBe("/settings/approvals/audit");
    expect(paths.auditLabel).toBe("审计记录");
    expect(paths.pluginsLabel).toBe("连接");
  });

  test("Arcade's directory is beside Composio's, under 连接", () => {
    expect(href(managePaths("team").brokerDirectory("arcade"))).toBe(
      "/settings/connections/apps/browse/arcade",
    );
  });

  test("返回按钮两个版本都叫「连接」；可及名「返回连接」，不和页上的「连接」按钮同名（§5.8）", () => {
    for (const edition of ["team", "personal"] as const) {
      const back = managePaths(edition).pluginsBack();
      expect(back.label).toBe("连接");
      expect(back.ariaLabel).toBe("返回连接");
      expect(href(back.linkProps)).toBe(href(managePaths(edition).plugins()));
    }
  });

  test("in the personal edition, apps under Connections and the rest under Settings", () => {
    const paths = managePaths("personal");
    expect(href(paths.plugins())).toBe("/settings/connections/apps");
    expect(paths.pluginsLabel).toBe("连接");
    expect(href(paths.plugin("notion"))).toBe(
      "/settings/connections/apps/notion",
    );
    // 个人版每位员工都有已连接应用的每个工具：没有单个工具、单个员工的页，都落在应用页。
    expect(href(paths.pluginTool("notion", "search"))).toBe(
      "/settings/connections/apps/notion",
    );
    expect(href(paths.pluginBot("notion", "bot-1"))).toBe(
      "/settings/connections/apps/notion",
    );
    expect(href(paths.brokerDirectory("composio"))).toBe(
      "/settings/connections/apps/browse/composio",
    );
    expect(href(paths.brokerDirectory("arcade"))).toBe(
      "/settings/connections/apps/browse/arcade",
    );
    // 个人版的技能管理与团队版团队的技能同一个锚点（U26）。
    expect(href(paths.skills())).toBe(
      "/settings/connections/skills#team-skills",
    );
    expect(href(paths.newSkill())).toBe("/settings/connections/skills/new");
    expect(href(paths.skill("triage"))).toBe(
      "/settings/connections/skills/triage",
    );
    expect(href(paths.credentials())).toBe("/settings/connections/keys");
    expect(href(paths.newCredential())).toBe("/settings/connections/keys/new");
    expect(paths.credentialsLabel).toBe("密钥");
    // 电脑与设备的你的员工的浏览器一节，与 movedHref("/settings/computer") 同一处（U52）。
    expect(href(paths.computers())).toBe("/settings/devices#this-computer");
    expect(href(paths.audit())).toBe("/settings/approvals/audit");
    expect(paths.auditLabel).toBe("审计记录");
  });

  test("审批与安全的子页两个版本同一处（Task 11）", () => {
    for (const edition of ["team", "personal"] as const) {
      const paths = managePaths(edition);
      expect(href(paths.reviewerGuidance())).toBe(
        "/settings/approvals/guidance",
      );
      expect(href(paths.describeTeamRules())).toBe(
        "/settings/approvals/describe",
      );
      expect(href(paths.boundaries())).toBe("/settings/approvals/boundaries");
      expect(href(paths.whatIf())).toBe("/settings/approvals/what-if");
    }
  });

  test("模型库与团队的模型在员工与模型（U33、U34 同一处）", () => {
    const team = managePaths("team");
    expect(href(team.modelLibrary())).toBe("/settings/models#model-library");
    expect(href(team.providers())).toBe("/settings/models#team-models");
    // 个人版没有团队的模型：去允许也落在模型库。
    const personal = managePaths("personal");
    expect(href(personal.modelLibrary())).toBe(
      "/settings/models#model-library",
    );
    expect(href(personal.providers())).toBe("/settings/models#model-library");
  });

  test("an old Admin address goes to the same page in the personal edition", () => {
    expect(personalAdminRedirect("/admin/plugins")).toBe(
      "/settings/connections/apps",
    );
    expect(personalAdminRedirect("/admin/plugins/notion")).toBe(
      "/settings/connections/apps/notion",
    );
    expect(personalAdminRedirect("/admin/plugins/composio")).toBe(
      "/settings/connections/apps/browse/composio",
    );
    // 密钥的旧地址归 SETTINGS_MOVES（U19、U20），这张表不再写它。
    expect(personalAdminRedirect("/admin/credentials/new")).toBe("/settings");
    // 技能的旧地址归 SETTINGS_MOVES（U23–U25），这张表不再写它。
    expect(personalAdminRedirect("/admin/skills/new")).toBe("/settings");
    // 审计的旧地址归 SETTINGS_MOVES（U48），这张表不再写它。
    expect(personalAdminRedirect("/admin/audit")).toBe("/settings");
    // 电脑页的旧地址归 SETTINGS_MOVES（U51），这张表不再写它。
    expect(personalAdminRedirect("/admin/computers")).toBe("/settings");
    expect(personalAdminRedirect("/admin/enterprise")).toBe("/settings");
    expect(personalAppsAddress("/arcade/")).toBe(
      "/settings/connections/apps/browse/arcade",
    );
    // 空的余下部分是连接列表本身，不再先去旧的 /connections 再转一跳（Task 21 审查 Minor 1）。
    expect(personalAppsAddress("")).toBe("/settings/connections/apps");
    expect(personalAppsAddress("/")).toBe("/settings/connections/apps");
    expect(personalAppsAddress("notion/tools/search")).toBe(
      "/settings/connections/apps/notion/tools/search",
    );
  });
});
