# Daily clean-up (AWS Lambda `sonar-housekeeping`)

Runs in AWS, not in GitHub: EventBridge rule `sonar-housekeeping-daily` (02:30 UTC) invokes the Lambda `sonar-housekeeping`
(python3.12, role `sonar-housekeeping-role`, logs kept 30 days in `/aws/lambda/sonar-housekeeping`).

It deletes only:
- manual RDS snapshots `sonar-prod-pre-deploy-*`, `sonar-auditlog-pre-deploy-*`, `sonar-uat-pre-deploy-*` older than 14 days and not among the newest 3 of the same database;
- manual RDS snapshots `sonarqa-before-*` and `sonar-uat-before-*` older than 14 days;
- leftover migration-rehearsal instances `sonar-rehearsal-*` and parameters `/sonar/rehearsal/*` older than 6 hours.

Automatic snapshots, AWS Backup snapshots and real databases are never touched; the role's IAM policy allows deleting only the patterns above.
Settings are environment variables on the function: `DRY_RUN` (`false` deletes; anything else only reports), `RETAIN_DAYS` (14),
`KEEP_NEWEST` (3), `REHEARSAL_HOURS` (6). The deployed code is this file; update it with
`zip function.zip lambda_function.py && aws lambda update-function-code --function-name sonar-housekeeping --zip-file fileb://function.zip`.
