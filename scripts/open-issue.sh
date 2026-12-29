#!/usr/bin/env bash
# Raise an alarm: open an issue, or add to the one already open with this title,
# and assign it to ALERT_USER. GitHub emails the person an issue is assigned to,
# whether or not anybody watches the repository.
#
# Usage: GH_TOKEN=... ALERT_USER=<login> scripts/open-issue.sh <title> <body>
set -euo pipefail

title=$1
body=$2

number=$(gh issue list --repo "$GITHUB_REPOSITORY" --state open --limit 200 --json number,title \
  --jq "[.[] | select(.title == \"$title\") | .number][0] // empty")
if [ -n "$number" ]; then
  gh issue comment "$number" --repo "$GITHUB_REPOSITORY" --body "$body"
else
  url=$(gh issue create --repo "$GITHUB_REPOSITORY" --title "$title" --body "$body")
  echo "$url"
  number=${url##*/}
fi

# Last, and allowed to fail: an issue assigned to nobody is better than none.
gh issue edit "$number" --repo "$GITHUB_REPOSITORY" --add-assignee "$ALERT_USER" ||
  echo "::warning::Could not assign issue $number to $ALERT_USER, so nobody is emailed. Set the ALERT_GITHUB_USER repository variable to a person who can see this repository."
