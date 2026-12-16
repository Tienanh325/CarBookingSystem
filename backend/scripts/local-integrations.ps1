$ErrorActionPreference = "Stop"
$root = (Resolve-Path "$PSScriptRoot/../../.local").Path
if (!(Get-NetTCPConnection -LocalPort 6384 -State Listen -ErrorAction SilentlyContinue)) {
  Start-Process -FilePath (Resolve-Path "$root/redis44/*/redis-server.exe").Path -WorkingDirectory "$root/redis44" -ArgumentList "local.conf" -WindowStyle Hidden
}
if (!(Get-NetTCPConnection -LocalPort 9044 -State Listen -ErrorAction SilentlyContinue)) {
  $config = Get-Content "$root/infra44.env" -Raw | ConvertFrom-StringData
  $env:RUSTFS_ACCESS_KEY = $config.OBJECT_STORAGE_ACCESS_KEY
  $env:RUSTFS_SECRET_KEY = $config.OBJECT_STORAGE_SECRET_KEY
  $env:RUSTFS_ADDRESS = "127.0.0.1:9044"
  $env:RUSTFS_CONSOLE_ENABLE = "false"
  $env:RUSTFS_CONSOLE_ADDRESS = "127.0.0.1:9045"
  $dir = "$root/rustfs44"
  New-Item -ItemType Directory -Force "$dir/data" | Out-Null
  Start-Process -FilePath "$dir/rustfs.exe" -WorkingDirectory $dir -ArgumentList "server","data" -WindowStyle Hidden -RedirectStandardError "$dir/error.log" -RedirectStandardOutput "$dir/output.log"
}
