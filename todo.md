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

## AI 解读功能
- [x] 后端：添加 bazi.analyze tRPC 接口（publicProcedure，接收排盘结果，调用 LLM 生成解读）
- [x] 后端：设计八字解读 prompt（单人/双人两种模板）
- [x] 前端：BaziResult.tsx 中 SingleBaziResultView 添加 AI 解读按钮
- [x] 前端：DoubleBaziResultView 添加 AI 解读按钮
- [x] 前端：AI 解读报告展示面板（墓金风格，Streamdown 渲染 Markdown）
- [x] 前端：加载状态动画（太极旋转）
- [x] 前端：报告展示添加打字机动画（报告内容逐字显示 + 金色光标闪烁）
- [x] TypeScript 零错误，8 个测试全部通过

## 报告分节折叠功能
- [x] 后端：analyze 接口同时返回 sections 数组（解析好的分节数据）
- [x] 前端：实现 SectionCard 折叠组件（金色标题栏 + 展开/收起动画）
- [x] 前端：默认展开第一节（命盘总览），其余收起
- [x] 前端：每节标题配对应图标（六节各不同）
- [x] 前端：替换 AIAnalysisPanel 中的纯文本展示为分节折叠展示
- [x] TypeScript 零错误，8 个测试全部通过

## 八字计算修复 + 真太阳时
- [ ] 上传 lunar-javascript 重新生成的正确数据文件（20个年代）
- [ ] 更新 lunarData.ts 中的 DECADE_URLS 指向新数据文件
- [ ] 添加真太阳时修正逻辑（经度偏移 → 分钟差 → 修正后时间）
- [ ] 前端输入表单添加出生地点/经度输入（支持城市搜索或手动输入经度）
- [ ] 结果页展示真太阳时修正信息（原始时间 → 修正后时间 → 实际时辰）
- [ ] 确认子时起于 23:00（23:00-01:00 为子时）
- [ ] 编写真太阳时计算的单元测试
