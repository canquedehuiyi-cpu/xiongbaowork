import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/layout/page-shell";
import { AppsSection } from "@/components/settings/apps-section";
import { useSettingsAudience } from "@/lib/settings/audience";
import { useAnchorScroll } from "@/lib/settings/use-anchor-scroll";

/**
 * 连接与技能（spec §5.3.4）：应用一行进连接子页。后面几节按 PR 陆续落地：应用的有效状态（`#app-status`）、
 * 技能、从对话中学习、登录信息和密钥（4b），落地之前不画，也不留空壳。
 */
export const Route = createFileRoute("/_authed/settings/connections/")({
  component: ConnectionsSettingsPage,
});

function ConnectionsSettingsPage() {
  const audience = useSettingsAudience();
  useAnchorScroll(audience.ready);
  return (
    <PageShell
      description="连接员工代你使用的应用和账号。"
      title="连接与技能"
      width="workbench"
    >
      <AppsSection />
    </PageShell>
  );
}
