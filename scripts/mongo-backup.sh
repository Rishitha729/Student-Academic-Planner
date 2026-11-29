#!/bin/sh
set -eu

mkdir -p /backups
while true; do
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  echo "Starting MongoDB backup: ${stamp}"
  if mongodump --uri="$MONGO_URI" --archive="/backups/planner-${stamp}.archive.gz" --gzip; then
    find /backups -type f -name 'planner-*.archive.gz' -mtime "+${BACKUP_RETENTION_DAYS:-7}" -delete
    echo "MongoDB backup completed: ${stamp}"
    sleep "${BACKUP_INTERVAL_SECONDS:-86400}"
  else
    echo "MongoDB backup failed: ${stamp}" >&2
    sleep 60
  fi
done
