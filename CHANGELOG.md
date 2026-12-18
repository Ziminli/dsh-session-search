# Changelog / 更新日志

All package version changes must have an entry here before release. Entries are newest first and describe user-visible changes; GitHub releases link back to this file. / 每次插件包版本变更都必须先在此添加条目，按新到旧排列，记录面向用户的变化；GitHub Release 链接回此文件。

Versions 1.2.0–1.2.2 were initially installed only locally and their changes first reached GitHub in **1.2.3**. They are now backfilled as separate historical tags/releases from recovered development snapshots; the existing 1.2.3 tag is unchanged. Each 1.3.x version also has its own tag and release. Earlier private-bundle version numbers are not public-package releases. / 1.2.0–1.2.2 最初仅在本地安装，其改动首次随 **1.2.3** 上传 GitHub；现已从开发快照恢复并补发独立历史标签与 Release，原 1.2.3 标签保持不变。1.3.x 各版本也分别发布，不合并成单一版本。更早的私有包版本号不属于本公开包的发布历史。

## [1.6.0] - 2026-12-18

### Fixed / 修复
- Issue #6a: pressing **Enter** while the find bar was still loading its next page of matches did nothing. The press is now queued and replays automatically once the page lands, so stepping through a long conversation never stalls. / 问题 #6a：查找栏仍在加载下一页匹配时按回车无效。现在该按键会先排队、页面落地后自动续跳，长会话中逐词跳转不再卡住。
- Issue #6b: the in-conversation find bar searched only the final model replies of the conversation. It now also searches your own inputs — the user and steering messages you typed in that conversation — matching what the Chat view renders as input rows; injected context, replacement copies and unmarked intermediate events stay excluded. A message whose rendered text cannot show every counted occurrence (a query matching only a markdown link's URL, for example) yields its invisible positions in one press. / 问题 #6b：会话内查找栏此前只搜索该会话的最终模型回复。现在同时搜索你自己的输入——你在该会话中输入的用户消息与转向消息——与 Chat 视图渲染的输入行一致；注入上下文、替换副本与未标记的中间事件仍不参与。某条消息的渲染文本无法显示全部计数时（例如查询只命中 Markdown 链接的 URL），一次按键即越过该消息所有不可见位置。

## [1.5.0] - 2026-12-15

