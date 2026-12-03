# 배포: 모든 여행지 빌드 → 문법 검사 → 커밋 → GitHub에 푸시 (GitHub Pages가 자동으로 갱신)
# 실행: 이 폴더에서  powershell -ExecutionPolicy Bypass -File .\deploy.ps1 "변경 내용 한 줄"
param([string]$Message = '사이트 갱신')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

# 1) 여행지별 빌드 (index.src.html + 데이터 → index.html)
Get-ChildItem trips -Directory | Where-Object { Test-Path "$($_.FullName)\build.js" } | ForEach-Object {
  Push-Location $_.FullName
  node build.js
  if ($LASTEXITCODE -ne 0) { throw "빌드 실패: $($_.Name)" }
  # 빌드된 페이지(index.html, la.html 등 · 편집용 *.src.html 제외)의 인라인 스크립트 문법 검사
  $dirName = $_.Name
  Get-ChildItem -File -Filter *.html | Where-Object { $_.Name -notlike '*.src.html' } | ForEach-Object {
    $h = [IO.File]::ReadAllText($_.FullName)
    $js = ([regex]::Matches($h, '(?s)<script>(.*?)</script>') | ForEach-Object { $_.Groups[1].Value }) -join "`n"
    $tmp = Join-Path $env:TEMP 'honeymoon-check.js'
    [IO.File]::WriteAllText($tmp, $js)
    node --check $tmp
    if ($LASTEXITCODE -ne 0) { throw "스크립트 문법 오류: $dirName/$($_.Name)" }
  }
  Pop-Location
}

# 2) 변경이 있으면 새 배포 번호 기록(새 버전 알림용 version.json) → 커밋 후 푸시
#    빌드하면 페이지의 APP_VERSION이 dev로 돌아가므로, 기존 번호를 먼저 되돌린 뒤 실제 변경 여부를 판단
node tools/stamp-version.js keep
if ($LASTEXITCODE -ne 0) { throw '배포 번호 복원 실패' }
if (-not (git status --porcelain)) { Write-Host '변경 없음 - 배포 생략'; exit 0 }
node tools/stamp-version.js
if ($LASTEXITCODE -ne 0) { throw '배포 번호 기록 실패' }
git add -A
git commit -m $Message
git push origin main
Write-Host '푸시 완료 - 1~2분 뒤 GitHub Pages에 반영됩니다.'
