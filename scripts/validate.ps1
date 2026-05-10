Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$errors = 0

Write-Host "Voice Clove validation"
Write-Host "======================"

$sourceFiles = Get-ChildItem -Recurse -File |
  Where-Object {
    $_.FullName -notmatch "\\node_modules\\|\\.git\\|\\dist\\|\\.restore_zip\\" -and
    $_.Extension -match "\\.(js|ts|jsx|tsx|json|yaml|yml|md|toml)$"
  }

$platformRefs = $sourceFiles | Select-String -Pattern "legacy-platform-marker" -CaseSensitive:$false
if ($platformRefs) {
  Write-Host "Found platform-specific references:"
  $platformRefs | ForEach-Object { Write-Host $_ }
  $errors++
} else {
  Write-Host "No platform-specific references found."
}

$winRefs = $sourceFiles | Select-String -Pattern "windows-fallback|win_fallback|WindowsFallback" -CaseSensitive:$false
if ($winRefs) {
  Write-Host "Found retired engine references:"
  $winRefs | ForEach-Object { Write-Host $_ }
  $errors++
} else {
  Write-Host "No retired engine references found."
}

if ((Get-Content -LiteralPath ".gitignore") -contains ".env") {
  Write-Host ".env is ignored."
} else {
  Write-Host ".env is not ignored."
  $errors++
}

corepack pnpm run typecheck
corepack pnpm --filter @voice-clove/client run build
corepack pnpm --filter @voice-clove/server run build

if ($errors -gt 0) {
  throw "$errors validation check(s) failed."
}

Write-Host "Validation passed."
