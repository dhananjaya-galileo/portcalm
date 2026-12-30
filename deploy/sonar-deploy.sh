#!/usr/bin/env bash
# Deploy one Sonar tree (main app or tools) on the box it runs on.
#
#   sonar-deploy.sh <sonar|tools> <branch> [--dry-run] [--force] [--allow-switch]
#
# Runs as the app user (ubuntu). Reads per-box settings from /etc/sonar-deploy.env
# (see deploy/env/*.env.example). Steps: lock, backup, fetch from the `pc` remote,
# fast-forward only, stop apps, build, migrate, restart, health check, pm2 save. If the build or the health check fails after the apps were
# stopped, it moves back to the previous commit, rebuilds and restarts, then exits non-zero.
#
#   --dry-run       fetch and show what would happen; change nothing
#   --force         rebuild and restart even when there is nothing new
#   --allow-switch  allow moving the checkout to a different branch or to a commit that is
#                   not a fast-forward (first prod deploy off a hotfix branch). Backup is taken first.
set -Eeuo pipefail

TARGET="${1:-}"; BRANCH="${2:-}"; shift 2 || true
DRY=0; FORCE=0; SWITCH=0
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1;; --force) FORCE=1;; --allow-switch) SWITCH=1;;
    *) echo "unknown option: $a" >&2; exit 2;;
  esac
done
case "$TARGET" in sonar|tools) ;; *) echo "usage: $0 <sonar|tools> <branch> [--dry-run] [--force] [--allow-switch]" >&2; exit 2;; esac
[[ "$BRANCH" =~ ^[A-Za-z0-9._/-]+$ ]] || { echo "bad branch name" >&2; exit 2; }

# shellcheck disable=SC1091
source /etc/sonar-deploy.env
if [ "$TARGET" = sonar ]; then
  DIR="$SONAR_DIR"; APPS="$SONAR_APPS"; HEALTH="$SONAR_HEALTH"; PARTS=(backend client)
else
  DIR="$TOOLS_DIR"; APPS="$TOOLS_APPS"; HEALTH="$TOOLS_HEALTH"; PARTS=(backend frontend)
fi
REMOTE="${DEPLOY_REMOTE:-pc}"

STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$HOME/deploy-logs" "$HOME/backups"
LOG="$HOME/deploy-logs/$STAMP-$ENV_NAME-$TARGET.log"
exec > >(tee -a "$LOG") 2>&1
echo "== deploy $ENV_NAME/$TARGET branch=$BRANCH dry=$DRY force=$FORCE switch=$SWITCH ($STAMP)"

exec 9>"/tmp/sonar-deploy-$TARGET.lock"
flock -n 9 || { echo "another deploy of $TARGET is running"; exit 1; }

export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" >/dev/null 2>&1
[ -n "${NODE_VERSION:-}" ] && nvm use "$NODE_VERSION" >/dev/null
echo "node $(node -v), pm2 $(pm2 -v 2>/dev/null | tail -1)"

cd "$DIR"
CUR_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
OLD="$(git rev-parse HEAD)"
echo "== fetch $REMOTE $BRANCH"
git fetch -q "$REMOTE" "$BRANCH"
NEW="$(git rev-parse FETCH_HEAD)"
echo "current $CUR_BRANCH ${OLD:0:9} -> target ${NEW:0:9}"

# Local edits on the box. npm rewrites lockfiles when someone runs `npm install` by hand; the deploy installs
# from the lockfile in git (npm ci), so those edits are dropped. A tracked file deleted by hand is restored
# when the target commit deletes it too, so the merge can remove it cleanly. Any other local change is refused.
if [ "$DRY" = 1 ]; then
  git diff --name-only | sed 's/^/(dry run) local change on the box, handled or refused by a real run: /'
else
  for f in package-lock.json backend/package-lock.json client/package-lock.json frontend/package-lock.json; do
    if [ -f "$f" ] && ! git diff --quiet -- "$f"; then echo "dropping local edits to $f (npm side effect)"; git checkout -q -- "$f"; fi
  done
  for f in $(git diff --name-only --diff-filter=D); do
    if ! git cat-file -e "$NEW:$f" 2>/dev/null; then echo "restoring $f (deleted by hand; the target commit deletes it too)"; git checkout -q -- "$f"; fi
  done
  git diff --quiet || { echo "tracked files have local changes in $DIR; refusing"; git status --short | grep -v '^??' | head; exit 1; }
fi

FF=1; git merge-base --is-ancestor "$OLD" "$NEW" || FF=0
if [ "$OLD" = "$NEW" ] && [ "$FORCE" = 0 ]; then
  if [ "$CUR_BRANCH" != "$BRANCH" ] && [ "$SWITCH" = 1 ] && [ "$DRY" = 0 ]; then
    git checkout -q -B "$BRANCH" "$NEW"; echo "same commit; checkout renamed from $CUR_BRANCH to $BRANCH; nothing to deploy"
  else echo "nothing new; done"; fi
  exit 0
fi
if { [ "$CUR_BRANCH" != "$BRANCH" ] || [ "$FF" = 0 ]; } && [ "$SWITCH" = 0 ]; then
  echo "REFUSING: checkout is on '$CUR_BRANCH' and the target is not a plain fast-forward of it."
  echo "Use --allow-switch for a deliberate move (a backup is taken first)."; exit 1
