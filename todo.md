# 八字排盘 TODO

## 升级冲突修复
- [x] 恢复原有 Home.tsx 八字排盘 UI（保留墨金设计）
- [x] 集成 tRPC Provider（main.tsx 已自动合并完成）
- [x] App.tsx 保持 dark theme
- [x] 安装缺失依赖：@trpc/server, @trpc/client, @trpc/react-query, @tanstack/react-query

## 用户登录 + 历史记录功能
- [x] 数据库 schema：添加 bazi_records 表
- [x] 推送数据库迁移（pnpm db:push）
- [x] 后端 API：保存排盘记录（protectedProcedure）
- [x] 后端 API：获取用户历史记录
- [x] 后端 API：删除排盘记录
- [x] 前端：顶部显示登录状态（已登录用户名 / 登录按钮）
- [x] 前端：排盘完成后自动保存到数据库（已登录用户）
- [x] 前端：历史记录页面 /history（查看/删除排盘，五行分布可视化）
- [x] 注册 /history 路由到 App.tsx
- [x] 编写 vitest 测试（8 个测试全部通过）
