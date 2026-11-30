import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import {
  RUN_ENDED_EARLY,
  SEGMENT_LIMIT_MESSAGE,
} from "@xiongbao/shared/run-stop";
import { type EventLine, eventLine } from "@/lib/tasks/delivery";
import { EventLineText } from "@/routes/_authed/_app/tasks.$taskId";
import { settleReactWork } from "./settle-react-work";

/**
 * 卡片历史里一轮的结局（借鉴改进 PR 2，规格 §5.2）：被停下（提前结束、步数到顶、超时）念成「这一轮被停下了：
 * <原因>」，不用 warn 样式；真出错的照旧是琥珀色的「这一轮出错了」。
 */
let registeredHere = false;

beforeAll(() => {
  if (!("document" in globalThis)) {
    GlobalRegistrator.register({ url: "http://localhost/" });
    registeredHere = true;
  }
});

afterEach(() => {
  cleanup();
});

afterAll(async () => {
  if (!registeredHere) return;
  await settleReactWork();
  GlobalRegistrator.unregister();
});

const lineOf = (detail: Record<string, unknown>): EventLine => {
  const line = eventLine(
    { kind: "run_failed", actor: "system", detail },
    {
      now: new Date(),
      title: "整理本周发票",
      nameOf: () => "分析员",
      agentId: "agent-analyst",
    },
  );
  if (!line) throw new Error("run_failed 应该念成一行");
  return line;
};

test("三种停下各念成「这一轮被停下了：<原因>」，没有 warn 和技术细节", () => {
  expect(lineOf({ error: SEGMENT_LIMIT_MESSAGE })).toEqual({
    text: "这一轮被停下了：步数到顶",
  });
  expect(lineOf({ error: RUN_ENDED_EARLY })).toEqual({
    text: "这一轮被停下了：提前结束",
  });
  expect(
    lineOf({
      error:
        "The subagent did not finish: The routine's turn was stopped after 90s.",
    }),
  ).toEqual({ text: "这一轮被停下了：超时 90 秒" });
});

test("真出错的照旧是 warn 的「这一轮出错了」，原文折叠在技术细节里", () => {
  expect(lineOf({ error: "ECONNRESET" })).toEqual({
    text: "",
    warn: "这一轮出错了",
    rest: "",
    technical: "ECONNRESET",
  });
  expect(lineOf({ error: "模型连接中断了" })).toEqual({
    text: "",
    warn: "这一轮出错了",
    rest: "：模型连接中断了",
  });
});

test("被接替、换人不受影响", () => {
  expect(
    lineOf({ reason: "superseded", error: SEGMENT_LIMIT_MESSAGE }),
  ).toEqual({ text: "这一轮被后来的一轮接替了" });
  expect(lineOf({ reason: "reassigned" })).toEqual({
    text: "换人接手，原来那一轮停下了",
  });
});

test("卡片历史里：停下的一行不带 warn 样式，出错的一行带", () => {
  const stopped = render(
    <EventLineText line={lineOf({ error: SEGMENT_LIMIT_MESSAGE })} />,
  );
  expect(stopped.container.textContent).toBe("这一轮被停下了：步数到顶");
  expect(stopped.container.querySelector("b")).toBeNull();
  expect(stopped.container.querySelector("details")).toBeNull();
  stopped.unmount();

  const failed = render(
    <EventLineText line={lineOf({ error: "ECONNRESET" })} />,
  );
  const warn = failed.container.querySelector("b");
  expect(warn).not.toBeNull();
  expect(warn?.textContent).toBe("这一轮出错了");
  expect(warn?.className).toContain("text-(--wb-amber)");
  expect(failed.container.textContent?.startsWith("这一轮出错了")).toBe(true);
  expect(failed.container.querySelector("details")?.textContent).toContain(
    "ECONNRESET",
  );
});
