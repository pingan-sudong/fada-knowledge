#!/usr/bin/env bash
# 一键推送到 GitHub 并开启 Pages
# 两种用法：
#   1) 已在 WorkBuddy 完成 GitHub 连接器授权（推荐）：直接 bash push_to_github.sh
#      脚本会通过连接器网关自动获取 Token，无需手动设置。
#   2) 或未用连接器：先 export GH_TOKEN="个人访问令牌(需repo权限)" 再运行。
#   用户名已设为 pingan-sudong，可用 export GH_USER 覆盖。

set -e

GH_USER="${GH_USER:-pingan-sudong}"
REPO="fada-knowledge"
DIR="$(cd "$(dirname "$0")" && pwd)"
TOKEN_SCRIPT="/root/.codebuddy/skills/github-connector/scripts/get_token.sh"

# 获取 Token：优先连接器授权，否则用环境变量 GH_TOKEN
if [ -z "${GH_TOKEN:-}" ] && [ -f "$TOKEN_SCRIPT" ]; then
  echo "==> 从 WorkBuddy GitHub 连接器获取授权"
  source "$TOKEN_SCRIPT" github || true
fi
: "${GH_TOKEN:?GitHub 未授权：请在 WorkBuddy 设置→连接器 里授权 GitHub，或手动 export GH_TOKEN}"

echo "==> 登录 GH CLI"
echo "$GH_TOKEN" | gh auth login --with-token

echo "==> 初始化本地仓库"
cd "$DIR"
git init -b main 2>/dev/null || git checkout -B main
git config user.name "$GH_USER"
git config user.email "$GH_USER@users.noreply.github.com"
git add -A
git commit -m "法答网精选答问知识库 v1.3.1（182条 · 一行导出 · 兼容旧链接 · 修复同步403）" || echo "无变更可提交"

echo "==> 创建远程仓库（如已存在则跳过）"
gh repo create "$GH_USER/$REPO" --public --source=. --remote=origin --push 2>/dev/null || {
  git remote remove origin 2>/dev/null || true
  git remote add origin "https://github.com/$GH_USER/$REPO.git"
  git push -u origin main --force
}

echo "==> 尝试开启 GitHub Pages"
gh api -X POST "repos/$GH_USER/$REPO/pages" \
  -f 'source[branch]=main' -f 'source[path]=/' 2>/dev/null || echo "Pages 可能已开启或需手动在 Settings→Pages 开启"

echo "==> 完成"
echo "网站地址：https://$GH_USER.github.io/$REPO/"
echo "部署完成。"
