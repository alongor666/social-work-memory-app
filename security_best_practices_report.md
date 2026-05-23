# 社工记忆刷题应用安全审查报告

审查日期：2026-05-23

## 执行摘要

本次审查覆盖本地 React/Vite 前端、Express 后端、npm 生产依赖、VPS PM2/Nginx 部署入口。未发现题库、学习记录、真实密码或 bcrypt hash 被 Git 跟踪；React 代码未发现 `dangerouslySetInnerHTML`、`innerHTML`、`eval` 等高风险 XSS sink。

主要风险集中在生产入口和认证防护：当前 IP HTTP 默认入口仍可访问登录接口，登录接口缺少速率限制，session token 存在 localStorage 且长期有效，生产响应缺少 CSP/Helmet 并暴露 `X-Powered-By`，同时生产依赖存在 `tar` 相关高危 advisory。

## 高危

### SEC-001：IP HTTP 默认入口允许明文登录

- Rule ID：EXPRESS/DEPLOY-TLS-001
- Severity：High
- Location：VPS `/etc/nginx/nginx.conf:37-67`
- Evidence：
  - 默认 HTTP server 代理到独立应用：`listen 80 default_server`，`proxy_pass http://127.0.0.1:3100`
  - 运行时验证：`POST http://162.14.113.44/api/social-work/login` 返回 `401` JSON，说明登录接口可通过明文 HTTP 访问。
- Impact：用户如果误用 `http://162.14.113.44/` 登录，用户名和学习密码会以明文 HTTP 传输，局域网、运营商链路或中间代理可观察。
- Fix：关闭 IP HTTP 入口的登录能力。推荐将默认 HTTP server 改为 `return 301 https://chexian.cretvalu.com/social-work/;`，或只保留 `/health`，其余返回 `404/403`。正式 DNS 生效后只暴露 `https://social-work.cretvalu.com`。
- Mitigation：立即告知用户只使用 `https://chexian.cretvalu.com/social-work/`；不要分发 IP HTTP 链接。
- False positive notes：不是“没有 TLS”的泛化问题；HTTPS 入口已存在，问题是同一应用仍有可用的 HTTP 登录入口。

### SEC-002：登录接口无速率限制，易被暴力猜测和 CPU 消耗

- Rule ID：EXPRESS-AUTH-001
- Severity：High
- Location：`src/server/app.ts:44-60`，`src/server/auth.ts:25-28`
- Evidence：
  - `/api/social-work/login` 直接调用 `verifyAllowedUser`。
  - `verifyAllowedUser` 对存在用户执行 `bcrypt.compareSync`。
  - 代码和 Nginx 配置均未见 rate limit、失败计数、IP 节流或账号锁定。
- Impact：攻击者可持续撞库/猜密码；对有效用户名还会触发同步 bcrypt 校验，占用 Node 事件循环和 CPU。
- Fix：在 Express 或 Nginx 增加登录限流。建议最小实现：`express-rate-limit` 对 `/api/social-work/login` 做 IP+用户名维度限制，例如 5 次/分钟，错误响应统一；Nginx 可额外用 `limit_req` 做边界层保护。
- Mitigation：在修复前，使用 Nginx access log 监控 `/api/social-work/login` 异常频率，并临时只分发 HTTPS 路径。
- False positive notes：当前授权用户数量少，但公网登录接口已经暴露，风险仍成立。

## 中危

### SEC-003：session token 存在 localStorage 且服务端无过期策略

- Rule ID：REACT-STORAGE-001 / EXPRESS-SESSION-001
- Severity：Medium
- Location：`src/client/api.ts:36-55`，`src/server/study-store.ts:95-115`
- Evidence：
  - 前端将 token 写入 localStorage：`localStorage.setItem(TOKEN_KEY, token)`。
  - 服务端创建 `sws_` token 后写入 `study-store.json`；`getLearnerBySession` 只查 token 是否存在，没有 max age、轮换、撤销或 session 清理。
- Impact：一旦浏览器发生 XSS、恶意扩展读取 localStorage、或本机被他人使用，token 可长期复用；服务端 sessions 会持续累积。
- Fix：短期可为 session 增加过期时间和清理逻辑，例如 7/30 天未使用失效；退出登录时调用服务端 revoke。更稳的方案是 HTTPS-only、HttpOnly、SameSite cookie session，但需同时评估 CSRF 防护。
- Mitigation：保留当前 Bearer 方案时，至少缩短 token 生命周期、增加服务端退出接口、定期清理旧 session。
- False positive notes：应用未发现直接 XSS sink，因此 localStorage 风险是防御纵深问题，不是当前可直接利用的漏洞链。

### SEC-004：生产依赖存在 high severity advisory

- Rule ID：EXPRESS-DEPS-001
- Severity：Medium
- Location：`package-lock.json:759-773`，`package-lock.json:1531-1538`，`package-lock.json:3484`
- Evidence：
  - `npm audit --omit=dev --json` 报告 2 个 high：`@mapbox/node-pre-gyp@1.0.11` 间接依赖 `tar@6.2.1`。
  - 依赖链：`bcrypt@5.1.1 -> @mapbox/node-pre-gyp@1.0.11 -> tar@6.2.1`。