### Added / 新增
- **Ctrl+F / ⌘F now opens an in-conversation find bar** instead of the full panel while a conversation is visible: a floating VS Code-style bar over the conversation being read. Opening the bar moves keyboard focus into it immediately — a post-commit focus re-assert beats the remounted conversation composer's autofocus, so you can start typing right away. Search in the bar is always live (200 ms debounce) and scoped to what you read — **the final model replies of that one conversation only**: subagent conversations, user inputs, tool outputs, intermediate steps and stored reasoning are excluded, which also keeps the searched text small and fast; escalate to the all-sessions panel to search them. Typing first paints the currently rendered matches in view without scrolling (only the matched rows, not look-alike text in tool bodies), and the counter shows the total. The first **Enter** jumps to the newest occurrence (the last one in the conversation); afterwards **Enter** or the **↓** button steps to the next occurrence down the conversation — toward newer messages, stepping within a reply before crossing to the next reply, wrapping from the newest back around to the oldest — while **Shift+Enter** or **↑** steps up to earlier occurrences, following the browser/VS Code find-bar direction convention. The counter is occurrence-level like a browser find bar: it counts every matching word in the conversation, not just matching replies — a reply containing “Shift” four times contributes 4, not 1 — and shows `current/total` counted in conversation order, while the current occurrence is repainted in the strong accent color over the yellow matches (a `+` suffix means more matches are not loaded yet; stepping up at the oldest loaded match loads the next page). Starting from the newest occurrence keeps the first jump inside the rendered conversation tail instead of the oldest deep history of a long session. **Esc** closes the bar. The bar reuses the panel's Aa/ab/.* match toggles, yellow conversation highlighting and jump machinery, and adds an **All sessions** button that escalates the current query and match options to the all-sessions panel (all content, timeline view). Stepping between matches in the same conversation no longer remounts the conversation: the retained session reference is reused and only the jump target changes. The bar's query is transient — it is not kept after closing. When no conversation is visible, Ctrl+F still opens the panel directly. / **Ctrl+F / ⌘F 在可见对话时改为打开会话内查找栏**，而不是完整面板：在正在阅读的对话上悬浮 VS Code 风格查找栏。打开查找栏时键盘焦点立即落入其中——挂载后的焦点重断言会抢在重新挂载的对话输入框自动聚焦之前生效，可直接开始输入。查找栏始终实时搜索（防抖 200 毫秒），范围仅限正在阅读的内容——**仅该会话的最终模型回复**：子代理会话、用户输入、工具输出、中间步骤与已存思考文本均不参与，搜索文本更小也更快；需要搜索它们时升级到全量面板。输入文字时先标黄当前视口内已渲染的匹配（仅匹配所在的消息行，不误标工具正文里的相似文本），不滚动视图，计数显示总数；首次按**回车**跳到最新一个匹配词（对话中的最后一个），此后**回车**或 **↓** 按钮向对话下方（更新的消息）逐词跳转——同一回复内先逐个前进、再到下一条回复，从最新一个循环回到最老一个，**Shift+回车**或 **↑** 向上跳到更早的匹配词，方向与浏览器/VS Code 查找栏惯例一致；计数与浏览器查找栏一样按“出现次数”计：统计整个会话中每一个匹配词，某条回复里出现 4 次“Shift”就计 4 而不是 1，按对话顺序显示 `当前/总数`，当前匹配词以醒目的强调色叠在黄色匹配之上（带 `+` 后缀表示仍有匹配未加载，在最老已加载匹配处继续向上会加载下一页）。从最新匹配开始，使首次跳转落在已渲染的对话末尾，而不是长会话最老的历史深处。**Esc** 关闭查找栏。查找栏复用面板的 Aa/ab/.* 匹配开关、对话标黄与跳转机制，并新增**全部会话**按钮，将当前文本与匹配选项升级到全量会话面板（全部内容、时间线视图）。同一会话内逐条跳转不再重新挂载对话：复用已保留的会话引用，仅切换跳转目标。查找栏查询只在打开期间保留。当前没有可见对话时，Ctrl+F 仍直接打开面板。
- **Ctrl+Shift+F / ⌘⇧F** always opens the all-sessions panel, mirroring the editor-find versus global-search shortcut split; the panel header kbd hint and both READMEs now describe the hierarchy. The bar determines "the conversation you are reading" without any hidden selected-session API: it injects an unresolved find intent that the mounted conversation shell adopts for the session it is scoped to, and falls back to the panel after 600 ms if nothing adopts. / **Ctrl+Shift+F / ⌘⇧F** 始终打开全量会话面板，对应"编辑器内查找/全局搜索"的快捷键分工；面板标题栏按键提示与两份 README 已同步说明该层级。查找栏不依赖任何隐藏的"当前会话"接口：它注入一个未解析的查找意图，由挂载的对话外壳按其作用域会话认领；600 毫秒内无人认领（无可见对话）则回退打开面板。

## [1.4.3] - 2026-12-15

