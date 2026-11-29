import { expect, test } from "bun:test";
import { NAVIGATION, railForPath } from "@/lib/navigation";

const RAILS = ["msg", "contacts", "work", "me"];

test("每个导航项都有入口归属", () => {
  for (const item of NAVIGATION) expect(RAILS).toContain(item.rail);
});

const CASES: [string, string][] = [
  ["/", "msg"],
  ["/channel/x", "msg"],
  ["/group/x", "msg"],
  ["/channel/new", "msg"],
  ["/bots", "contacts"],
  ["/bots/a/setup", "contacts"],
  ["/assemble/a", "contacts"],
  ["/contacts", "contacts"],
  ["/tasks", "work"],
  ["/autonomous", "work"],
  ["/reachability", "work"],
  ["/capabilities/skills", "work"],
  ["/settings/connections", "me"],
  ["/settings/connections/apps", "me"],
  // 应用页、工具页、目录页搬进连接子页下面（Task 22）：和连接子页一样亮「我」。
  ["/settings/connections/apps/notion", "me"],
  ["/settings/connections/apps/notion/tools/search", "me"],
  ["/settings/connections/apps/browse/composio", "me"],
  ["/pipelines", "work"],
  ["/team-bots", "work"],
  ["/approvals", "work"],
  ["/admin/platform", "work"],
  ["/workbench", "work"],
  ["/settings", "me"],
  ["/settings/plans", "me"],
  ["/me", "me"],
  ["/nowhere", "msg"],
];

test("railForPath 按归属表返回入口", () => {
  for (const [path, rail] of CASES)
    expect([path, railForPath(path)]).toEqual([path, rail]);
});
