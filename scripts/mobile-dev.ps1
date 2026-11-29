param([Parameter(Mandatory = $true)][string]$Address)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$ip = $null
if (-not [System.Net.IPAddress]::TryParse($Address, [ref]$ip) -or $ip.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) {
    throw 'Indica la dirección IPv4 del ordenador en la red Wi-Fi.'
}
if (-not (Get-Command mkcert -ErrorAction SilentlyContinue)) { throw 'Instala mkcert antes de iniciar el modo móvil.' }
if (-not (Test-Path -LiteralPath '.env.functions')) { throw 'Configura .env.functions siguiendo el README antes de continuar.' }

New-Item -ItemType Directory -Force -Path '.mobile' | Out-Null
& mkcert -cert-file '.mobile/cert.pem' -key-file '.mobile/key.pem' $Address
if ($LASTEXITCODE -ne 0) { throw 'No se pudo generar el certificado local.' }
Copy-Item -LiteralPath (Join-Path (mkcert -CAROOT) 'rootCA.pem') -Destination '.mobile/catalogo-ca.crt' -Force

$origin = "https://${Address}:4322"
$functionEnv = Get-Content -LiteralPath '.env.functions' | Where-Object { $_ -notmatch '^\s*APP_SITE_URL\s*=' }
[System.IO.File]::WriteAllLines((Join-Path (Get-Location) '.env.mobile.functions'), [string[]](@($functionEnv) + "APP_SITE_URL=$origin"), (New-Object System.Text.UTF8Encoding $false))
$env:MOBILE_DEV = 'true'
$env:PUBLIC_SUPABASE_URL = $origin
Write-Host "En otra terminal ejecuta: npx supabase functions serve admin-login --env-file .env.mobile.functions"
Write-Host "Abre $origin en el móvil. Certificado raíz: .mobile/catalogo-ca.crt"
& npm run dev -- --host 0.0.0.0 --port 4322 --strictPort
exit $LASTEXITCODE
