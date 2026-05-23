# Backlog CTO Work Plan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `BACKLOG.md` 拆成按风险、依赖和可验收价值排序的交付路线，优先补齐服务端信任边界、会话持久化和学习闭环。

**Architecture:** 当前系统是 Vite + React 前端、Express 后端、JSON 文件持久化、共享 `quiz-engine` 领域逻辑。执行顺序应先收紧后端权威数据与测试边界，再扩展持久化模型和学习产品能力，最后处理运维、域名和管理后台。每个里程碑只交付一个清晰边界，避免把 UI、鉴权、数据迁移和部署脚本混在同一变更。

**Tech Stack:** TypeScript, React 18, Vite, Express, Zod, bcrypt, Vitest, JSON file storage, PM2/Nginx production runtime.

---

## CTO 判断

`BACKLOG.md` 不是一个单一功能规格，而是覆盖 10 个产品和平台子系统的 backlog。按 CTO 视角，当前最高风险不是功能缺失，而是服务端信任边界不足：客户端同时负责抽题、判分、提交正确答案和本地维护答题进度，后端只做记录。这会影响错题本、复习计划、学习统计和后续用户管理的可信度。

优先级采用以下规则：

1. 先修数据可信度，再做学习体验增强。
2. 先做可本地确定性测试的后端能力，再做需要 VPS/Nginx 的运维能力。
3. 先扩展 `StudyStore` 数据模型，再让多个 UI 功能依赖它。
4. 题库、学习记录、密码、token、环境变量不进入 GitHub。
5. 本仓库指令要求未被明确要求时不要计划 git 分支或提交；本计划不包含 git 操作步骤。

## 当前系统边界

**需要重点保护的现有文件：**

- `src/shared/quiz-engine.ts`: 抽题、判分、进度计算的共享领域逻辑。
- `src/server/app.ts`: Express 路由、鉴权中间件、静态资源入口，目前职责偏大。
- `src/server/study-store.ts`: JSON 文件持久化、用户、session、答题历史、进度。
- `src/server/auth.ts`: 从 `SOCIAL_WORK_USERS_JSON` 读取允许登录用户并校验 bcrypt hash。
- `src/server/question-bank.ts`: 读取 `data/question-bank.json`。
- `src/server/paths.ts`: 运行时数据目录和构建目录路径。
- `src/client/App.tsx`: 当前所有前端页面与状态集中在单文件。
- `src/client/api.ts`: 前端 API 封装与 localStorage token 保存。
- `src/shared/question-quality.ts`: 题库质量规则。
- `scripts/check-question-quality.ts`: 质量检查 CLI。
- `tests/quiz-engine.test.ts`: 抽题和判分单元测试。
- `tests/question-quality.test.ts`: 质量规则单元测试。

**已存在但未完整接入的数据：**

- `data/question-bank.json`: 450 题，字段已包含 `knowledgePointId`、`sourceAuthority`、`sourceUrl`、`evidenceNote`、`practiceFocus`。
- `data/knowledge-base.json`: 150 个知识点，字段包含 `id`、`core`、`application`、`commonTrap`、权威依据。
- `data/study-store.json`: 运行时学习记录，不能被提交。

## 里程碑排序

### Milestone 0: 测试与后端拆分地基

**目标:** 在不改变业务行为的前提下建立接口级测试能力，并降低 `src/server/app.ts` 的改动风险。

**理由:** 后续服务端判分、session 过期、抽题会话、用户管理都会触碰 Express 路由和 `StudyStore`。先补测试入口能降低每个功能的回归成本。

**文件计划:**

- Create: `tests/server-test-utils.ts`
- Create: `tests/server-app.test.ts`
- Modify: `src/server/app.ts`
- Create: `src/server/create-app.ts`
- Modify: `src/server/study-store.ts`
- Modify: `package.json`

**执行步骤:**

- [ ] **Step 1: 提取 Express app 工厂**

  将 `src/server/app.ts` 的 app 创建逻辑移动到 `src/server/create-app.ts`，导出 `createApp(options)`。`src/server/app.ts` 只负责读取环境路径、创建 `StudyStore`、监听端口。

