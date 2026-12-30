#!/usr/bin/env bash
# Rehearse the pending migrations of a commit on a TEMPORARY copy of a production database, then delete the copy.
# Runs in the deploy workflow (or by hand with admin AWS credentials). The copy holds real data: it is private,
# reachable only from the UAT box, tagged, and ALWAYS deleted at the end, even when the migrations fail.
#
#   rehearse-migrations.sh --label <main|audit> --snapshot <snapshot id> --sha <commit> --repo <sonar|tools> \
#                          --script <migrate:deploy:db1|migrate:deploy:db2> [--run-id <n>]
set -Eeuo pipefail
export AWS_PAGER="" AWS_REGION="${AWS_REGION:-ap-southeast-1}"
LABEL=""; SNAP=""; SHA=""; REPO=""; SCRIPT=""; RUN="${GITHUB_RUN_ID:-manual$(date +%s)}"
while [ $# -gt 0 ]; do case "$1" in
  --label) LABEL="$2"; shift 2;; --snapshot) SNAP="$2"; shift 2;; --sha) SHA="$2"; shift 2;;
  --repo) REPO="$2"; shift 2;; --script) SCRIPT="$2"; shift 2;; --run-id) RUN="$2"; shift 2;; *) echo "unknown option $1"; exit 2;; esac; done
[[ "$LABEL" =~ ^(main|audit)$ && "$SHA" =~ ^[0-9a-f]{40}$ && "$REPO" =~ ^(sonar|tools)$ && "$SCRIPT" =~ ^migrate:deploy:db[12]$ && -n "$SNAP" ]] || { echo "bad arguments"; exit 2; }

RUNNER="${REHEARSAL_RUNNER_INSTANCE:-i-0563b4c915f3e0e84}"        # the UAT box
SG="${REHEARSAL_SG:-sg-0f5ef71534f7010cd}"                        # rds-ec2-4: 5432 from the UAT box only
SUBNETS="${REHEARSAL_SUBNET_GROUP:-rds-ec2-db-subnet-group-1}"
PGROUP="${REHEARSAL_PARAM_GROUP:-timezone-asia-group}"; OGROUP="${REHEARSAL_OPTION_GROUP:-default:postgres-17}"
CLASS="${REHEARSAL_CLASS:-db.t4g.small}"
ID="sonar-rehearsal-${LABEL}-${RUN}"; PARAM="/sonar/rehearsal/${ID}"
EXPIRES="$(date -u -d '+6 hours' +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u -v+6H +%Y-%m-%dT%H:%M:%SZ)"

cleanup(){
  echo "== cleanup: deleting the temporary copy $ID"
  aws rds delete-db-instance --db-instance-identifier "$ID" --skip-final-snapshot --delete-automated-backups --query 'DBInstance.DBInstanceStatus' --output text 2>/dev/null || echo "(no instance to delete)"
  aws ssm delete-parameter --name "$PARAM" 2>/dev/null || true
}
trap cleanup EXIT

echo "== restore $SNAP to $ID ($CLASS, private, reachable only from the UAT box)"
aws rds restore-db-instance-from-db-snapshot --db-instance-identifier "$ID" --db-snapshot-identifier "$SNAP" \
  --db-instance-class "$CLASS" --db-subnet-group-name "$SUBNETS" --vpc-security-group-ids "$SG" \
  --no-publicly-accessible --no-multi-az --no-auto-minor-version-upgrade --no-copy-tags-to-snapshot \
  --db-parameter-group-name "$PGROUP" --option-group-name "$OGROUP" \
  --tags Key=purpose,Value=migration-rehearsal Key=source,Value="$SNAP" Key=expires,Value="$EXPIRES" \
  --query 'DBInstance.DBInstanceIdentifier' --output text
aws rds wait db-instance-available --db-instance-identifier "$ID"

echo "== replace the password of the copy (the production password is never used here)"
PW="$(openssl rand -hex 24)"
[ -n "${GITHUB_ACTIONS:-}" ] && echo "::add-mask::$PW"
aws rds modify-db-instance --db-instance-identifier "$ID" --master-user-password "$PW" --backup-retention-period 0 --apply-immediately --query 'DBInstance.DBInstanceStatus' --output text
sleep 60
aws rds wait db-instance-available --db-instance-identifier "$ID"
aws ssm put-parameter --name "$PARAM" --type SecureString --value "$PW" --overwrite --tier Standard --query Version --output text >/dev/null
HOST="$(aws rds describe-db-instances --db-instance-identifier "$ID" --query 'DBInstances[0].Endpoint.Address' --output text)"
DBUSER="$(aws rds describe-db-instances --db-instance-identifier "$ID" --query 'DBInstances[0].MasterUsername' --output text)"

echo "== run $SCRIPT from commit ${SHA:0:9} on the UAT box against the copy"
CMD="$(aws ssm send-command --instance-ids "$RUNNER" --document-name SONAR-Rehearse --timeout-seconds 3000 \
  --parameters "repo=$REPO,sha=$SHA,host=$HOST,param=$PARAM,script=$SCRIPT,user=$DBUSER" --comment "migration rehearsal $ID" --query Command.CommandId --output text)"
STATUS=Pending
for _ in $(seq 1 300); do
  sleep 10
  STATUS="$(aws ssm get-command-invocation --command-id "$CMD" --instance-id "$RUNNER" --query Status --output text 2>/dev/null || echo Pending)"
  case "$STATUS" in Pending|InProgress|Delayed) ;; *) break;; esac
done
echo "rehearsal status: $STATUS"
aws ssm get-command-invocation --command-id "$CMD" --instance-id "$RUNNER" --query StandardOutputContent --output text | sed -E "s/${PW}/***/g"
aws ssm get-command-invocation --command-id "$CMD" --instance-id "$RUNNER" --query StandardErrorContent --output text | sed -E "s/${PW}/***/g" | tail -20 >&2 || true
[ "$STATUS" = Success ]
