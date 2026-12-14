#!/usr/bin/env bash
# Env: GH_TOKEN (merge App token), REPO, HEAD_SHA, PR_URL, TITLE (check run title).
set -euo pipefail

gh api -X POST "repos/${REPO}/check-runs" \
  -f name=merge-approved -f head_sha="${HEAD_SHA}" -f status=completed -f conclusion=success \
  -f "output[title]=${TITLE}" -f "output[summary]=Approves ${HEAD_SHA} only; a new push needs a new approval."
gh pr merge --auto --merge --match-head-commit "${HEAD_SHA}" "${PR_URL}"
