#!/usr/bin/env bash
set -euo pipefail

REPO_OWNER="RoxyZ7"
REPO_NAME="ASCII-Wallpapers-Antigravity-v2"
REF="${ASCII_WALLPAPERS_REF:-main}"
BASE_URL="https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REF}"

FILES=(
  "manage-wallpapers.cjs"
  "ascii-wallpapers.js"
  "wallpaper-scenes.js"
  "wallpapers-main.js"
)

if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  BOLD=$'\033[1m'
  DIM=$'\033[2m'
  RED=$'\033[31m'
  GREEN=$'\033[32m'
  YELLOW=$'\033[33m'
  CYAN=$'\033[36m'
  RESET=$'\033[0m'
else
  BOLD="" DIM="" RED="" GREEN="" YELLOW="" CYAN="" RESET=""
fi

info()  { printf "%s==>%s %s\n" "$CYAN$BOLD" "$RESET" "$1"; }
ok()    { printf "%s✓%s %s\n" "$GREEN$BOLD" "$RESET" "$1"; }
warn()  { printf "%s!%s %s\n" "$YELLOW$BOLD" "$RESET" "$1" >&2; }
error() { printf "%s✗%s %s\n" "$RED$BOLD" "$RESET" "$1" >&2; }

usage() {
  cat <<EOF
${BOLD}ASCII Wallpapers for Antigravity — CLI Installer${RESET}

Usage:
  curl -fsSL ${BASE_URL}/install.sh | bash
  curl -fsSL ${BASE_URL}/install.sh | bash -s -- [action] [app-or-asar-path]

Actions:
  install     Install or update ASCII wallpapers (default)
  uninstall   Restore the original Antigravity app archive
  restore     Alias for uninstall
  status      Show detected Antigravity version and wallpaper status
  verify      Dry-run archive rebuild and integrity checks without modifying files

Examples:
  curl -fsSL ${BASE_URL}/install.sh | bash
  curl -fsSL ${BASE_URL}/install.sh | bash -s -- uninstall
  curl -fsSL ${BASE_URL}/install.sh | bash -s -- status
  curl -fsSL ${BASE_URL}/install.sh | bash -s -- install /Applications/Antigravity.app
EOF
}

ACTION="install"
CUSTOM_PATH=""

while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    install|uninstall|restore|status|verify)
      ACTION="$1"
      shift
      ;;
    *)
      if [ -z "$CUSTOM_PATH" ]; then
        CUSTOM_PATH="$1"
        shift
      else
        error "Unexpected argument: $1"
        usage >&2
        exit 1
      fi
      ;;
  esac
done

OS="$(uname -s)"
if [ "$OS" != "Darwin" ] && [ "$OS" != "Linux" ]; then
  error "Unsupported OS: $OS. On Windows, use install.ps1 in PowerShell."
  exit 1
fi

check_node() {
  if ! command -v node >/dev/null 2>&1; then
    error "Node.js 18 or newer is required, but 'node' was not found."
    if [ "$OS" = "Darwin" ]; then
      printf "  Install via Homebrew: %sbrew install node%s\n" "$BOLD" "$RESET" >&2
      printf "  Or download from:     https://nodejs.org\n" >&2
    else
      printf "  Install Node.js 18+ from https://nodejs.org or your package manager.\n" >&2
    fi
    exit 1
  fi

  local major
  major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
  if [ "$major" -lt 18 ]; then
    error "Node.js 18+ is required (found $(node -v)). Please upgrade Node.js."
    exit 1
  fi
}

check_running_app() {
  if [ "$ACTION" != "install" ] && [ "$ACTION" != "uninstall" ] && [ "$ACTION" != "restore" ]; then
    return 0
  fi

  local running=0
  if [ "$OS" = "Darwin" ]; then
    if pgrep -f "Antigravity\.app/Contents/MacOS/" >/dev/null 2>&1; then
      running=1
    fi
  else
    if pgrep -f "(^|/)antigravity(\s|$)" >/dev/null 2>&1; then
      running=1
    fi
  fi

  if [ "$running" -eq 1 ]; then
    warn "Antigravity appears to be running."
    warn "Close Antigravity completely before modifying it so the app archive isn't in use."
    if [ "$OS" = "Darwin" ]; then
      printf "  %sTip: press Cmd+Q in Antigravity, then re-run if needed.%s\n" "$DIM" "$RESET" >&2
    fi
  fi
}

download_file() {
  local url="$1"
  local dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$dest"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$dest" "$url"
  else
    error "Neither 'curl' nor 'wget' was found."
    exit 1
  fi
}

TMP_DIR=""
cleanup() {
  if [ -n "$TMP_DIR" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

prepare_workdir() {
  # If executed directly from a local clone of the repo, reuse local files.
  local script_dir=""
  if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
    script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    if [ -f "${script_dir}/manage-wallpapers.cjs" ] && [ -f "${script_dir}/ascii-wallpapers.js" ]; then
      WORK_DIR="$script_dir"
      return 0
    fi
  fi

  TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ascii-wallpapers.XXXXXX")"
  WORK_DIR="$TMP_DIR"
  info "Downloading ASCII Wallpapers (${REF})..."
  for file in "${FILES[@]}"; do
    download_file "${BASE_URL}/${file}" "${WORK_DIR}/${file}"
  done
}

main() {
  printf "\n%sASCII Wallpapers for Antigravity%s\n\n" "$BOLD" "$RESET"
  check_node
  check_running_app
  prepare_workdir

  local node_args=("${WORK_DIR}/manage-wallpapers.cjs" "$ACTION")
  if [ -n "$CUSTOM_PATH" ]; then
    node_args+=("$CUSTOM_PATH")
  fi

  info "Running '${ACTION}'..."
  local output=""
  local status=0
  set +e
  output="$(node "${node_args[@]}" 2>&1)"
  status=$?
  set -e

  if [ "$status" -eq 0 ]; then
    printf "%s\n" "$output"
    echo ""
    if [ "$ACTION" = "install" ]; then
      ok "Done! Reopen Antigravity and click Themes (or press Cmd+Option+W / Ctrl+Alt+W)."
    elif [ "$ACTION" = "uninstall" ] || [ "$ACTION" = "restore" ]; then
      ok "Done! Reopen Antigravity to use the original stock look."
    fi
    exit 0
  fi

  # Retry with sudo automatically if the app folder requires admin privileges
  if printf "%s" "$output" | grep -qiE "Permission denied writing to|EACCES|EPERM"; then
    if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
      warn "Administrator privileges are required to modify Antigravity."
      info "Retrying with sudo..."
      if sudo node "${node_args[@]}"; then
        echo ""
        if [ "$ACTION" = "install" ]; then
          ok "Done! Reopen Antigravity and click Themes (or press Cmd+Option+W / Ctrl+Alt+W)."
        elif [ "$ACTION" = "uninstall" ] || [ "$ACTION" = "restore" ]; then
          ok "Done! Reopen Antigravity to use the original stock look."
        fi
        exit 0
      fi
      exit 1
    fi
  fi

  printf "%s\n" "$output" >&2
  exit "$status"
}

main
