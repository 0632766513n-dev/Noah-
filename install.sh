#!/usr/bin/env bash
# Installs the Claude / AI-coding toolset listed in README.md.
# Requirements: git, Node.js >= 18 (npm), and uv (https://docs.astral.sh/uv/).
# Usage: ./install.sh [target-dir-for-cloned-repos]   (default: ~/claude-tools)
set -u
DEST="${1:-$HOME/claude-tools}"
FAILED=()

step() { echo; echo "==> $*"; }
try()  { "$@" || FAILED+=("$*"); }

step "npm CLIs"
try npm install -g \
  @anthropic-ai/claude-code \
  @musistudio/claude-code-router \
  task-master-ai \
  @anthropic-ai/mcpb \
  @continuedev/cli \
  cline

step "Python CLIs (uv tool)"
try uv tool install aider-chat --python 3.12
try uv tool install open-interpreter --python 3.11
try uv tool install SuperClaude
command -v superclaude >/dev/null && try superclaude install

step "Cloning source / reference repos into $DEST"
mkdir -p "$DEST"
REPOS=(
  anthropics/claude-cookbooks
  anthropics/claude-quickstarts
  anthropics/mcpb
  hesreallyhim/awesome-claude-code
  punkpeye/awesome-mcp-servers
  Doriandarko/claude-engineer
  liuyoshio/mcp-compass
  anaisbetts/mcp-installer
  samanhappy/mcphub
  All-Hands-AI/OpenHands
  google/artemis
  wespreadjam/aeo-resources
  wespreadjam/openaeo
)
for r in "${REPOS[@]}"; do
  name="${r#*/}"
  if [ -d "$DEST/$name/.git" ]; then
    echo "update $r"; try git -C "$DEST/$name" pull -q --ff-only
  else
    echo "clone  $r"; try git clone -q --depth 1 "https://github.com/$r.git" "$DEST/$name"
  fi
done

step "Artemis (Android agent + MCP server; needs adb and an Android device/emulator)"
if [ -d "$DEST/artemis" ]; then
  pushd "$DEST/artemis" >/dev/null
  try uv sync && try uv tool install -e . && try uv run artemis mcp --install claude
  popd >/dev/null
fi
command -v adb >/dev/null || echo "NOTE: install adb (Android platform-tools) for Artemis"

step "OpenAEO skill (AEO / GEO audit plugin for Claude Code)"
if command -v claude >/dev/null; then
  try claude plugin marketplace add wespreadjam/openaeo
  try claude plugin install openaeo@jam
else
  echo "NOTE: claude CLI not found; skipped the OpenAEO plugin"
fi

echo
if [ ${#FAILED[@]} -eq 0 ]; then echo "All steps succeeded."; else
  echo "Failed steps:"; printf '  - %s\n' "${FAILED[@]}"; exit 1; fi
