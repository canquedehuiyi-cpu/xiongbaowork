import { describe, expect, test } from "bun:test";
import { appSources, stripComments } from "./i18n-accessible";

/*
 * 一个设置一个名字（spec §5.8、§10.3）：改名清单左列的旧名不再出现在 `app/src` 的**界面字符串**里。
 * 只扫用户读得到的字：JSX 文字，以及 title / label / aria-label / placeholder 的整段字面量
 * （属性写法 `title="…"` 和对象字段 `label: "…"` 都算）。注释、标识符、错误信息常量不扫。
 * 写法同 glossary-terms.test.ts：只按字面包含判断。
 */

/** 旧名。后续 PR 把自己改掉的名字追加到这里（§5.8 左列）。 */
const RETIRED: readonly string[] = [
  "偏好设置",
  "我的电脑",
  "我的设备",
  "全部高级设置",
  "做任何改动前都先问我",
  "员工动手之前",
  "自动审核",
  "在你电脑上执行命令",
  // 「审批」改「待审批」（§5.8）只在作页标题、侧栏和磁贴的名字时才算旧名，而「审批」是「审批与安全」等
  // 的子串，按字面包含无法单独扫，所以只收下面两条随 `/approvals` 里的团队设置一起删掉的旧标签。
  "允许成员设置个人规则",
  "成员电脑上执行命令的上限",
  // 员工与模型（Task 19）：白名单只叫「只用允许的模型」，页叫员工与模型、节叫团队的模型。
  "模型白名单",
  "模型提供方",
  "模型与套餐",
  // 界面组件（Task 20）：设置里的「组件展示」、能力里的「组件」页签并进 员工与模型 › 界面组件。
  "组件展示",
  // 连接（Task 21）：管理插件页的「发现插件」与共享组件里的「浏览插件」合成「发现应用」（N22）。「已连接」
  // 「插件」是太多合法说法的子串，不收。
  "发现插件",
  "浏览插件",
  // 应用页（Task 22）：返回按钮两个版本都叫「连接」（§5.8，`pluginsLabel`）。
  "全部连接",
  // 学习、已保存的登录、密钥（Task 25）：侧栏的「密码」、管理页的「凭据」两个版本都叫「已保存的登录」「密钥」，
  // 按钮「添加密钥」、列表「已保存的密钥」。「插件市场」随连接（§5.8）一起退役，「写一个技能」改叫「写一个团队
  // 技能」。「全部连接」「发现插件」「浏览插件」上面已收。
  "密码",
  "凭据",
  "添加凭据",
  "已配置的凭据",
  "已保存的凭据",
  "插件市场",
  "写一个技能",
  // 员工确认卡的旧名（§5.6、T01：标题 Approval → 向你确认；默认按钮 批准 / 拒绝 → 同意 / 不同意）不收进来：
  // 「Approval」是大量标识符的子串，JSX 文字的量具会把代码片段读成界面字符串；「批准」「拒绝」在系统审批卡
  // 和访问申请上是合法的。员工卡的标题和按钮词由 approval-card-distinction.test.tsx 管。
];

type Kept = { file: string; text: string; reason: string };

/**
 * 合法保留的说法：`text` 是含旧名的那段界面字符串的全文（去掉首尾空白）。
 * 例：节名「我的设备」、「从我的电脑招」（5.8：页与入口改叫电脑与设备，节名保留我的设备）。
 */