- Impact：相关 advisory 指向 tar 解包路径穿越/硬链接/符号链接问题。当前应用运行时没有上传或解包用户 tar 文件，直接可利用面较低；但生产安装链和供应链风险仍需要处理。
- Fix：评估升级 bcrypt 或替换为维护状态更好的密码哈希实现。不要直接 `npm audit fix --force`；先在分支中升级、跑 `npm test`、`npm run build`，再部署验证。
- Mitigation：生产环境避免运行任何会处理不可信 tar 包的脚本；构建和部署只使用可信 lockfile。
- False positive notes：此项是供应链风险，不是已确认远程代码执行。

### SEC-005：答题记录接口信任客户端判分结果

- Rule ID：EXPRESS-INPUT-001 / APP-INTEGRITY-001
- Severity：Medium
- Location：`src/server/app.ts:26-34`，`src/server/app.ts:94-107`
- Evidence：
  - `answerSchema` 接受 `selectedAnswer`、`correctAnswer`、`isCorrect`。
  - `recordAnswer` 直接保存客户端传入的 `isCorrect`，服务端未按题库重新判分。
- Impact：登录用户可构造请求伪造答题正确率、进度和错题本状态。如果未来该数据用于正式评估、排行或证书，完整性风险会升级。
- Fix：服务端只接受 `questionId`、`selectedAnswer`、`answeredAt`；根据服务端题库查题并调用 `gradeAnswer` 判分，忽略客户端传入的 `correctAnswer/isCorrect/knowledgePointId/questionType`。
- Mitigation：当前仅作为个人学习记录时可暂缓，但应在需求边界里明确“不作为正式考核凭据”。
- False positive notes：如果产品接受用户自我学习数据可被本人篡改，则严重度可降为 Low。

## 低危 / 加固项

### SEC-006：未在 Express 层使用 Helmet，响应暴露 `X-Powered-By`

- Rule ID：EXPRESS-HEADERS-001 / EXPRESS-FINGERPRINT-001
- Severity：Low
- Location：`src/server/app.ts:12-19`
- Evidence：
  - 未见 `helmet()` 或 `app.disable('x-powered-by')`。
  - 运行时 header 包含 `X-Powered-By: Express`。
  - Nginx 对 HTTPS 路径设置了 `X-Frame-Options` 和 `X-Content-Type-Options`，但未见 CSP。
- Impact：框架指纹暴露；缺少 CSP 会降低 XSS 防御纵深。
- Fix：增加 `app.disable('x-powered-by')`；引入 `helmet` 并配置与 Vite 产物兼容的 CSP，至少设置 `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`。
- Mitigation：也可先在 Nginx 隐藏/覆盖 `X-Powered-By`，并添加 CSP header。
- False positive notes：Nginx 已提供部分 header，因此不是完全缺失安全头。

### SEC-007：非 AppError 的错误消息会直接返回客户端

- Rule ID：EXPRESS-ERROR-001
- Severity：Low
- Location：`src/server/errors.ts:20-26`
- Evidence：`const message = error instanceof Error ? error.message : '服务器错误'`，500 错误也会返回原始 message。
- Impact：文件读取、JSON 解析、运行时异常可能向客户端暴露内部路径或实现细节。
- Fix：只对 `AppError` 返回业务消息；非 AppError 统一返回 `服务器错误`，同时服务端日志记录详细错误。
- Mitigation：当前生产题库文件路径和异常概率较低，但应作为基础加固处理。
- False positive notes：没有发现 stack trace 直接返回。

## 已确认良好项

- Git 跟踪文件扫描未发现私钥、真实 bcrypt hash、明文学习密码或生产 `.env`。
- `.gitignore` 排除了 `data/*`、`.env*`、`dist/`、`node_modules/`。
- 后端监听 `127.0.0.1:3100`，没有直接绑定公网接口。
- CORS 生产环境对非允许 Origin 不返回 `Access-Control-Allow-Origin`；允许 Origin 为 `https://social-work.cretvalu.com`。
- React 代码未发现 `dangerouslySetInnerHTML`、`innerHTML`、`document.write`、`eval`、`new Function` 等直接 XSS sink。
- 认证失败响应不区分用户名不存在和密码错误。

## 建议修复顺序

1. 立即关闭或重定向 IP HTTP 默认入口，避免明文登录。
2. 给 `/api/social-work/login` 增加 Express/Nginx 限流。
3. 服务端重新判分，避免客户端伪造学习记录。
4. 给 session 增加过期、撤销和清理机制。
5. 增加 Helmet/CSP，关闭 `X-Powered-By`。
6. 处理 `bcrypt -> node-pre-gyp -> tar` 依赖链，禁止 `npm audit fix --force` 直接上生产。