- [ ] **Step 2: 增加接口测试依赖**

  在 `package.json` 增加 `supertest` 和 `@types/supertest`。这是本地 dev 依赖变更，执行前不需要全局安装。

  Run: `npm install --save-dev supertest @types/supertest`

  Expected: `package.json` 和 `package-lock.json` 更新，未安装全局包。

- [ ] **Step 3: 写登录和受保护接口测试**

  在 `tests/server-app.test.ts` 覆盖登录成功、无 token 访问 `/api/social-work/progress` 返回 401、合法 token 访问成功。

- [ ] **Step 4: 验证地基**

  Run: `npm test -- tests/server-app.test.ts`

  Expected: 新增接口测试全部 PASS。

- [ ] **Step 5: 全量验证**

  Run: `npm run typecheck`

  Expected: TypeScript 无错误。

  Run: `npm test`

  Expected: 全部 Vitest 测试 PASS。

### Milestone 1: 服务端权威判分

**目标:** `/api/social-work/answers` 不再信任客户端提交的 `isCorrect`、`correctAnswer`、`knowledgePointId`、`questionType`。

**理由:** 这是所有学习数据可信度的根。后续错题本、复习计划、学习概况都依赖答题记录真实。

**文件计划:**

- Modify: `src/server/app.ts` 或 `src/server/create-app.ts`
- Modify: `src/server/study-store.ts`
- Modify: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Modify: `src/shared/quiz-engine.ts`
- Modify: `tests/quiz-engine.test.ts`
- Modify: `tests/server-app.test.ts`

**接口设计:**

Client request:

```json
{
  "questionId": "q-001",
  "selectedAnswer": ["C", "A"],
  "answeredAt": 1779465600000
}
```

Server response:

```json
{
  "success": true,
  "data": {
    "isCorrect": true,
    "correctAnswer": ["A", "C"],
    "progress": {}
  }
}
```

**执行步骤:**

- [ ] **Step 1: 写篡改判分接口测试**

  在 `tests/server-app.test.ts` 构造题目答案为 `A`，请求体传 `selectedAnswer: "B"`，即使请求体额外包含 `isCorrect: true` 和 `correctAnswer: "B"`，期望响应 `isCorrect: false`，进度 `wrong: 1`。

- [ ] **Step 2: 写答案文本兼容测试**

  在 `tests/quiz-engine.test.ts` 覆盖单选选项 ID、单选选项文本、多选选项 ID、多选选项文本四类输入。复用现有 `gradeAnswer`，不要引入第二套判分逻辑。

- [ ] **Step 3: 收紧 answer schema**

  后端 schema 仅接收 `questionId`、`selectedAnswer`、`answeredAt`。根据 `questionId` 从题库查题，再用 `gradeAnswer(question, selectedAnswer)` 计算结果。

- [ ] **Step 4: 修改前端提交**

  `src/client/api.ts` 的 `recordAnswer` 移除 `knowledgePointId`、`questionType`、`correctAnswer`、`isCorrect` 参数。`src/client/App.tsx` 提交后以服务端返回的 `isCorrect` 更新反馈；本地即时判分只能作为乐观 UI，最终以服务端结果为准。

- [ ] **Step 5: 验证**

  Run: `npm run typecheck`

  Expected: TypeScript 无错误。

  Run: `npm test`

  Expected: 单元测试和接口测试全部 PASS。

  Run: `PUBLIC_PATH=/social-work/ npm run build`

  Expected: client 和 server 构建成功。

### Milestone 2: 服务端抽题会话

**目标:** 后端创建并保存每轮 50 题、当前进度、开始时间和所属科目；刷新后可恢复当前题或最近未完成题。

**理由:** 当前刷新会丢失整轮上下文，且抽题在前端执行。持久化抽题会话应在复习计划和错题增强之前完成。

**文件计划:**

- Modify: `src/shared/quiz-engine.ts`
- Modify: `src/server/study-store.ts`
- Modify: `src/server/app.ts` 或 `src/server/create-app.ts`
- Modify: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Modify: `tests/quiz-engine.test.ts`
- Modify: `tests/server-app.test.ts`

**数据模型:**

```ts
interface StoredQuizSession {
  id: string;
  learnerId: string;
  category: SubjectCategory;
  questionIds: string[];
  currentIndex: number;
  answerIds: string[];
  startedAt: number;
  completedAt?: number;
}
```

