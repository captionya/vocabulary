# RULES · vocabulary v1.5
契约层。改这里＝升版本、写迁移、跑完整验收。界面长什么样不写在这里。

## 0 规格边界

项目文档分四层，各有各的改动成本：

| 文件 | 管什么 | 改了要做什么 |
| --- | --- | --- |
| RULES.md | 数据、密钥、请求、确认、错误格式 | 升数据库版本、写迁移、全量验收 |
| SPEC.md | 用户看得见的行为（入口、状态、空态） | 加/改一条编号要求，RULES 不动 |
| DESIGN.md | 审美原则、形态、底线 | 随时改，不进版本 |
| tokens.css | 所有数值的唯一来源 | 先加变量再引用，组件不写死 |

一次改动该动哪儿，只问三句：

1. 动数据结构、密钥、请求拼装、确认流程？→ 改 RULES，升版本，写迁移，全量验收。
2. 新增或删除用户看得见的行为？→ 改 SPEC，加一条编号；RULES 不动。
3. 只是形态、间距、颜色、图标、动效、文案？→ 只动 DESIGN／tokens／strings，规格一个字不改。

## 1 硬规则（12 条）

1. 所有和模型有关的东西（提示词、预设、请求拼装、流解析）只在 \`src/ai.js\`；其他模块不得直接请求模型。
2. 所有读写数据只走 \`src/storage.js\`；结构变更必须升版本并写迁移。
3. 仓库不出现任何密钥；key 与访问口令只存用户浏览器，导出备份不含。
4. 颜色、字号、间距、圆角、动效只在 \`tokens.css\` 定义；组件不写死数值（含 SVG 尺寸以外的任何 px）。
5. 删除、更换/删除 key、清空数据都要两步确认并写明数量。唯一例外：对话里"重新生成"会删掉后面的消息，不弹确认。
6. 缓存联网优先；设置页显示构建注入的版本号，禁止手写。
7. 发音走独立模块；V1 不实现发音。
8. 错误＝一句话点明具体原因＋可展开的原始报错；不写建议。
9. 界面文案集中在 \`strings.js\`，键名固定；允许中英混排，但同一位置只用一种语言，不混写。
10. 技术栈固定 Vite + Preact + JSDoc；唯一允许的额外依赖是 Markdown 解析库、ts-fsrs@5.4.2（仅用于 FSRS 复习调度）与 @capacitor/local-notifications@9.0.1（仅用于 Android 本地复习提醒），必须过滤 HTML、不执行脚本；不得引入图表库。
11. 提示词：首轮只在首轮请求发一次；个人提示词每轮作为系统消息带上、不入库；两者都可为空。
12. SPEC 不写像素和排布顺序；界面数值一律进 tokens。SPEC 里禁止"暂定"的具体数值。

## 2 数据契约（本轮不改）

结构与 v1.4 第八章完全一致，数据库版本保持 2，**本轮不做任何迁移**：

- entries：id、status（pending／explained／failed）、bookId、createdAt、updatedAt、schemaVersion、word、occurrences[]、note、back、backEdited、source（服务／型号／时间／首轮提示词快照）、复习状态。
- entry.fsrs 为 FSRS 可选字段，不升数据库版本、不建索引，随 entries 原样存取与备份。
- messages：id、entryId、role、content、model、createdAt。
- reviewLog：id、entryId、时间、模式、结果（known／unknown／reset）、sessionId。
- books、deletions（墓碑）、settings、密钥（每服务一个 key ＋ 代理口令）。
- 索引：entries 的下次到期日／状态／bookId；messages、reviewLog 的 entryId；deletions 的 id。
- 去重：单词小写去首尾空格精确匹配，只追加出处，不新建卡片、不重调 AI。
- settings 表新增 reviewReminderEnabled / reviewReminderTime 两个键；不改 entries、reviewLog 结构与数据库版本。

## 3 接口契约（本轮不改）

- 入口三个：发送首轮、发送对话、测试连接，均返回文字流。
- 请求体字段：service、model、messages、stream、max_tokens、temperature、关闭思考字段。
- 代理白名单：gemini、glm、deepseek、doubao，目标地址写死。
- 错误分类：网络不通／限流或额度／5xx／其余 4xx（含口令错）；90 秒无数据视为中断。

## 4 本轮明确禁止

- 不改数据模型、数据库版本、迁移。
- 不改 \`ai.js\`、\`functions/api/chat.js\` 的任何行为。
- 本单唯一例外为 ts-fsrs@5.4.2 与 @capacitor/local-notifications@9.0.1；不新增其他运行时依赖；不引入图表库或新框架。
- 不删对话页顶部的备份提醒。
- 不改复习算法、复习日志写法。
- 不把原型里的示例词条写进代码。