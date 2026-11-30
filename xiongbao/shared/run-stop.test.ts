import { expect, test } from "bun:test";
import {
  RUN_ENDED_EARLY,
  runStopReasonOf,
  runStopText,
  SEGMENT_LIMIT_MESSAGE,
} from "./run-stop";

/*
 * 一轮被停下（提前结束、步数到顶、超时）和真出错分开（设计稿 2026-11-25-borrowed-improvements 5.2）。
 * 卡片历史、失败交接、复盘日志都用这一处认。
 */
test("认出三种停下", () => {
  expect(runStopReasonOf(RUN_ENDED_EARLY)).toEqual({ reason: "ended_early" });
  expect(runStopReasonOf(SEGMENT_LIMIT_MESSAGE)).toEqual({
    reason: "segment_limit",
  });
  expect(
    runStopReasonOf("The routine's turn was stopped after 1500s."),
  ).toEqual({ reason: "timeout", seconds: 1500 });
  expect(
    runStopReasonOf(
      "The subagent did not finish: The routine's turn was stopped after 90s.",
    ),
  ).toEqual({ reason: "timeout", seconds: 90 });
  expect(runStopReasonOf("ECONNRESET")).toBeNull();
});

test("外面包了一层前缀也认得出", () => {
  expect(
    runStopReasonOf(`The subagent did not finish: ${SEGMENT_LIMIT_MESSAGE}`),
  ).toEqual({ reason: "segment_limit" });
  expect(runStopReasonOf(`Error: ${RUN_ENDED_EARLY}`)).toEqual({
    reason: "ended_early",
  });
  expect(runStopReasonOf("")).toBeNull();
  expect(runStopReasonOf("stopped after s")).toBeNull();
});

test("说法", () => {
  expect(runStopText({ reason: "timeout", seconds: 1500 })).toBe(
    "超时 1500 秒",
  );
  expect(runStopText({ reason: "timeout" })).toBe("超时");
  expect(runStopText({ reason: "ended_early" })).toBe("提前结束");
  expect(runStopText({ reason: "segment_limit" })).toBe("步数到顶");
});
