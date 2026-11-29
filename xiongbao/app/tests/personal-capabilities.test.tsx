import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, within } from "@testing-library/react";
import { CapabilitiesShell } from "@/components/capabilities/capabilities-shell";
import { deploymentKeys } from "@/lib/deployment/queries";
import { settleReactWork } from "./settle-react-work";

beforeAll(() => GlobalRegistrator.register());
afterEach(cleanup);
afterAll(async () => {
  await settleReactWork();
  GlobalRegistrator.unregister();
});

function draw(edition: "team" | "personal", at: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(deploymentKeys.capabilities(), {
    generativeUi: true,
    selfHostBanner: false,
    localEvaluation: edition === "personal",
    edition,
  });
  const root = createRootRoute({ component: Outlet });
  const page = (path: string) =>
    createRoute({
      getParentRoute: () => root,
      path,
      component: () => <CapabilitiesShell>body</CapabilitiesShell>,
    });
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [at] }),
    routeTree: root.addChildren([
      page("/capabilities/knowledge"),
      page("/capabilities/memory"),
    ]),
  });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

// 技能搬进了 设置 › 连接与技能 › 技能（A53，Task 24），不再画能力的外壳；这里拿知识库量。
test("in the personal edition, a capability tab is its own page that goes back to 人才市场", async () => {
  const view = draw("personal", "/capabilities/knowledge");
  expect(await view.findByRole("heading", { name: "知识库" })).toBeTruthy();
  expect(
    view.getByRole("button", { name: /人才市场/ }).getAttribute("href"),
  ).toBe("/bots");
  expect(view.queryByRole("navigation", { name: "能力" })).toBeNull();
});

test("the team edition keeps the 能力 page and its tabs", async () => {
  const view = draw("team", "/capabilities/knowledge");
  expect(await view.findByRole("heading", { name: "能力" })).toBeTruthy();
  const tabs = view.getByRole("navigation", { name: "能力" });
  expect(
    within(tabs)
      .getByRole("link", { name: "知识库" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(within(tabs).queryByRole("link", { name: "技能" })).toBeNull();
});
