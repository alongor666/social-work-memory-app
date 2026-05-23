# Social Work Memory App

独立的社会工作者职业资格考试记忆刷题应用。

## 特性

- 三科分类：法律法规、实务、综合。
- 每轮 50 题：35 道单选、15 道多选。
- 先抽知识点，再抽题目变体，降低短周期重复。
- 答后即时反馈：正确答案、解析、训练定位、权威依据。
- 自动错题本：答错进入，连续答对两次后移出。
- 用户进度保存在服务器数据目录，不进入 GitHub。

## 数据隔离

仓库不包含真实题库、用户记录、密码或生产环境变量。

运行时需要在 `DATA_DIR` 下提供：

- `question-bank.json`
- `knowledge-base.json` 可选
- `study-store.json` 由应用自动创建

## 本地开发

```bash
npm install
cp .env.example .env
npm run dev
```

前端默认端口 `5173`，后端默认端口 `3100`。

## 生产运行

```bash
npm ci --omit=dev
npm run build
PORT=3100 DATA_DIR=/var/lib/social-work-memory-app npm start
```

真实登录用户通过 `SOCIAL_WORK_USERS_JSON` 注入，格式为登录名到 bcrypt hash 的 JSON 对象。

## 运维脚本

生产部署使用 `ops/` 下脚本和模板：

- `ops/backup-data.sh`：备份 `question-bank.json`、`knowledge-base.json`、`study-store.json`。
- `ops/deploy.sh`：安装依赖、质量检查、构建、备份数据、复制 release、切换 `current`、重启 PM2、验证 `/health`。
- `ops/rollback.sh`：切回上一个 release、重启 PM2、验证 `/health`。
- `ops/pm2.ecosystem.config.cjs`：PM2 进程模板。
- `ops/nginx-social-work.conf`：`social-work.cretvalu.com` 根路径和 `chexian.cretvalu.com/social-work/` 兼容入口模板。

部署包会排除 `.env`、`data/`、`.git`、`node_modules`。生产数据目录应固定为 `/var/lib/social-work-memory-app` 或通过 `DATA_DIR` 显式指定。
