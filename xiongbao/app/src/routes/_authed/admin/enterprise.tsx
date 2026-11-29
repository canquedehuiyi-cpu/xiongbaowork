import {
  IconChevronRight,
  IconToggleRight,
  IconUsersGroup,
} from "@tabler/icons-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { setCapabilityMutationOptions } from "@/lib/enterprise/mutations";
import {
  type CapabilitySetting,
  type EnterpriseOverview,
  enterpriseOverviewQueryOptions,
} from "@/lib/enterprise/queries";
import { CAPABILITY_NAMES } from "@/lib/settings/capability-names";
import { queryClient } from "@/query-client";

// M4: 待接入 上游已把本页各分区拆到 权限/模型提供方/身份提供方/电脑/插件/自动学习/审计 页，并把 /admin/enterprise 重定向到 /admin；fork 保留本页，与新页有重复的设置项（网络与闲置电脑已搬到 设置 › 电脑与设备；模型白名单与用量并进 设置 › 员工与模型 › 团队的模型，O11–O13；MCP 服务器搬到 设置 › 连接与技能 › 连接，O09、O10；登录搬到 设置 › 团队管理 › 登录，O02–O04）。
// 地址 /admin/enterprise 由 U57 转到团队管理，这一页已经打不开；剩下的能力两节（O05、O06）与权限同数据，随 Task 28 删除本文件。
export const Route = createFileRoute("/_authed/admin/enterprise")({
  component: EnterprisePage,
});

function EnterprisePage() {
  const overview = useQuery(enterpriseOverviewQueryOptions());
  const setCapability = useMutation(setCapabilityMutationOptions(queryClient));
  const failure = setCapability.error;

  return (
    <PageShell
      description="成员能用什么。每次改动都会进入审计记录。"
      title="企业管控"
    >
      {failure ? (
        <p className="mt-4 text-destructive text-sm" role="alert">
          {failure.message}
        </p>
      ) : null}
      {overview.isPending ? null : overview.error ? (
        <p className="mt-4 text-destructive text-sm" role="alert">
          读不到企业管控设置。
        </p>
      ) : (
        <EnterpriseSections
          data={overview.data}
          onCapability={(capability, allowed) =>
            setCapability.mutate({
              scopeKind: "organization",
              scopeId: "",
              capability,
              allowed,
            })
          }
          saving={setCapability.isPending}
        />
      )}
    </PageShell>
  );
}

function EnterpriseSections({
  data,
  onCapability,
  saving,
}: {
  data: EnterpriseOverview;
  onCapability: (
    capability: CapabilitySetting["capability"],
    allowed: boolean,
  ) => void;
  saving: boolean;
}) {
  const [overridesOpen, setOverridesOpen] = useState(false);
  const overrideCount = data.capabilities.reduce(
    (count, capability) =>
      count +
      Object.keys(capability.roles).length +
      Object.keys(capability.groups).length,
    0,
  );

  return (
    <>
      <PageSection
        description="开关作用于整个组织。可以给角色设不同的答案，也可以给目录分组授予组织层面关掉的能力。"
        title="能力"
      >
        <PageRows>
          {data.capabilities.map((capability) => {
            const effective = capability.organization ?? capability.default;
            return (
              <div key={capability.capability}>
                <Item size="sm">
                  <ItemMedia variant="icon">
                    <IconToggleRight />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>
                      {CAPABILITY_NAMES[capability.capability].title}
                    </ItemTitle>
                    <ItemDescription>
                      {effective
                        ? CAPABILITY_NAMES[capability.capability].description
                        : "除非角色或分组授予，否则谁都不能用。"}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Switch
                      aria-label={CAPABILITY_NAMES[capability.capability].title}
                      checked={effective}
                      disabled={saving}
                      onCheckedChange={(checked) =>
                        onCapability(capability.capability, checked)
                      }
                    />
                  </ItemActions>
                </Item>
                <Separator />
              </div>
            );
          })}
          <Item
            render={
              <button onClick={() => setOverridesOpen(true)} type="button" />
            }
            size="sm"
          >
            <ItemMedia variant="icon">
              <IconUsersGroup />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>按角色和分组覆盖</ItemTitle>
              <ItemDescription>
                {overrideCount === 0
                  ? "无：所有人都按上面的开关"
                  : `已设置 ${overrideCount} 项`}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <IconChevronRight className="size-4 text-muted-foreground" />
            </ItemActions>
          </Item>
        </PageRows>
      </PageSection>

      <OverridesDialog
        data={data}
        onOpenChange={setOverridesOpen}
        open={overridesOpen}
      />
    </>
  );
}

type Tri = "inherit" | "on" | "off";

function OverridesDialog({
  data,
  open,
  onOpenChange,
}: {
  data: EnterpriseOverview;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const setCapability = useMutation(setCapabilityMutationOptions(queryClient));
  const scopes: { kind: "role" | "group"; id: string; label: string }[] = [
    { kind: "role", id: "admin", label: "管理员" },
    { kind: "role", id: "user", label: "成员" },
    ...data.groups.map((group) => ({
      kind: "group" as const,
      id: group,
      label: `分组：${group}`,
    })),
  ];
  const [scopeIndex, setScopeIndex] = useState(0);
  const scope = scopes[scopeIndex] ?? scopes[0];

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>按角色和分组覆盖</DialogTitle>
        </DialogHeader>
        <DialogBody className="mt-4 space-y-4 overflow-y-auto">
          <Select
            onValueChange={(value) => setScopeIndex(Number(value))}
            value={String(scopeIndex)}
          >
            <SelectTrigger aria-label="范围">
              <SelectValue>{scope?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {scopes.map((candidate, index) => (
                  <SelectItem
                    key={`${candidate.kind}:${candidate.id}`}
                    value={String(index)}
                  >
                    {candidate.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-xs">
            {scope?.kind === "group"
              ? "分组只能放宽：“授予”会让分组成员获得这项能力，即使组织层面关掉了。"
              : "角色的设置会替换组织开关，对拥有该角色的所有人生效。"}
          </p>
          {scope
            ? data.capabilities.map((capability) => {
                const stored =
                  scope.kind === "role"
                    ? capability.roles[scope.id as "admin" | "user"]
                    : capability.groups[scope.id];
                const value: Tri =
                  stored === undefined ? "inherit" : stored ? "on" : "off";
                return (
                  <div
                    className="flex items-center justify-between gap-4"
                    key={capability.capability}
                  >
                    <Label>
                      {CAPABILITY_NAMES[capability.capability].title}
                    </Label>
                    <Select
                      onValueChange={(next) =>
                        setCapability.mutate({
                          scopeKind: scope.kind,
                          scopeId: scope.id,
                          capability: capability.capability,
                          allowed: next === "inherit" ? null : next === "on",
                        })
                      }
                      value={value}
                    >
                      <SelectTrigger
                        aria-label={`${scope.label}的${CAPABILITY_NAMES[capability.capability].title}`}
                        className="w-36"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="inherit">继承</SelectItem>
                          <SelectItem value="on">
                            {scope.kind === "group" ? "授予" : "开"}
                          </SelectItem>
                          {scope.kind === "role" ? (
                            <SelectItem value="off">关</SelectItem>
                          ) : null}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                );
              })
            : null}
          {setCapability.error ? (
            <p className="text-destructive text-sm" role="alert">
              {setCapability.error.message}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter className="mt-4">
          <Button onClick={() => onOpenChange(false)} size="sm" type="button">
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
