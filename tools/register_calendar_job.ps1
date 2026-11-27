<#
.SYNOPSIS
    註冊（或移除）每日自動同步 HKAA 賽程的 Windows 工作排程。

.DESCRIPTION
    用工作排程器而不是 DSH 的排程：DSH 沒開的時候也要能跑。

    工作設定：
      - 每天 $Time 執行一次
      - StartWhenAvailable：電腦當時關機就等開機後補跑一次
      - 上一次還跑完就不再開新的（MultipleInstancesPolicy=IgnoreNew）
      - 執行時間上限 30 分鐘

.PARAMETER Time
    每日執行時間（24 小時制，預設 03:00）。

.PARAMETER Unregister
    移除這個排程，不再執行。

.PARAMETER RunNow
    註冊後立刻觸發一次。

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File tools\register_calendar_job.ps1 -RunNow
#>
[CmdletBinding()]
param(
    [string]$TaskName = 'HKUST Archery - Calendar Sync',
    [string]$Time = '03:00',
    [switch]$Unregister,
    [switch]$RunNow
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$RunnerPath = Join-Path $RepoRoot 'tools\sync_calendar_job.ps1'

if ($Unregister) {
    schtasks.exe /delete /tn $TaskName /f 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "已移除排程：$TaskName"
        exit 0
    }
    Write-Host "移除失敗或本來就不存在：$TaskName"
    exit 1
}

if (-not (Test-Path $RunnerPath)) {
    throw "找不到執行腳本：$RunnerPath"
}

# 排程會用到的 Python 套件放在 .vendor（不進版控）；缺了就提醒怎麼補
$vendorLib = Join-Path $RepoRoot '.vendor\pylib'
if (-not (Test-Path (Join-Path $vendorLib 'pdfplumber'))) {
    Write-Warning "找不到 $vendorLib\pdfplumber。排程執行時會失敗，請先安裝："
    Write-Warning '  python -m pip install --target .vendor/pylib pdfplumber'
    Write-Warning '  （建議用 Python 3.9+；本機可用 DSH 內建的 3.12）'
}

# 用 Windows PowerShell 5.1：它一定存在，不必依賴 PATH 上的 pwsh
$executable = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "{0}"' -f $RunnerPath

$startBoundary = (Get-Date).ToString('yyyy-MM-dd') + 'T' + $Time + ':00'

$xml = @"
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>每天從 HKAA 官網同步賽事與公眾假期到 src/data/hkaa-calendar.json（失敗自動重試 5 次）</Description>
  </RegistrationInfo>
  <Triggers>
    <CalendarTrigger>
      <StartBoundary>$startBoundary</StartBoundary>
      <Enabled>true</Enabled>
      <ScheduleByDay>
        <DaysInterval>1</DaysInterval>
      </ScheduleByDay>
    </CalendarTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>true</RunOnlyIfNetworkAvailable>
    <AllowHardTerminate>true</AllowHardTerminate>
    <ExecutionTimeLimit>PT30M</ExecutionTimeLimit>
    <Enabled>true</Enabled>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>$executable</Command>
      <Arguments>$arguments</Arguments>
      <WorkingDirectory>$RepoRoot</WorkingDirectory>
    </Exec>
  </Actions>
</Task>
"@

$xmlPath = Join-Path $env:TEMP 'hkaa-calendar-task.xml'
# schtasks 需要 UTF-16 的 XML
[System.IO.File]::WriteAllText($xmlPath, $xml, (New-Object System.Text.UnicodeEncoding($false, $true)))

schtasks.exe /create /tn $TaskName /xml $xmlPath /f | Out-Null
if ($LASTEXITCODE -ne 0) {
    throw "建立排程失敗（schtasks exit $LASTEXITCODE）"
}

Write-Host "已註冊排程：$TaskName（每天 $Time）"
Write-Host "執行指令：$executable $arguments"

if ($RunNow) {
    schtasks.exe /run /tn $TaskName | Out-Null
    Write-Host '已立刻觸發一次（結果看 logs\calendar-sync.log）'
}