**API 设计:**

- `POST /api/social-work/quiz-sessions`: 创建一轮，body 为 `{ "category": "comprehensive" }`。
- `GET /api/social-work/quiz-sessions/current`: 返回未完成会话和题目详情；没有未完成会话时返回 `session: null`。
- `PATCH /api/social-work/quiz-sessions/:sessionId/progress`: 在服务端提交答案成功后推进 `currentIndex`。

**执行步骤:**

- [ ] **Step 1: 写 Store 测试**

  覆盖创建会话、读取当前未完成会话、完成后不再返回当前会话、再次创建不会覆盖历史答题记录。

- [ ] **Step 2: 扩展 StoreData**

  在 `StoreData` 增加 `quizSessions: StoredQuizSession[]`，`load()` 对老数据补默认空数组，保持已有 `study-store.json` 可读。

- [ ] **Step 3: 后端创建会话**

  路由使用现有 `createSession(bank, progress, Math.random, category)` 生成题目列表，持久化 question IDs，不把完整题目复制进 store。

- [ ] **Step 4: 前端改为请求服务端会话**

  `startQuiz()` 调用 `createQuizSession(token, selectedCategory)`；bootstrap 时调用 `fetchCurrentQuizSession(token)` 并展示恢复入口。

- [ ] **Step 5: 验证**

  Run: `npm run typecheck`

  Expected: TypeScript 无错误。

  Run: `npm test`

  Expected: 抽题会话测试和既有测试全部 PASS。

  Run: `PUBLIC_PATH=/social-work/ npm run build`

  Expected: 构建成功。

### Milestone 3: 登录会话管理

**目标:** token 过期、退出后服务端失效、旧会话清理，并保证受保护接口返回一致 401。

**理由:** 这是用户管理和长期运行的基础。没有 token 生命周期，禁用用户和重置密码无法可靠生效。

**文件计划:**

- Modify: `src/server/study-store.ts`
- Modify: `src/server/auth.ts`
- Modify: `src/server/app.ts` 或 `src/server/create-app.ts`
- Modify: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Modify: `tests/server-app.test.ts`

**数据模型变更:**

```ts
interface StoredSession {
  token: string;
  learnerId: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt?: string;
}
```

**API 设计:**

- `POST /api/social-work/logout`: 撤销当前 token。
- `POST /api/social-work/sessions/cleanup`: 仅管理身份可调用，清理过期 session。

**执行步骤:**

- [ ] **Step 1: 写过期 token 测试**

  构造 `expiresAt` 小于当前时间的 session，请求 `/api/social-work/progress`，期望 401 和错误文案 `学习会话已失效，请重新登录`。

- [ ] **Step 2: 写 logout 测试**

  登录成功后调用 `/api/social-work/logout`，再用同 token 请求 `/progress`，期望 401。

- [ ] **Step 3: 实现 TTL 与撤销**

  `createSession` 设置默认过期时间，例如 30 天；`getLearnerBySession` 拒绝过期或 revoked session；`revokeSession(token)` 持久化 `revokedAt`。

- [ ] **Step 4: 前端处理 401**

  `request()` 遇到 401 时抛出带状态码的错误；App 捕获后清除 localStorage，回到登录页并展示重新登录提示。

- [ ] **Step 5: 验证**

  Run: `npm run typecheck`

  Expected: TypeScript 无错误。

  Run: `npm test`

  Expected: session 管理测试全部 PASS。

### Milestone 4: 知识库接入

**目标:** 后端读取 `knowledge-base.json`，每道题关联知识点详情，前端能展示知识点说明、训练定位和权威依据，质量检查能发现题库与知识库引用不一致。

**理由:** 这是学习产品从刷题到理解的关键，但必须在答题可信后做，否则知识点统计会被污染。

**文件计划:**

- Create: `src/shared/knowledge-base.ts`
- Create: `src/server/knowledge-base.ts`
- Modify: `src/server/paths.ts`
- Modify: `src/server/app.ts` 或 `src/server/create-app.ts`
- Modify: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Modify: `src/shared/question-quality.ts`
- Modify: `scripts/check-question-quality.ts`
- Modify: `tests/question-quality.test.ts`
- Modify: `tests/server-app.test.ts`

**API 设计:**

