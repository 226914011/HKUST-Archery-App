<#
.SYNOPSIS
    在本機把 src/data 用 HTTP 服務出去，讓手機上的 App 可以直接抓最新賽程。

.DESCRIPTION
    為什麼需要它：賽程 JSON 預設是「打包進 App」的，改了要重新 build 才看得到。
    這支腳本把同一個檔案用 HTTP 服務出來，App 開著就能按「重新整理」拿到新資料，
    完全不用重建 bundle。

    App 會自動用 Metro 的區網位址推導出這個服務的網址
    （exp://192.168.x.x:8081 → http://192.168.x.x:8099/hkaa-calendar.json），
    所以兩邊在同一個 Wi-Fi 下就能運作，不需要任何設定。

    之後改成放到網路上時，只要設定 EXPO_PUBLIC_CALENDAR_URL，App 端程式不用改。

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File tools\serve_calendar.ps1
#>
[CmdletBinding()]
param(
    [int]$Port = 8099
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$DataDir = Join-Path $RepoRoot 'src\data'
$PythonPathFile = Join-Path $RepoRoot '.vendor/python-path.txt'

if (-not (Test-Path (Join-Path $DataDir 'hkaa-calendar.json'))) {
    throw "找不到 $DataDir\hkaa-calendar.json，請先執行 tools\sync_hkaa_calendar.py"
}

function Resolve-Python {
    if ($env:CALENDAR_PYTHON -and (Test-Path $env:CALENDAR_PYTHON)) { return $env:CALENDAR_PYTHON }

    if (Test-Path $PythonPathFile) {
        $recorded = (Get-Content $PythonPathFile -Raw).Trim()
        if ($recorded -and (Test-Path $recorded)) { return $recorded }
    }

    foreach ($candidate in @(
        (Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe')
    )) {
        if (Test-Path $candidate) { return $candidate }
    }

    foreach ($name in @('python', 'python3')) {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd -and $cmd.Source -notmatch 'WindowsApps') { return $cmd.Source }
    }

    throw '找不到 Python；請設定 CALENDAR_PYTHON'
}

$python = Resolve-Python

# 手機要連的是電腦的區網位址，印出來方便直接用瀏覽器驗證
$lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' -and $_.PrefixOrigin -ne 'WellKnown' } |
    Select-Object -First 1).IPAddress

Write-Host "服務目錄：$DataDir"
Write-Host "本機網址：http://localhost:$Port/hkaa-calendar.json"
if ($lanIp) { Write-Host "手機網址：http://${lanIp}:$Port/hkaa-calendar.json" }
Write-Host '按 Ctrl+C 停止。'

& $python -m http.server $Port --directory $DataDir --bind 0.0.0.0