const KEPT: readonly Kept[] = [
  {
    file: "app/src/components/manage/new-credential-page.tsx",
    text: "模型提供方的密钥，或连接器登录用的密钥。",
    reason:
      "添加密钥页「类型」的说明：说的是哪家模型服务商的密钥，不是改名清单里的「模型提供方」页（§5.8 那一行改的是页名与磁贴名）",
  },
  // 「密码」退役的是侧栏和页名（§5.8：改叫已保存的登录）。下面几处说的是密码这样东西本身，不是那一页。
  {
    file: "app/src/routes/_authed/settings/connections/logins.tsx",
    text: "这个工作区关闭了密码保存。已有的登录信息会保留，但不会再提供。",
    reason:
      "已保存的登录子页在工作区关了密码保存时的空态，spec §5.3.4、I03 要求原样不变",
  },
  {
    file: "app/src/routes/sign.tsx",
    text: "密码",
    reason: "登录页的密码输入框（标签与占位字），说的是账号密码",
  },
  {
    file: "app/src/routes/sign.tsx",
    text: 'aria-label="密码" onChange=',
    reason: "登录页密码输入框的读屏名（量具把属性读进了 JSX 文字），同上",
  },
  {
    file: "app/src/routes/sign.tsx",
    text: 'placeholder="密码" required type="password" value=',
    reason: "登录页密码输入框的占位字（量具把属性读进了 JSX 文字），同上",
  },
  {
    file: "app/src/routes/sign.tsx",
    text: "密码至少",
    reason: "登录页对密码长度的提示，同上",
  },
  {
    file: "app/src/components/passwords/sign-in-form.tsx",
    text: "密码",
    reason: "帮员工登录网站的表单里的密码输入框，说的是那个网站的密码",
  },
  {
    file: "app/src/components/browser/browser-bar.tsx",
    text: "Cookie、保存的密码和浏览记录都会被清除，所有网站都要重新登录。",
    reason: "清空员工浏览器时会清掉浏览器自己记住的密码，不是已保存的登录",
  },
  {
    file: "app/src/components/computer/computer-terminal.tsx",
    text: "点击终端就能输入。你交还之前，员工会一直等着。终端里的命令以员工的身份运行，员工之后也能看到你在这里留下的东西，不要在这里输入密码或密钥。",
    reason: "提醒别在终端里输入密码这样东西，不是页名",
  },
  {
    file: "app/src/components/resources/projects-section.tsx",
    text: "地址里不要带密码或令牌。私有仓库请在这台设备上配置 SSH 密钥或 Git 登录信息，代码由设备拉取，服务器不会连接仓库。",
    reason: "提醒仓库地址里别带密码这样东西，不是页名",
  },
  {
    file: "app/src/components/approvals/team-settings.tsx",
    text: "密码和登录信息",
    reason:
      "团队审批里一类动作的名字（kind credentials：改密码和登录信息总是交给本人），不是已保存的登录那一页",
  },
  {
    file: "app/src/routes/_authed/settings/approvals/guidance.tsx",
    text: "内置的安全规则永远优先：删除、对外发送、分享、公开发布每次都要先问，只能「允许一次」；付款、改密码和登录信息、改安全设置总是交给本人去做。指引改变不了这些。",
    reason: "引用上面那一类动作的名字「密码和登录信息」，同上",
  },
  {
    file: "app/src/components/settings/my-devices.tsx",
    text: "我的设备",
    reason:
      "§5.8：页与入口改叫电脑与设备，电脑与设备页第一节（#my-devices）的节名保留「我的设备」",
  },
  {
    file: "app/src/components/bots/bots-page.tsx",
    text: "从我的电脑招",
    reason:
      "招人页签的名字（?source=computer，外部员工 Task 10），说的是从本人电脑上招智能体，不是 我 菜单里改名的「我的电脑」入口",
  },
  {
    file: "app/src/components/agents/external/hire-from-computer.tsx",
    text: "现在请先在「从我的电脑招」里，把电脑上的智能体招进来。",
    reason: "引用招人页签「从我的电脑招」的名字，同上",
  },
  {
    file: "app/src/skins/xiongbao/contacts.tsx",
    text: "人才市场 · 从我的电脑招",
    reason: "引用招人页签「从我的电脑招」的名字，同上",
  },
];

type UiString = { file: string; number: number; text: string };