- `GET /api/social-work/knowledge-points`: 返回知识点列表，不返回敏感运行时信息。
- `GET /api/social-work/knowledge-points/:id`: 返回单个知识点详情。

**执行步骤:**

- [ ] **Step 1: 定义 KnowledgePoint 类型**

  字段与现有 `data/knowledge-base.json` 对齐：`id`、`examCategory`、`subject`、`title`、`core`、`application`、`commonTrap`、`sourceAuthority`、`sourceUrl`、`evidenceNote`。

- [ ] **Step 2: 写缺失知识点质量测试**

  构造题目引用 `knowledgePointId: "missing-kp"`，知识库不包含该 id，期望质量检查返回题目 ID 和缺失知识点 ID。

- [ ] **Step 3: 实现加载器和 API**

  `src/server/knowledge-base.ts` 从 `getKnowledgeBasePath()` 读取 JSON；文件缺失时 API 返回 503 和明确错误 `知识库文件不存在`。

- [ ] **Step 4: 前端展示知识点详情**

  在答题反馈和错题卡片中增加知识点详情入口。初始实现只读展示，不做编辑或收藏，符合 YAGNI。

- [ ] **Step 5: 验证**

  Run: `npm run quality:questions`

  Expected: 输出题库数量和知识库引用检查结果，真实数据通过。

  Run: `npm run typecheck`

  Expected: TypeScript 无错误。

  Run: `npm test`

  Expected: 质量测试和接口测试 PASS。

### Milestone 5: 复习计划

**目标:** 生成今日复习、到期知识点和间隔复习提示；答对答错会改变下一次复习时间或优先级。

**理由:** 复习计划依赖真实进度、错题和知识库。应在服务端判分、会话和知识库完成后实施。

**文件计划:**

- Create: `src/shared/review-scheduler.ts`
- Modify: `src/shared/quiz-engine.ts`
- Modify: `src/server/study-store.ts`
- Modify: `src/server/app.ts` 或 `src/server/create-app.ts`
- Modify: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Create: `tests/review-scheduler.test.ts`
- Modify: `tests/server-app.test.ts`

**核心规则:**

- 错题或 `streakCorrect === 0` 的知识点当天进入复习。
- 正确率低于 60% 的知识点 1 天后复习。
- 最近 7 天未练且曾经答错的知识点进入到期池。
- 连续答对后延长复习间隔，间隔可从 1 天、3 天、7 天、14 天递增。

**执行步骤:**

- [ ] **Step 1: 写确定性调度测试**

  使用固定 `now`，输入 progress rows，断言每个知识点的 `dueAt`、`priority`、`reason`。

- [ ] **Step 2: 实现纯函数调度器**

  `buildReviewPlan(progress, knowledgePoints, now)` 不读文件、不访问网络、不依赖 React，保持单一职责。

- [ ] **Step 3: 增加 API**

  `GET /api/social-work/review-plan/today` 返回 `{ dueCount, completedCount, items }`。

- [ ] **Step 4: 前端首页展示**

  首页显示今日待复习数量和完成状态；点击后启动复习会话，题源来自服务端选择的知识点。

- [ ] **Step 5: 验证**

  Run: `npm test -- tests/review-scheduler.test.ts`

  Expected: 调度规则 PASS。

  Run: `npm run typecheck && npm test`

  Expected: 全量通过。

### Milestone 6: 错题本增强

**目标:** 错题本支持按科目筛选、按知识点展开、历史错误答案、手动收藏和标记掌握。

**理由:** 该功能直接依赖答题历史和复习状态。必须避免手动状态破坏连续答对两次自动出本逻辑。

**文件计划:**

- Modify: `src/server/study-store.ts`
- Modify: `src/server/app.ts` 或 `src/server/create-app.ts`
- Modify: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Modify: `tests/server-app.test.ts`

**数据模型:**

```ts
interface MistakeState {
  learnerId: string;
  knowledgePointId: string;
  bookmarked: boolean;
  masteredAt?: number;
  updatedAt: number;
}
```

**执行步骤:**

- [ ] **Step 1: 写错题详情接口测试**

  构造同一知识点两次错误答案，期望 `/api/social-work/mistakes` 返回历史错误答案、最近错题、正确答案、解析。

