import { createFileRoute } from "@tanstack/react-router";
import { AccessRequestInbox } from "@/components/approvals/access-requests";
import { SharedUseRequests } from "@/components/approvals/shared-use-requests";
import { PageShell } from "@/components/layout/page-shell";

export const Route = createFileRoute("/_authed/admin/approvals")({
  component: AdminApprovalsPage,
});

/**
 * 管理 → 审批：待处理的两种申请，员工在对话里替同事申请的应用（访问申请），和共享账号的使用申请。
 * 团队的审批设置和团队规则在 设置 › 审批与安全（Task 10）；这两种待办随 Task 12 去 `/approvals`。
 * 地址已由 SETTINGS_MOVES 的 U42 在 admin 路由的预检里转走（Task 11），这一页只等 Task 12 删除。
 */
function AdminApprovalsPage() {
  return (
    <PageShell
      description="处理共享账号的使用申请和同事替员工提出的访问申请。"
      title="审批"
    >
      <AccessRequestInbox />
      <SharedUseRequests />
    </PageShell>
  );
}
