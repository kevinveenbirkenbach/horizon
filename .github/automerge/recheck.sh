#!/usr/bin/env bash
# Environment:
#   GH_TOKEN           merge App token
#   GITHUB_EVENT_PATH  payload of the pull_request_target labeled event
#   GITHUB_REPOSITORY  owner/name of this repository
#   GITHUB_RUN_ATTEMPT 1 on the first run, higher on every re-run
#   TITLE              title of the failing merge-approved check runs revoke.sh posts
# Exit codes:
#   0  the label still stands as owner-label.sh demands, the pull request is merged,
#      or revoke.sh withdrew the approval
#   1  revoke.sh failed
set -euo pipefail

pr_url=$(jq -r .pull_request.html_url "$GITHUB_EVENT_PATH")

bash .github/automerge/owner-label.sh && exit 0
[ "$(gh pr view "${pr_url}" --json state --jq .state)" = MERGED ] && exit 0
bash .github/automerge/revoke.sh
