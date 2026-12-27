$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "frontend")
if (-not (Test-Path ".env.local")) {
    Copy-Item ".env.example" ".env.local"
    Write-Host "Created frontend\.env.local. Fill in Supabase URL and publishable key, then run this script again."
    exit 0
}
if (-not (Test-Path "node_modules")) {
    npm install
}
npm run dev
