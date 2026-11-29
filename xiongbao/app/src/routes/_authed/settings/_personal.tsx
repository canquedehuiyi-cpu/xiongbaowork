import { createFileRoute, Outlet } from "@tanstack/react-router";
import { personalOnly } from "@/lib/edition-guard";

/**
 * What the personal edition keeps of Admin: the credentials pages, under Settings because there is
 * no Admin to hold them. (Its computer is a section of 电脑与设备 now; its apps are under 设置 › 连接与
 * 技能 › 连接, and the old `/settings/plugins/*` addresses go there by U16; its skills are the 技能管理
 * section of 设置 › 连接与技能 › 技能, and `/settings/skills/*` goes there by U26–U28.)
 *
 * Pathless, so it adds a guard and no segment. The team edition has these pages under Admin and
 * nowhere else, so an address here sends it back to Settings; so does a deployment whose edition
 * could not be read, which is the team edition's answer too (`personalOnly` reads it that way).
 */
export const Route = createFileRoute("/_authed/settings/_personal")({
  beforeLoad: personalOnly("/settings"),
  component: Outlet,
});