### Fixed / 修复
- Two successive breakages of the plugin HTTP routes on **DSH 0.3.0-rc** are fixed together (issue #4). First, 0.3.0-rc removed `ctx.connection.requestRejection` from the connection service: route admission moved into the webServer itself, which authenticates every request before dispatching it to a route handler and hands the admitted peer to that handler as its third argument. The 1.4.2 guard called the removed member unconditionally, so every plugin route threw before answering and the panel could not load search settings or conversation lists, surfacing only `Unexpected end of JSON input`. Second, re-running admission manually via `ctx.connection.admit({headers})` — the first attempted fix — still ran outside any try/catch and could throw for the real authenticated browser request, so all three routes died as empty HTTP `400` with the same loading failures. The shared owner guard is now peer-first: when the handler receives the webServer-admitted peer it trusts that decision (non-owner still refused with `403`) and never re-authenticates; DSH ≤ 0.2.x, whose handlers receive no peer argument, keeps the canonical 1.4.2 fence — feature-detected `requestRejection(req)` first, then a full `admit(req)` owner check that still refuses anonymous, admission-rejected and non-owner requests with `401`/`403`. Covered by the new `HTTP guard keeps working without requestRejection (DSH 0.3.0-rc admission)` and `settings route stays guarded and serves owners without requestRejection` tests. / **DSH 0.3.0-rc** 下插件 HTTP 路由的两次连续故障一并修复（issue #4）。其一，0.3.0-rc 从 connection 服务中移除了 `ctx.connection.requestRejection`：路由准入改由 webServer 自身完成，在把请求分发给路由处理函数之前先完成认证，并把准入结果作为该函数的第三个参数传入。1.4.2 的守卫无条件调用这个已移除的成员，导致所有插件路由在应答前抛错，面板无法加载搜索设置与会话列表，只显示 `Unexpected end of JSON input`。其二，第一版修复改为手动执行 `ctx.connection.admit({headers})` 再认证，但该链路位于任何 try/catch 之外，在真实已认证的浏览器请求上仍可能抛错，三个路由以空 `400` 失败，出现同样的加载故障。共用 owner 守卫现改为 peer 优先：处理函数收到 webServer 准入的 peer 时直接信任该决定（非 owner 仍拒绝 `403`）并不再重复认证；DSH ≤ 0.2.x（处理函数不传 peer 参数）保留 1.4.2 的规范防栏——按能力探测先执行 `requestRejection(req)`，再完整 `admit(req)` owner 检查，匿名、被拒绝准入和非 owner 请求仍返回 `401`/`403`。由新增测试 `HTTP guard keeps working without requestRejection (DSH 0.3.0-rc admission)` 与 `settings route stays guarded and serves owners without requestRejection` 覆盖。
- Every route body is wrapped in a total try/catch that answers honest JSON `400`/`500` and appends the stack to `dsh-session-search-diag.log` in the OS temp directory (route + error only, never headers or cookies), so a future admission failure can no longer masquerade as an empty response body. / 每个路由整体包裹 try/catch：失败时如实返回 JSON `400`/`500`，并把堆栈追加到系统临时目录的 `dsh-session-search-diag.log`（仅记录路由与错误，绝不记录请求头或 Cookie），使今后的准入故障不再伪装成空响应体。
- The client now reads every route response as text before parsing JSON, so an empty or non-JSON body (for example the webServer's own plain-text `401`) reports `HTTP <status> (empty response body)` or `HTTP <status> (non-JSON response)` instead of a bare JSON parse error. / 客户端现在先把每个路由响应读取为文本再解析 JSON；空响应体或非 JSON 响应体（例如 webServer 自身的纯文本 `401`）会报告 `HTTP <状态码> (空响应体)` 或 `HTTP <状态码> (非 JSON 响应)`，而不是裸的 JSON 解析错误。

## [1.4.2] - 2026-11-19

### Changed / 变更
- Every HTTP route handler now opens with the canonical DSH guard `ctx.connection.requestRejection(req)` (returning `401`/`403` for untrusted or unauthenticated requests) before the existing owner-peer check via `ctx.connection.admit()`. Behavior is unchanged — `requestRejection` applies the same Host/Origin fence and credential check — but the guard now matches the community catalog's audit convention verbatim. / 每个 HTTP 路由处理函数现在都以 DSH 规范防护 `ctx.connection.requestRejection(req)` 开头（不可信或未认证的请求返回 `401`/`403`），随后保留原有的 `ctx.connection.admit()` owner 身份检查。行为不变——`requestRejection` 施加的是同一套 Host/Origin 防栏与凭据检查——但防护写法现在与社区目录的审计约定逐字一致。

## [1.4.1] - 2026-11-18

### Documentation / 文档
- Document the HTTP route admission guards in both READMEs: every route runs `ctx.connection.admit()` before any work (Host/Origin fence, signed credential, owner peer), verified live against the running GUI. The community catalog's "HTTP routes lack DSH access checks" note was incorrect — the guard has shipped since v1.0.0 and is covered by the `signed-owner HTTP guard` test. / 在两份 README 中补充 HTTP 路由准入防护说明：每个路由在做任何事之前都经 `ctx.connection.admit()` 检查（Host/Origin 防栏、签名凭据、owner 身份），并已在运行中的 GUI 实测验证。社区目录中"HTTP 路由缺少 DSH 访问检查"的说法不实——该防护自 v1.0.0 起随每个版本发布，并由 `signed-owner HTTP guard` 测试覆盖。

## [1.4.0] - 2026-11-18

### Added / 新增
- Cache projected documents across searches, per session and content mode, validated by the catalog stamp (`updatedAt` + `formatStatus`) and the Host's liveness signals. Repeat and refined content searches over large profiles no longer re-read and re-parse every session log per keystroke (issue #3: sequential scans of 400+ cold sessions hit a ~0% Host prepared-observation reuse rate and could exhaust the 4 GB Host heap). Sessions the Host reports live are always read fresh, and a live observation drops the session's cached entry. / 按会话与内容模式跨查询缓存投影文档，以目录行戳（`updatedAt` + `formatStatus`）与宿主活跃信号校验。大配置下反复/逐步细化内容搜索不再每次按键都重读并重解析全部会话日志（issue #3：400+ 冷会话的顺序扫描对宿主预备观察的复用率约为 0，可能耗尽 4 GB 宿主堆内存）。宿主报告为活跃的会话始终现读，活跃观察会丢弃该会话的缓存条目。
- Add a per-scan fresh-read budget (`scanMaxChars`, default 256 MiB of projected text) with `scanTruncated` in the response when a pathological profile stops a scan early; cached sessions never consume the budget, so truncated scans still complete from cache on retry. Fresh reads now yield to the event loop between sessions. / 为每次扫描的新鲜读取加入预算（`scanMaxChars`，默认 256 MiB 投影文本），预算耗尽时响应带 `scanTruncated` 标记；缓存会话不消耗预算，被截断的扫描重试时仍可由缓存完成。会话间的新鲜读取现让出事件循环。

### Changed / 变更
- Compile the exact pattern and fuzzy folding tables once per query instead of once per session, and compute the cursor version digest only when a page cursor is actually issued, removing avoidable per-session work during long scans. / 精确匹配模式与模糊折叠表改为每次查询编译一次而非每会话一次；游标版本摘要仅在真正下发分页游标时计算，减少长扫描中的每会话开销。

## [1.3.7] - 2026-11-17

### Fixed / 修复
- Quote the scoped package name in `cordis.patch.yml` so the bundle patch is valid YAML. The previous unquoted `@lizimin/dsh-session-search` value was rejected by js-yaml, which made DSH roll the installation back and broke `dsh plugin add @lizimin/dsh-session-search` from the npm package. / 在 `cordis.patch.yml` 中为作用域包名加引号，使 bundle patch 成为合法 YAML。此前未加引号的 `@lizimin/dsh-session-search` 会被 js-yaml 拒绝，导致 DSH 回滚安装，使 npm 包的 `dsh plugin add @lizimin/dsh-session-search` 安装失败。
- Align the package identity, Cordis row, client module and settings lookup with the published scoped npm name `@lizimin/dsh-session-search`. The unscoped GitHub tag tarball remains a separate variant and must not be enabled at the same time. / 包身份、Cordis 行、客户端模块与设置项均与已发布的作用域 npm 包名 `@lizimin/dsh-session-search` 对齐；无作用域 GitHub 标签 tarball 仍为独立变体，不可同时启用。

## [1.3.6] - 2026-10-28

### Added / 新增
- Add a localized **Settings** shortcut to the search panel’s top-right corner. It opens the existing Session Search bundle settings through Plugin Manager’s supported navigation API without changing the selected conversation; unavailable navigation displays a fallback instruction instead of failing silently. / 搜索面板右上角新增中英文**设置**快捷入口，通过插件管理器公开导航 API 打开现有会话搜索设置页，不改变当前选中的对话；无法导航时显示备用进入方式，不再静默失败。

## [1.3.5] - 2026-10-28

### Fixed / 修复
- Keep workspace/session multiselects open when clicking nonfocusable row text or padding, allowing native label activation to toggle the checkbox exactly once. Previously, blur from the filter could dismiss the list before selection. Direct checkbox clicks and keyboard Space retain their native behavior; outside clicks, outside focus and Escape still dismiss the picker. / 点击工作区或会话多选列表的文字、行内留白时不再因筛选框失焦提前关闭，原生 label 激活可正常且仅切换一次复选框；直接点击复选框及键盘空格操作保持不变，外部点击、明确移出焦点和 Esc 仍可关闭列表。

## [1.3.4] - 2026-10-28

### Fixed / 修复
- Keep search-opened highlighted conversations in native Conversation mode instead of a custom main panel. This preserves the selected-session surface used by DSH’s file and link viewers. / 从搜索结果打开高亮对话时保持原生 Conversation 模式，不再切换到自定义主面板，保留 DSH 文件与链接查看器依赖的已选会话界面。
- Clear highlights and return with `selectPanel(null)`, not the visually equivalent but non-native `"conversation"` panel value. Esc and the clear/back buttons restore normal session-bound actions without reselecting the session in the sidebar. / 清除高亮时使用 `selectPanel(null)`，而非外观相同但非原生模式的 `"conversation"` 值；Esc 及清除/返回按钮恢复正常会话操作，无需重新点击侧边栏会话。
- Temporarily replace only the Conversation shell while highlighting, with a uniquely owned session child; clearing or navigating to another session disposes the replacement and restores the resident shell without redeclaring its slots. / 仅在高亮期间临时替换对话外壳，并拥有独立的会话子插槽；清除或切换会话时释放替换项、恢复原有外壳，不重复声明原有插槽。

## [1.3.3] - 2026-10-28

### Fixed / 修复
- Preserve the selected search event sequence and load history through that event before opening the highlighted conversation; stale navigation and load failures no longer silently open the latest page. / 保留选中搜索结果的事件序号，打开高亮对话前加载至该事件；过期导航或加载失败不会静默打开最新一页。
- Prioritize the selected Chat message within the bounded highlight scan and scroll its matching rendered text into view. An exact-row compatibility adapter never guesses at nearby messages; collapsed/unavailable content is explicitly reported, and user interaction stops automatic scrolling. / 在有限高亮扫描中优先处理选定 Chat 消息，并滚动至其中已渲染的匹配；精确行兼容适配器不会猜测附近消息，折叠/不可显示内容会明确提示，用户操作后停止自动滚动。
- Explain that highlight limits (200,000 UTF-16 units / 500 blocks / 2,048 marks) constrain display painting only, not search outcomes; make status text wrap instead of hiding the explanation behind an ellipsis. / 明确高亮上限（20 万 UTF-16 单元 / 500 文本块 / 2,048 区域）仅限制显示标黄，不减少搜索结果；状态文字换行显示，不再省略说明。

## [1.3.2] - 2026-10-28

### Fixed / 修复
- Register the highlighted conversation as a separate plugin-owned panel with an explicitly retained Session reference, rather than replacing or redeclaring the resident Conversation shell. This avoids a duplicate-slot startup failure that could hide the search UI. / 将高亮对话注册为插件独立面板，并显式持有会话引用，不再替换或重复声明原有对话外壳，避免重复插槽导致搜索界面无法启动。
- Reuse the shared Conversation content factory for Chat rendering and input; Esc or Clear returns to the ordinary conversation and releases the highlight panel's reference. / 复用共享对话内容工厂渲染 Chat 与输入区域；Esc 或清除按钮返回普通对话，并释放高亮面板持有的引用。
- Throttle updates so streaming cannot indefinitely postpone highlights in settled text; exclude hidden/editor/control gaps, and report zero-width regex matches without counting them as painted text. / 节流刷新，避免流式输出持续推迟已稳定文本的高亮；排除隐藏、编辑器与控件间隔，零宽正则匹配不计作已标黄文本。

## [1.3.1] - 2026-10-28

### Known issue / 已知问题
- This historical version redeclares a resident Conversation slot and can prevent the search UI from starting. Fixed in **1.3.2**; **1.3.3** is recommended. / 此历史版本重复声明原有对话插槽，可能导致搜索界面无法启动；已在 **1.3.2** 修复，建议使用 **1.3.3**。

### Added / 新增
- Opening a search result carries its matching mode into the conversation and temporarily paints matching displayed text yellow. Press **Esc**, or use the header's clear button, to remove the highlights. Saved messages are unchanged. / 从搜索结果打开对话时，沿用匹配模式，将显示文本中的匹配临时标黄。按 **Esc** 或点击标题栏清除按钮即可移除，不修改已保存消息。
- Reapply highlights as older messages load or collapsed content is expanded; matching stays on the Host under the same hard deadline, including regex and fuzzy modes. / 加载更早消息或展开折叠内容时重新高亮；正则及模糊匹配均在 Host 中受硬超时约束执行。
- Preserve the original conversation shell, Chat renderers, composer and width controls through a slot-owned wrapper; use CSS Custom Highlights without rewriting message DOM. / 通过插槽拥有的外层保留原有对话布局、Chat 渲染器、输入框及宽度控制，使用 CSS Custom Highlights，不改写消息 DOM。

## [1.3.0] - 2026-10-28

### Added / 新增
- Select multiple workspaces and multiple sessions, with searchable checkbox lists and explicit All choices; workspace selection restricts eligible sessions. / 工作区和会话均支持多选，提供可筛选的复选列表和明确的“全部”选项；工作区选择会限定可选会话。
- Filter matching messages by time using Today, Last 24 hours, Last 7 days, This month or custom local calendar dates. The end date includes the whole selected day (an exclusive next-midnight API bound). Filtering precedes matching, counts and pagination. / 支持今天、最近 24 小时、最近 7 天、本月及自定义本地日期；结束日期包含所选整天（API 截止为次日零点且不包含），在匹配、计数和分页前过滤消息。
- Save a profile-wide **Live / Enter or Search** search timing preference in the plugin's settings page, exposed through the same Host operation as the `session_search_settings` agent tool. / 可在插件设置页保存配置档级的**实时搜索 / 按 Enter 或搜索**触发方式，与 `session_search_settings` 代理工具共享同一 Host 操作。
- Extend the search API/tool with `workspaceIds`, `sessionIds`, `after` and `before`, preserving legacy singular scope fields. / 搜索 API 和工具新增 `workspaceIds`、`sessionIds`、`after` 和 `before`，保留旧版单范围字段兼容。

### Changed / 调整
- Use theme-aware yellow match backgrounds in snippets rather than blue/brand-only highlighting. / 摘要中的匹配改用主题适配的黄色背景，而不是仅使用蓝色或品牌色。

## [1.2.3] - 2026-10-28

### Fixed / 修复
- Replace the native **Newest first / Oldest first** dropdown with theme-token segmented buttons, including an explicit selected state and keyboard focus styling. / 将**最新优先 / 最早优先**原生下拉框改为使用主题颜色的分段按钮，提供明确选中状态和键盘焦点样式。
- Give the remaining dropdown options explicit theme-aware foreground/background colors instead of relying on native white popup defaults. / 为其余下拉选项明确设置主题前景与背景颜色，避免依赖原生白色弹层默认值。

### Documentation & maintenance / 文档与维护
- Backfill per-version changelog entries and require a current-version entry in package checks. / 补齐各版本更新日志，并在包检查中强制要求当前版本条目。
- Update English/Chinese plugin descriptions and document a ready-to-copy community listing entry with an accurate functional description and `session` category. / 更新中英文插件描述，提供可直接复制的社区收录条目，使用属实的功能说明和 `session` 分类。

## 1.2.2 - 2026-10-28

### Changed / 调整
- Redesign the search panel with a compact search card, grouped workspace/session filters, collapsible matching tips, and result-local view/order controls. / 重整搜索面板，采用紧凑搜索卡片、分组的工作区/会话筛选、可折叠匹配提示，以及靠近结果的视图与排序控件。
- Refine result cards, metadata badges, empty states, spacing and responsive layouts using DSH theme tokens; respect reduced-motion preferences. / 使用 DSH 主题变量优化结果卡片、信息标签、空状态、间距及响应式布局，并尊重减少动画的系统设置。

## 1.2.1 - 2026-10-28

### Added / 新增
- Show **“No exact matches found. Below are the fuzzy matches.”** only when a fuzzy search has results and no exact match exists anywhere in the selected scope. / 仅在模糊搜索有结果且整个所选范围没有精确匹配时提示**“未找到精确匹配。以下为模糊匹配结果。”**
- Compute exact-match presence from full eligible messages before pagination, respecting case, whole-word, scope and content settings; suppress the notice during loading, errors or incomplete reads. / 分页前检查符合范围的完整消息，遵循大小写、全字、范围和内容设置；加载中、出错或读取不完整时不显示提示。
- Separate settings/explanations from outcomes with a horizontal divider in both result views. / 两种结果视图都以水平分隔线区分设置说明与结果。

## 1.2.0 - 2026-10-28

### Added / 新增
- Add **Typo-tolerant** and **Subsequence** fuzzy search modes alongside default **Exact** matching, with English/Chinese controls and explanations. / 在默认**精确**匹配之外新增**拼写容错**和**子序列**两种模糊模式，提供中英文控件和说明。
- Typo matching supports insertion, deletion, substitution and adjacent letter transposition, with per-word edit limits; subsequence matching highlights ordered characters within candidate words. / 拼写容错支持插入、删除、替换及相邻字母交换，并限制每词编辑次数；子序列模式高亮候选词内依序出现的字符。
- Share fuzzy options across the UI, read-only agent tool and HTTP endpoint, preserving workspace/session/archive/subagent/content filters, chronological ordering and grouped results. / 界面、只读代理工具和 HTTP 接口共享模糊选项，保留工作区、会话、归档、子代理及内容筛选、时间排序和分组结果。
- Validate fuzzy/regex conflicts and query limits before reading history; bound matching work with a hard per-session deadline and bind pagination cursors to the fuzzy mode. / 读取历史前验证模糊/正则冲突及查询限制，以每会话硬超时限制匹配工作，并将分页游标绑定模糊模式。

## [1.1.0]

### Added / 新增
- Add **All workspaces / specific workspace** filtering and a workspace-dependent session picker; changing workspace clears the selected session. / 新增**所有工作区 / 指定工作区**筛选和联动会话选择器；切换工作区清除已选会话。
- Show workspace labels in cross-workspace choices and results; keep ungrouped conversations searchable and inherit parent workspace membership for subagents where applicable. / 跨工作区选项及结果显示工作区标签；保留未分组会话，并在适用时让子代理继承父会话工作区。
- Add the optional `workspaceId` tool/API parameter, validate conflicting scopes and bind cursors to workspace membership. / 工具和 API 新增可选 `workspaceId` 参数，验证范围冲突并将游标绑定工作区归属。

## [1.0.0]

### Added / 新增
- Initial public release of **Session Search**, opened from the sidebar or **Ctrl+F / ⌘F**. / 首个公开版本，可通过侧边栏或 **Ctrl+F / ⌘F** 打开**会话搜索**。
- Search all eligible sessions or one conversation; filter the titled session picker; optionally include archived and subagent conversations. / 搜索所有符合范围的会话或指定对话；按标题筛选会话选择器，可选包含归档及子代理。
- Case-sensitive, Unicode whole-word and regular-expression options; final replies by default or stored process text when enabled. / 支持区分大小写、Unicode 全字和正则匹配；默认搜索最终回复，也可启用已存储的过程文本。
- Timeline and collapsible session-group views, chronological ordering, highlighted snippets, pagination and conversation navigation. / 提供时间线、可折叠会话分组、时间排序、高亮摘要、分页和对话跳转。
- English/Chinese UI, exported plugin metadata and icon, MIT license, and a shared read-only agent tool without third-party dependencies or a build step. / 提供中英文界面、导出的插件元信息和图标、MIT 许可证及共享只读代理工具，不依赖第三方包或构建步骤。

[1.3.4]: https://github.com/Ziminli/dsh-session-search/compare/v1.3.3...v1.3.4
[1.3.3]: https://github.com/Ziminli/dsh-session-search/compare/v1.3.2...v1.3.3
[1.3.2]: https://github.com/Ziminli/dsh-session-search/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/Ziminli/dsh-session-search/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/Ziminli/dsh-session-search/compare/v1.2.3...v1.3.0
[1.2.2]: https://github.com/Ziminli/dsh-session-search/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/Ziminli/dsh-session-search/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/Ziminli/dsh-session-search/compare/v1.1.0...v1.2.0
[1.2.3]: https://github.com/Ziminli/dsh-session-search/compare/v1.1.0...v1.2.3
[1.1.0]: https://github.com/Ziminli/dsh-session-search/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Ziminli/dsh-session-search/releases/tag/v1.0.0