- [ ] **Step 2: 写手动收藏和掌握测试**

  收藏后刷新仍为收藏；标记掌握后不再出现在默认错题列表，但收藏筛选仍可看到收藏项。

- [ ] **Step 3: 扩展 Store**

  增加 `mistakeStates`，保持自动出本逻辑由 `progress.streakCorrect >= 2` 判定，手动 `masteredAt` 只影响默认展示。

- [ ] **Step 4: 前端筛选和展开**

  `MistakesScreen` 增加三科筛选、知识点展开、历史错误答案展示、收藏按钮、标记掌握按钮。

- [ ] **Step 5: 验证**

  Run: `npm run typecheck && npm test`

  Expected: 错题相关测试 PASS。

  Run: `PUBLIC_PATH=/social-work/ npm run build`

  Expected: 构建成功。

### Milestone 7: 用户管理

**目标:** 增加添加用户、禁用用户、重置密码、查看学习概况能力，且不暴露真实密码。

**理由:** 用户管理依赖 session 生命周期。必须等 token 过期和撤销完成后再做，否则禁用用户无法可靠生效。

**文件计划:**

- Create: `src/server/admin-auth.ts`
- Modify: `src/server/study-store.ts`
- Modify: `src/server/app.ts` 或 `src/server/create-app.ts`
- Modify: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Modify: `tests/server-app.test.ts`

**API 设计:**

- `GET /api/social-work/admin/users`
- `POST /api/social-work/admin/users`
- `PATCH /api/social-work/admin/users/:learnerId/disabled`
- `POST /api/social-work/admin/users/:learnerId/reset-password`
- `GET /api/social-work/admin/users/:learnerId/summary`

**执行步骤:**

- [ ] **Step 1: 写 admin 鉴权测试**

  无 admin token 返回 403；合法 admin token 可以列用户；响应不得包含 `studyCodeHash`。

- [ ] **Step 2: Store 增加用户状态**

  `StoredLearner` 增加 `disabledAt?: string`。登录、session 校验均拒绝 disabled 用户。

- [ ] **Step 3: 重置密码失效旧会话**

  修改 hash 后撤销该用户所有未过期 session；测试旧密码不可用、新密码可登录、旧 token 被拒绝。

- [ ] **Step 4: 学习概况**

  返回累计作答、正确率、错题知识点数、今日复习数；不返回题库答案、环境变量或 token。

- [ ] **Step 5: 验证**

  Run: `npm run typecheck && npm test`

  Expected: 用户管理测试 PASS。

### Milestone 8: 题库质量校验扩展

**目标:** 扩展 `npm run quality:questions`，覆盖编号、答案选项一致性、多选答案数量、权威依据完整性、非社工干扰项检查。

**理由:** 题库质量可以与产品功能并行，但建议在知识库接入后统一做，因为要检查题库与知识库引用。

**文件计划:**

- Modify: `src/shared/question-quality.ts`
- Modify: `scripts/check-question-quality.ts`
- Modify: `tests/question-quality.test.ts`

**规则清单:**

- 题干、答案、解析不得出现违规编号；选项 ID `A/B/C/D` 例外。
- `answer` 必须存在于 `options[].id` 或 `options[].text` 中。
- 多选题答案至少两个。
- `explanation`、`practiceFocus`、`sourceAuthority` 至少按规则警告或失败。
- 非社工干扰项词表命中时输出 warning，并列出题目 ID。

**执行步骤:**

- [ ] **Step 1: 为每条规则写失败测试**

  每条规则一个最小题目 fixture，断言 finding 包含 `questionId`、`ruleId`、`message`。

- [ ] **Step 2: 统一 finding 类型**

  使用 `{ level: "error" | "warning", ruleId: string, questionId: string, message: string }`。

- [ ] **Step 3: CLI 输出结构化结果**

  JSON 输出包含 `errors` 和 `warnings`；存在 error 时 `process.exitCode = 1`，仅 warning 时退出码为 0。

- [ ] **Step 4: 验证真实数据**

  Run: `npm run quality:questions`

  Expected: 输出真实题库检查结果；若失败，输出具体题目 ID 和规则 ID。

### Milestone 9: 运维能力与独立域名

