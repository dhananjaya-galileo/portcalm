#!/usr/bin/env bash
# Runs on the UAT box, as the app user (through the SSM document SONAR-Rehearse).
# Applies the pending Prisma migrations of one commit to a TEMPORARY copy of a production database, from a scratch
# folder. It never touches the UAT apps or the UAT database: the target host must be a sonar-rehearsal-* instance.
#
#   sonar-rehearse.sh <sonar|tools> <40-char commit> <rehearsal db host> <ssm parameter holding the password> <migrate:deploy:db1|migrate:deploy:db2> <db user>
set -Eeuo pipefail
REPO="${1:-}"; SHA="${2:-}"; HOST="${3:-}"; PARAM="${4:-}"; SCRIPT="${5:-}"; DBUSER="${6:-}"
[[ "$REPO" =~ ^(sonar|tools)$ ]] || { echo "bad repo"; exit 2; }
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "bad commit"; exit 2; }
[[ "$HOST" =~ ^sonar-rehearsal-[a-z0-9-]{1,50}\.[a-z0-9]+\.ap-southeast-1\.rds\.amazonaws\.com$ ]] || { echo "refusing: host is not a rehearsal instance"; exit 2; }
[[ "$PARAM" =~ ^/sonar/rehearsal/sonar-rehearsal-[a-z0-9-]{1,50}$ ]] || { echo "bad parameter name"; exit 2; }
[[ "$SCRIPT" =~ ^migrate:deploy:db[12]$ ]] || { echo "bad script"; exit 2; }
[[ "$DBUSER" =~ ^[a-z_][a-z0-9_]{0,40}$ ]] || { echo "bad db user"; exit 2; }
case "$REPO" in sonar) DIR=/home/ubuntu/sonar;; tools) DIR=/home/ubuntu/sonar-tools;; esac

export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" >/dev/null 2>&1
WORK="$(mktemp -d /home/ubuntu/rehearsal.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT

PW="$(aws ssm get-parameter --name "$PARAM" --with-decryption --query Parameter.Value --output text --region ap-southeast-1)"
[ -n "$PW" ] || { echo "no password"; exit 2; }

echo "== fetch ${SHA:0:9} ($REPO) and unpack only the Prisma files"
cd "$DIR"
git fetch -q pc "$SHA" || git fetch -q pc
git cat-file -e "$SHA^{commit}"
git archive "$SHA" -- backend/prisma backend/prismaSecondary backend/prisma.config.ts backend/prismaSecondary.config.ts backend/package.json backend/package-lock.json | tar -x -C "$WORK"
cd "$WORK/backend"
echo "== install (scratch folder)"
nice -n 10 npm ci --no-audit --no-fund 2>&1 | tail -2
export DATABASE_URL_POSTGRES="postgresql://${DBUSER}:${PW}@${HOST}:5432/postgres?sslmode=require"
export DATABASE_URL_POSTGRES_SECONDARY="$DATABASE_URL_POSTGRES"
echo "== $SCRIPT against the rehearsal copy"
npm run "$SCRIPT" 2>&1 | sed -E "s/${PW}/***/g"
echo "== rehearsal migrations OK"
