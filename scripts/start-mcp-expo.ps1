param([Parameter(ValueFromRemainingArguments = $true)][string[]]$ExpoArgs)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$stdoutLog = Join-Path $projectRoot 'mcp-gateway.log'
$stderrLog = Join-Path $projectRoot 'mcp-gateway.err.log'
$expectedGatewayVersion = '0.4.0'
$mcp = $null
$ownsMcp = $false
try {
  $existingHealth = $null
  try { $existingHealth = Invoke-RestMethod -Uri 'http://127.0.0.1:8797/health' -TimeoutSec 5 } catch { }
  $portInUse = [bool](netstat -ano | Select-String 'LISTENING\s+\d+$' | Select-String ':8797')
  if ($existingHealth.ok -and $existingHealth.version -eq $expectedGatewayVersion) {
    Write-Host 'Reusing existing healthy MCP gateway on http://127.0.0.1:8797' -ForegroundColor Green
  } else {
    if ($portInUse) {
      $existingPid = netstat -ano | Select-String 'LISTENING\s+\d+$' | Select-String ':8797' | ForEach-Object { ($_ -split '\s+')[-1] } | Select-Object -First 1
      if ($existingPid) { Write-Host "Stopping outdated MCP gateway PID $existingPid" -ForegroundColor Yellow; Stop-Process -Id ([int]$existingPid) -Force; Start-Sleep -Milliseconds 500 }
    }
    $mcp = Start-Process -FilePath 'node.exe' -ArgumentList @('--env-file=.env', 'mcp-server/server.mjs') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog -PassThru
    $ownsMcp = $true
    Write-Host "MCP gateway started (PID $($mcp.Id)) on http://127.0.0.1:8797" -ForegroundColor Cyan
  }
  $ready = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    if ($mcp -and $mcp.HasExited) { break }
    try { $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8797/health' -TimeoutSec 2; if ($health.ok) { $ready = $true; break } } catch { }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) {
    $errorTail = if (Test-Path $stderrLog) { (Get-Content -LiteralPath $stderrLog -Tail 20) -join "`n" } else { 'No gateway error log was created.' }
    $outputTail = if (Test-Path $stdoutLog) { (Get-Content -LiteralPath $stdoutLog -Tail 20) -join "`n" } else { 'No gateway output log was created.' }
    throw "MCP gateway did not become ready on http://127.0.0.1:8797.`nSTDOUT:`n$outputTail`nSTDERR:`n$errorTail"
  }
  Write-Host 'MCP gateway health check passed.' -ForegroundColor Green
  & npm.cmd run web -- @ExpoArgs
} finally {
  if ($ownsMcp -and $mcp -and -not $mcp.HasExited) { Stop-Process -Id $mcp.Id -Force }
}
