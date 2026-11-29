import { IconChevronRight, IconSlash } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PageRows } from "@/components/layout/page-shell";
import { SettingsSection } from "@/components/settings/settings-section";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import { pluginsPageQueryOptions } from "@/lib/plugins/queries";

/**
 * 连接与技能的「技能」一节（spec §5.3.4 `#skills`）：一行「你写的 N 个 · 团队的 M 个」，进子页
 * `/settings/connections/skills`。分法同子页里的「我的」「部署」：你写的是归你的那些，团队的是管理员为整个部署写的
 * （没有主人）。管理员读到的别人的个人技能两边都不算，同子页。所有人都有。
 */
export function SkillsSection() {
  const plugins = useQuery(pluginsPageQueryOptions());
  const me = useQuery(currentUserQueryOptions());
  const skills = plugins.data?.skills ?? [];
  const meId = me.data?.id;
  const counts =
    plugins.data && meId !== undefined
      ? {
          yours: skills.filter((skill) => skill.ownerUserId === meId).length,
          team: skills.filter((skill) => skill.ownerUserId === null).length,
        }
      : null;
  return (
    <SettingsSection id="skills" title="技能">
      <PageRows>
        <Item render={<Link to="/settings/connections/skills" />} size="sm">
          <ItemMedia variant="icon">
            <IconSlash />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>技能</ItemTitle>
            <ItemDescription>
              {plugins.error
                ? "读不到技能。"
                : counts === null
                  ? "技能是员工照着做的具名指令。"
                  : `你写的 ${counts.yours} 个 · 团队的 ${counts.team} 个`}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <IconChevronRight className="size-4 text-muted-foreground" />
          </ItemActions>
        </Item>
      </PageRows>
    </SettingsSection>
  );
}