fi
CHANGED="$(git diff --name-only "$OLD" "$NEW" 2>/dev/null || true)"
changed(){ printf '%s\n' "$CHANGED" | grep -Eq "$1"; }
MODE=auto; [ "$FF" = 0 ] && MODE=all      # unknown history: rebuild everything
[ "$FORCE" = 1 ] && MODE=all
echo "mode=$MODE; changed paths (first 15):"; printf '%s\n' "$CHANGED" | head -15
if [ "$DRY" = 1 ]; then echo "dry run: stopping here"; exit 0; fi
APP_CHANGED=0; for part in "${PARTS[@]}"; do changed "^$part/" && APP_CHANGED=1; done
if [ "$MODE" = auto ] && [ "$APP_CHANGED" = 0 ]; then
  echo "== only non-app files changed (docs, workflows, deploy files): moving the checkout, apps are NOT restarted"
  if [ "$FF" = 1 ] && [ "$CUR_BRANCH" = "$BRANCH" ]; then git merge --ff-only -q "$NEW"; else git checkout -q -B "$BRANCH" "$NEW"; fi
  echo "== DONE $ENV_NAME/$TARGET ${OLD:0:9} -> ${NEW:0:9} (no restart)"; exit 0
fi

echo "== backup"
tar --exclude=node_modules --exclude=.next --exclude=dist --exclude=.git -czf "$HOME/backups/$STAMP-$ENV_NAME-$TARGET-pre-deploy.tgz" . 2>&1 | tail -2 || true
echo "$OLD" > "$HOME/backups/$STAMP-$ENV_NAME-$TARGET-pre-deploy-HEAD.txt"

health(){
  local ok=1 item url re code n
  for item in $HEALTH; do
    url="${item%%|*}"; re="${item#*|}"; n=0
    while :; do
      code="$(curl -s -o /dev/null -m 10 -w '%{http_code}' "$url" || true)"
      if [[ "$code" =~ $re ]]; then echo "health ok $code $url"; break; fi
      n=$((n+1)); [ "$n" -ge 12 ] && { echo "health FAILED $code $url"; ok=0; break; }
      sleep 5
    done
  done
  [ "$ok" = 1 ]
}

build_part(){   # $1 = backend|client|frontend, $2 = "all" to force
  local part="$1"
  [ -d "$DIR/$part" ] || return 0
  if [ "$2" != all ] && ! changed "^$part/"; then echo "no changes in $part; skipping build"; return 0; fi
  echo "== build $part"
  cd "$DIR/$part"
  if [ "$2" = all ] || changed "^$part/package(-lock)?\.json$" || [ ! -d node_modules ]; then
    npm ci --no-audit --no-fund 2>&1 | tail -3 || return 1
  fi
  if [ "$part" = backend ]; then
    # the main app's build script only generates the first Prisma client and the tools build generates none: generate both here
    for g in generate:db1 generate:db2; do
      if grep -q "\"$g\":" package.json; then npm run "$g" 2>&1 | tail -2 || return 1; fi
    done
    rm -rf dist
    NODE_OPTIONS="--max-old-space-size=${BUILD_HEAP_MB:-4096}" npm run build 2>&1 | tail -4 || return 1
  else
    rm -rf .next
    NODE_OPTIONS="--max-old-space-size=${BUILD_HEAP_MB:-4096}" npm run build 2>&1 | tail -6 || return 1
  fi
  cd "$DIR"
}

migrate(){
  [ -d "$DIR/backend" ] || return 0
  if [ "$1" = all ] || changed '^backend/(prisma|prismaSecondary)/'; then
    echo "== migrate (main db)"; ( cd "$DIR/backend" && npm run migrate:deploy:db1 2>&1 | tail -4 ) || return 1
    if { [ "$1" = all ] || changed '^backend/prismaSecondary/'; } && grep -q '"migrate:deploy:db2"' "$DIR/backend/package.json"; then
      echo "== migrate (audit db)"; ( cd "$DIR/backend" && npm run migrate:deploy:db2 2>&1 | tail -4 ) || return 1
    fi
  else echo "no schema changes; skipping migrate"; fi
}

run_all(){      # $1 = all|auto
  local mode="$1" p
  echo "== stop apps: $APPS"; for a in $APPS; do pm2 stop "$a" >/dev/null 2>&1 || true; done
  # build first, migrate second: a failed build must never leave the database changed
  for p in "${PARTS[@]}"; do build_part "$p" "$mode" || return 1; done
  migrate "$mode" || return 1
  echo "== restart apps"; for a in $APPS; do pm2 restart "$a" --update-env >/dev/null 2>&1 || pm2 start "$a" >/dev/null 2>&1; done
  sleep 10; pm2 list | grep -E "$(echo $APPS | tr ' ' '|')" || true
  health || return 1
}

echo "== move to ${NEW:0:9}"
if [ "$FF" = 1 ] && [ "$CUR_BRANCH" = "$BRANCH" ]; then git merge --ff-only -q "$NEW"; else git checkout -q -B "$BRANCH" "$NEW"; fi

if run_all "$MODE"; then
  pm2 save >/dev/null 2>&1 || true
  echo "== DONE $ENV_NAME/$TARGET ${OLD:0:9} -> ${NEW:0:9}"
  exit 0
fi

echo "!! deploy FAILED; rolling back to ${OLD:0:9} and rebuilding"
git checkout -q "$CUR_BRANCH" 2>/dev/null || true
git reset -q --hard "$OLD" || true
if run_all all; then echo "!! rolled back OK to ${OLD:0:9} (the new version is NOT live)"; else echo "!!! ROLLBACK ALSO FAILED: manual action needed"; fi
exit 1
