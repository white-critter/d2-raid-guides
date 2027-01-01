#!/usr/bin/env bash
# GitHub 호스팅 실행기 전용. 사이트 원본과 현재 작업의 브랜치가 같을 때만 배포한다.
set -euo pipefail
repo="repos/$GITHUB_REPOSITORY"
site=https://white-critter.github.io/d2-raid-guides
mkdir -p "$QA"
summary() { echo "$1" | tee -a "$GITHUB_STEP_SUMMARY"; }
current() {
  if [[ "$(gh api "$repo/commits/main" --jq .sha)" != "$GITHUB_SHA" ]]; then
    echo "::error::검사 중 main이 변경되어 이전 버전으로 배포하지 않습니다."
    exit 1
  fi
}
static_files() {
  local f
  for f in index.html assets/weekly.js assets/hub.js; do
    curl -fsS --max-time 20 --retry 2 "$site/$f?build=$GITHUB_SHA-$SECONDS" -o "$RUNNER_TEMP/site-check" || return 1
    cmp -s "$f" "$RUNNER_TEMP/site-check" || return 1
  done
}
if [[ "$1" == pages ]]; then
  current
  if ! static_files; then
    # 이미 진행 중인 배포를 새 빌드 요청으로 취소하지 않는다.
    active=0
    for i in {1..10}; do
      sleep 20
      static_files && break
      active=$(gh api "$repo/actions/runs?head_sha=$GITHUB_SHA&per_page=30" \
        --jq '[.workflow_runs[] | select(.name == "pages-build-deployment" and .status != "completed")] | length')
      [[ "$active" -gt 0 ]] || break
    done
    if [[ "$active" -eq 0 ]] && ! static_files; then
      current
      summary "공개 파일이 main과 달라 현재 main으로 Pages 재빌드를 요청합니다."
      gh api --method POST "$repo/pages/builds"
      for i in {1..12}; do
        sleep 20
        static_files && break
      done
    fi
    static_files || { echo "::error::Pages 배포 대기 후에도 정적 파일 불일치"; exit 1; }
  fi
  summary "공개 허브와 주간 일정 스크립트가 main과 일치합니다."
  exit 0
fi

[[ "$1" == data ]]
current
file="$QA/week.json"
today=$(python3 -c 'from tools.weekly import reset, datetime, timezone; print(reset(datetime.now(timezone.utc)).date())')
[[ "$(jq -r .start "$file")" == "$today" ]] || { echo "::error::주차가 바뀌어 게시 중단"; exit 1; }
authgit() { git -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"; }
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
blob=$(git hash-object -w "$file")
tree=$(printf '100644 blob %s\tweek.json\n' "$blob" | git mktree)
parent=()
if authgit ls-remote --exit-code origin refs/heads/weekly-data; then
  authgit fetch --depth=1 origin refs/heads/weekly-data
  parent=(-p FETCH_HEAD)
fi
if [[ ${#parent[@]} -eq 0 || "$(git rev-parse 'FETCH_HEAD^{tree}')" != "$tree" ]]; then
  commit=$(git commit-tree "$tree" "${parent[@]}" -m "주간 활동 대조 $(date -u +%F)")
  authgit push origin "$commit:refs/heads/weekly-data"
  summary "일정 교정 게시 완료 · $commit"
else
  summary "게시된 데이터가 동일해 기존 커밋을 유지합니다."
fi

# 실제 방문자와 같은 캐시 키로 확인한다. GitHub의 공개 캐시가 갱신되는 시간을 허용한다.
for i in {1..20}; do
  if curl -fsS --max-time 15 "https://raw.githubusercontent.com/$GITHUB_REPOSITORY/weekly-data/week.json" -o "$RUNNER_TEMP/published" &&
      cmp -s "$file" "$RUNNER_TEMP/published"; then
    summary "공개 week.json이 대조 결과와 일치합니다."
    exit 0
  fi
  sleep 20
done
echo "::error::일정 배포 후 공개 데이터 불일치"
exit 1