**目标:** 完成备份、日志轮转、健康监控、部署/回滚脚本化，并支持 `https://social-work.cretvalu.com/` 与 `/social-work/` 入口策略。

**理由:** 这部分触碰 VPS、Nginx、PM2、生产数据目录，是高风险操作。应在本地业务能力稳定后执行，并在执行前单独确认。

**文件计划:**

- Create: `ops/deploy.sh`
- Create: `ops/rollback.sh`
- Create: `ops/backup-data.sh`
- Create: `ops/pm2.ecosystem.config.cjs`
- Create: `ops/nginx-social-work.conf`
- Modify: `README.md`
- Modify: `.env.example`
- Modify: `vite.config.ts`

**部署策略:**

- `social-work.cretvalu.com` 作为根路径入口，`PUBLIC_PATH=/` 构建。
- `chexian.cretvalu.com/social-work/` 保持可用时，必须明确选择反向代理到同服务，或 301 跳转到独立域名。
- `DATA_DIR` 固定为独立目录，例如 `/var/lib/social-work-memory-app`。
- 部署包不得包含 `data/question-bank.json`、`data/knowledge-base.json`、`data/study-store.json`、`.env`。

**执行步骤:**

- [ ] **Step 1: 写备份脚本**

  `ops/backup-data.sh` 备份 `question-bank.json`、`knowledge-base.json`、`study-store.json` 到时间戳目录，缺失文件输出明确错误。

- [ ] **Step 2: 写部署脚本**

  `ops/deploy.sh` 执行 `npm ci`、`npm run build`、复制 release、切换 symlink、重启 PM2、验证 `/health`。

- [ ] **Step 3: 写回滚脚本**

  `ops/rollback.sh` 切换到上一个 release，重启 PM2，验证 `/health`。

- [ ] **Step 4: 写 Nginx 配置样例**

  配置独立域名根路径和 `/api/social-work/` 代理，保留 `/social-work/` 的跳转或代理策略。

- [ ] **Step 5: 本地脚本验证**

  Run: `bash -n ops/backup-data.sh ops/deploy.sh ops/rollback.sh`

  Expected: shell 语法通过。

  Run: `PUBLIC_PATH=/ npm run build`

  Expected: 独立域名根路径构建成功。

## 推荐排期

| 周期 | 交付 | 价值 | 风险 |
| --- | --- | --- | --- |
| 第 1 批 | Milestone 0-1 | 建立测试地基，修复判分信任边界 | 中 |
| 第 2 批 | Milestone 2-3 | 刷新恢复、token 过期、退出失效 | 中 |
| 第 3 批 | Milestone 4-5 | 知识库与复习计划，形成学习闭环 | 中 |
| 第 4 批 | Milestone 6-7 | 错题本增强与用户管理 | 中高 |
| 第 5 批 | Milestone 8-9 | 质量门禁、运维脚本、独立域名 | 高 |

## 通用验证门禁

每个里程碑完成后至少运行：

```bash
npm run typecheck
npm test
PUBLIC_PATH=/social-work/ npm run build
```

涉及题库或质量规则时追加：

```bash
npm run quality:questions
```

涉及前端页面时追加浏览器验证：

```bash
npm run dev
```

然后打开 `http://127.0.0.1:5173/social-work/` 或当前 `PUBLIC_PATH` 对应路径，确认目标页面可渲染且控制台无 `ReferenceError`。

涉及 VPS、Nginx、PM2、生产数据目录、生产 API、部署、回滚、日志轮转、域名切换时，必须先按仓库要求进行高风险操作确认，确认后再执行。

## 自检

**Spec coverage:** `BACKLOG.md` 的独立域名、服务端判分、抽题会话、登录会话管理、用户管理、知识库、复习计划、错题本增强、题库质量校验、运维能力均映射到 Milestone 1-9。

**Placeholder scan:** 本计划未使用占位式任务描述；每个里程碑都有明确文件、API 或数据模型、执行步骤和验证命令。

**Type consistency:** `SubjectCategory`、`ProgressRow`、`SocialWorkQuestion`、`StoredSession`、`StoredQuizSession`、`MistakeState` 命名与现有代码或计划内定义一致。`createSession` 作为现有抽题函数保留，新增服务端 quiz session API 不复用该函数名作为路由处理器，避免命名冲突。
