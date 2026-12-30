"""Daily clean-up of the temporary things the Sonar pipelines create. Runs in AWS (EventBridge schedule), not in GitHub.

Deletes only:
  1. manual RDS snapshots named sonar-*-pre-deploy-* when they are older than RETAIN_DAYS and are not among the newest
     KEEP_NEWEST of the same source database; and manual snapshots named sonarqa-before-* / sonar-uat-before-* when they
     are older than RETAIN_DAYS;
  2. leftover migration-rehearsal copies (RDS instances named sonar-rehearsal-*) older than REHEARSAL_HOURS;
  3. leftover rehearsal password parameters (/sonar/rehearsal/*) older than REHEARSAL_HOURS.
Everything else (automatic snapshots, AWS Backup snapshots, real databases) is never touched. DRY_RUN defaults to true:
set the environment variable DRY_RUN=false to delete for real.
"""
import datetime
import json
import os

import boto3

KEEP_PATTERNS = ("sonar-prod-pre-deploy-", "sonar-auditlog-pre-deploy-", "sonar-uat-pre-deploy-")  # restore points: also keep the newest few
AGE_PATTERNS = ("sonarqa-before-", "sonar-uat-before-")                                                # one-off manual snapshots: age only
PATTERNS = KEEP_PATTERNS + AGE_PATTERNS
REHEARSAL_PREFIX = "sonar-rehearsal-"
PARAM_PREFIX = "/sonar/rehearsal/"


def snapshots_to_delete(snaps, now, retain_days, keep_newest):
    """snaps: list of dicts with DBSnapshotIdentifier, DBInstanceIdentifier, SnapshotCreateTime, Status."""
    cutoff = now - datetime.timedelta(days=retain_days)
    by_source, delete, keep = {}, [], []
    for s in snaps:
        name = s["DBSnapshotIdentifier"]
        if s.get("Status") != "available" or not s.get("SnapshotCreateTime"):
            continue
        if name.startswith(KEEP_PATTERNS):
            by_source.setdefault(s["DBInstanceIdentifier"], []).append(s)
        elif name.startswith(AGE_PATTERNS):
            (keep if s["SnapshotCreateTime"] > cutoff else delete).append(name)
    for group in by_source.values():
        group.sort(key=lambda s: s["SnapshotCreateTime"], reverse=True)
        for i, s in enumerate(group):
            (keep if (i < keep_newest or s["SnapshotCreateTime"] > cutoff) else delete).append(s["DBSnapshotIdentifier"])
    return sorted(delete), sorted(keep)


def handler(event, context):
    dry = os.environ.get("DRY_RUN", "true").lower() != "false"
    days = int(os.environ.get("RETAIN_DAYS", "14"))
    keep_newest = int(os.environ.get("KEEP_NEWEST", "3"))
    hours = int(os.environ.get("REHEARSAL_HOURS", "6"))
    now = datetime.datetime.now(datetime.timezone.utc)
    rds, ssm = boto3.client("rds"), boto3.client("ssm")
    result = {"dry_run": dry, "retain_days": days, "keep_newest": keep_newest, "rehearsal_hours": hours,
              "snapshots_deleted": [], "snapshots_kept": [], "rehearsal_instances_deleted": [], "rehearsal_parameters_deleted": [], "errors": []}

    snaps = []
    for page in rds.get_paginator("describe_db_snapshots").paginate(SnapshotType="manual"):
        snaps += page["DBSnapshots"]
    delete, keep = snapshots_to_delete(snaps, now, days, keep_newest)
    result["snapshots_kept"] = keep
    for name in delete:
        try:
            if not dry:
                rds.delete_db_snapshot(DBSnapshotIdentifier=name)
            result["snapshots_deleted"].append(name)
        except Exception as e:  # keep going; report at the end
            result["errors"].append(f"snapshot {name}: {e}")

    cutoff = now - datetime.timedelta(hours=hours)
    for page in rds.get_paginator("describe_db_instances").paginate():
        for i in page["DBInstances"]:
            name = i["DBInstanceIdentifier"]
            if name.startswith(REHEARSAL_PREFIX) and i.get("DBInstanceStatus") != "deleting" and i.get("InstanceCreateTime", now) < cutoff:
                try:
                    if not dry:
                        rds.delete_db_instance(DBInstanceIdentifier=name, SkipFinalSnapshot=True, DeleteAutomatedBackups=True)
                    result["rehearsal_instances_deleted"].append(name)
                except Exception as e:
                    result["errors"].append(f"instance {name}: {e}")

    flt = [{"Key": "Name", "Option": "BeginsWith", "Values": [PARAM_PREFIX]}]
    for page in ssm.get_paginator("describe_parameters").paginate(ParameterFilters=flt):
        for p in page["Parameters"]:
            if p["Name"].startswith(PARAM_PREFIX) and p.get("LastModifiedDate", now) < cutoff:
                try:
                    if not dry:
                        ssm.delete_parameter(Name=p["Name"])
                    result["rehearsal_parameters_deleted"].append(p["Name"])
                except Exception as e:
                    result["errors"].append(f"parameter {p['Name']}: {e}")

    print(json.dumps(result, default=str))
    return result
