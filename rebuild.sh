#!/bin/bash
# OraSage 计算器重新打包脚本
# 重新构建并生成部署用的 tar.gz 包

set -e

cd /Users/mac/Downloads/bazi-calculator

echo "=== 1. 构建前端 + 后端 ==="
pnpm run build

echo "=== 2. 打包 dist 目录 ==="
rm -f orasage-calculator-dist.tar.gz
# 检查 dist 目录结构
echo "dist 内容:"
ls -la dist/

tar czf orasage-calculator-dist.tar.gz -C dist .

echo "=== 3. 验证 tar.gz 内容 ==="
tar tzf orasage-calculator-dist.tar.gz | head -20

echo ""
echo "=== 4. 完成 ==="
ls -lh orasage-calculator-dist.tar.gz
echo ""
echo "部署步骤："
echo "  1. 将 orasage-calculator-dist.tar.gz 上传到服务器"
echo "  2. 在服务器上：tar xzf orasage-calculator-dist.tar.gz -C /你的部署目录/"
echo "  3. docker restart <容器名> 或 pm2 restart orasage"