const UI_ATTRIBUTE = "(?:title|label|aria-label|placeholder)";
// title="…" / label='…' / title={"…"}，以及对象字段 label: "…"
const ATTRIBUTE_LITERAL = new RegExp(
  String.raw`\b${UI_ATTRIBUTE}(?:=\{?\s*|\s*:\s*)(?:"([^"\n]*)"|'([^'\n]*)'|` +
    "`([^`$\\n]*)`" +
    ")",
  "g",
);
// 两个标签或花括号之间的文字：`>文字<`、`}文字<`、`>文字{`
const JSX_TEXT = /[>}]([^<>{}]*)(?=[<{])/g;

function lineOf(code: string, index: number): number {
  return code.slice(0, index).split("\n").length;
}

/** 一份源码里的界面字符串（已去注释）。 */
export function uiStringsIn(file: string, source: string): UiString[] {
  const code = stripComments(source);
  const found: UiString[] = [];
  for (const match of code.matchAll(ATTRIBUTE_LITERAL)) {
    const text = (match[1] ?? match[2] ?? match[3] ?? "").trim();
    if (text)
      found.push({ file, number: lineOf(code, match.index ?? 0), text });
  }
  for (const match of code.matchAll(JSX_TEXT)) {
    const text = (match[1] ?? "").replace(/\s+/g, " ").trim();
    if (text)
      found.push({ file, number: lineOf(code, match.index ?? 0), text });
  }
  return found;
}

function retiredHits(
  strings: UiString[],
  retired: readonly string[],
): (UiString & { word: string })[] {
  return strings.flatMap((entry) =>
    retired
      .filter((word) => entry.text.includes(word))
      .map((word) => ({ ...entry, word })),
  );
}

describe("量具自检：小样本", () => {
  const sample = [
    "// 偏好设置 在注释里",
    "/* 我的设备 在块注释里 */",
    "const 我的电脑 = 1;",
    "export const a = <h1>偏好设置</h1>;",
    'export const b = <Tab title="我的设备" />;',
    'export const c = <Item label={"我的电脑"} />;',
    'const d = { label: "偏好设置页" };',
    'export const e = <i aria-label="干净" />;',
    "export const f = <p>{n} 台我的电脑</p>;",
    'throw new Error("偏好设置没读到");',
  ].join("\n");
  const hits = retiredHits(uiStringsIn("x.tsx", sample), [
    "偏好设置",
    "我的设备",
    "我的电脑",
  ]);

  test("抓得到 JSX 文字、title、label={…}、label: 字段、花括号后的文字", () => {
    expect(
      [...hits]
        .sort((a, b) => a.number - b.number)
        .map((hit) => [hit.number, hit.word, hit.text]),
    ).toEqual([
      [4, "偏好设置", "偏好设置"],
      [5, "我的设备", "我的设备"],
      [6, "我的电脑", "我的电脑"],
      [7, "偏好设置", "偏好设置页"],
      [9, "我的电脑", "台我的电脑"],
    ]);
  });

  test("忽略注释、标识符和错误信息常量", () => {
    const lines = new Set(hits.map((hit) => hit.number));
    for (const ignored of [1, 2, 3, 10]) expect(lines.has(ignored)).toBe(false);
  });
});

describe("界面字符串里没有旧名", () => {
  const strings = appSources()
    .filter(({ file }) => file.endsWith(".tsx"))
    .flatMap(({ file, source }) => uiStringsIn(file, source));
  const hits = retiredHits(strings, RETIRED);
  const isKept = (hit: { file: string; text: string }) =>
    KEPT.some((kept) => kept.file === hit.file && kept.text === hit.text);

  test("量具没有扫空：能读出大量界面字符串", () => {
    expect(strings.length).toBeGreaterThan(500);
  });

  test("旧名没有空串、没有重复", () => {
    expect(RETIRED.every((word) => word.trim().length > 0)).toBe(true);
    expect(new Set(RETIRED).size).toBe(RETIRED.length);
  });

  test("没有旧名落在保留清单之外", () => {
    const offenders = hits
      .filter((hit) => !isKept(hit))
      .map(
        (hit) =>
          `${hit.file}:${hit.number}: 「${hit.word}」 in 「${hit.text}」`,
      );
    expect(offenders).toEqual([]);
  });

  test("保留清单只收窄：每条都还对得上一处真实的旧名", () => {
    const stale = KEPT.filter(
      (kept) =>
        !hits.some((hit) => hit.file === kept.file && hit.text === kept.text),
    ).map((kept) => `${kept.file}: ${kept.text}`);
    expect(stale).toEqual([]);
    expect(KEPT.every((kept) => kept.reason.trim().length > 0)).toBe(true);
  });
});
