Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

corepack pnpm install

if (!(Test-Path -LiteralPath "server/.env")) {
  Copy-Item -LiteralPath "server/.env.example" -Destination "server/.env"
}

if (!(Test-Path -LiteralPath "client/.env.local")) {
  Copy-Item -LiteralPath "client/.env.local.example" -Destination "client/.env.local"
}

Write-Host "Voice Clove setup complete."
