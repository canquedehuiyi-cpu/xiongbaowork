/**
 * 一轮被停下（不是真出错）的三种原因，以及它们在界面上的说法（设计稿 2026-11-25-borrowed-improvements 5.2）。
 *
 * 前后端共用这一处：服务器的卡片流水句子（`server/src/tasks/events.ts`）、浏览器的卡片历史
 * （`app/src/lib/tasks/delivery.ts`）、失败交接的「停在哪」（`server/src/tasks/failure-handoff.ts`）和
 * 复盘日志的错误类别（`server/src/learning/retrospect.ts`）。
 *
 * 两句英文常量是 headless 运行（`toolkit/src/headless-tools.ts`）抛出的错误原文，也定义在这里：toolkit 依赖
 * shared，shared 不依赖 toolkit，浏览器也能从这里读到它们。
 */

/**
 * What a person reads when a Bot's stream ends with neither an answer nor an error.
 *
 * It used to read "Remote agent ended without a terminal event.", in red under the message: seen on
 * XiongBao Desktop when the LangGraph harness died on a provider's refusal it did not catch. The
 * harness now ends every run with an error of its own, so this is for a Bot that still does not.
 */
export const RUN_ENDED_EARLY =
  "The Bot stopped before it finished answering. Try again.";

/** What the run's error says when a turn used up its rounds of tool calls. A host may recognise it. */
export const SEGMENT_LIMIT_MESSAGE =
  "The headless tool continuation limit was reached.";

/** 提前结束、步数到顶、超时。 */
export type RunStopReason = "ended_early" | "segment_limit" | "timeout";

/** 例行任务、子代理到时被停下时的错误：「The routine's turn was stopped after 1500s.」。 */
const TIMEOUT = /stopped after (\d+)s/;

/**
 * 一轮的错误文字是不是「被停下」，是哪一种。错误外面可以再包一层前缀（如子代理的
 * 「The subagent did not finish: …」）。不是停下（真出错）为 null。
 */
export function runStopReasonOf(
  error: string,
): { reason: RunStopReason; seconds?: number } | null {
  if (error.includes(RUN_ENDED_EARLY)) return { reason: "ended_early" };
  if (error.includes(SEGMENT_LIMIT_MESSAGE)) return { reason: "segment_limit" };
  const timeout = TIMEOUT.exec(error);
  if (timeout) return { reason: "timeout", seconds: Number(timeout[1]) };
  return null;
}

/** 停下的原因念给人听：提前结束、步数到顶、超时 N 秒（不知道秒数时只说超时）。 */
export function runStopText(stop: {
  reason: RunStopReason;
  seconds?: number;
}): string {
  switch (stop.reason) {
    case "ended_early":
      return "提前结束";
    case "segment_limit":
      return "步数到顶";
    case "timeout":
      return stop.seconds === undefined ? "超时" : `超时 ${stop.seconds} 秒`;
  }
}
