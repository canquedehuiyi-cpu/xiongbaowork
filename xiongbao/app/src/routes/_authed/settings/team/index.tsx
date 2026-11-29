import { createFileRoute } from "@tanstack/react-router";
import { CapabilitiesSection } from "@/components/admin/controls/capabilities-section";
import { PageShell } from "@/components/layout/page-shell";
import { TEAM_ADMIN_NOTE } from "@/components/settings/settings-section";
import { IdentityProvidersSection } from "@/components/settings/team/identity-providers-section";
import { SignInSection } from "@/components/settings/team/sign-in-section";
import {
  PeopleSection,
  PlatformSection,
  SetupSection,
} from "@/components/settings/team/team-entry-sections";
import { guardSubpage } from "@/lib/settings/audience";
import { useAnchorScroll } from "@/lib/settings/use-anchor-scroll";

/**
 * 团队管理（spec §5.3.7）：只有团队版管理员进得去，成员和个人版送回 /settings。节的顺序照设计稿：成员、权限、
 * 登录、身份提供方、平台、部署设置。原来分散在管理后台的成员、权限、身份提供方、平台管理几页和企业管控的
 * 「登录」一节；旧地址由 `SETTINGS_MOVES` 的 U18、U54–U60 转来（带锚点的落到对应一节）。
 *
 * 整页都是管理员的设置，所以「只有管理员看得到。改动对所有成员生效。」放在页头说一次，不在每节重复。
 */
export const Route = createFileRoute("/_authed/settings/team/")({
  beforeLoad: guardSubpage("team-admin", "/settings"),
  component: TeamSettingsPage,
});

function TeamSettingsPage() {
  // 守卫放进来的就是团队版管理员，节不再等受众；锚点在节画出来后滚过去。
  useAnchorScroll(true);
  return (
    <PageShell description={TEAM_ADMIN_NOTE} title="团队管理">
      <PeopleSection />
      <CapabilitiesSection />
      <SignInSection />
      <IdentityProvidersSection />
      <PlatformSection />
      <SetupSection />
    </PageShell>
  );
}
