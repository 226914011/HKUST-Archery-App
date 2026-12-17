<#
.SYNOPSIS
    每日同步 HKAA 賽事與公眾假期，失敗會自動重試。

.DESCRIPTION
    這是給 Windows 工作排程器呼叫的無人值守腳本，不是給人互動用的。

    - 最多嘗試 5 次；每次失敗後等待 30/60/90/120 秒再試
    - 成功後把 JSON 一併寫到 src/data 與 docs（GitHub Pages），只 commit 這兩個檔案
    - commit 後 push 到 origin/main，GitHub Pages 由 push 自動重建
    - 5 次都失敗就寫 logs/LAST_ERROR.txt、發出 Windows 事件記錄、以 exit 1 結束
      （排程器的「上次執行結果」也會是 0x1）

.PARAMETER NoCommit
    只更新 JSON，不建立 git commit，也不 push。

.EXAMPLE
    pwsh -NoProfile -File tools\sync_calendar_job.ps1
#>
[CmdletBinding()]
param(
    [switch]$NoCommit,
    # 正式值就是需求指定的 5 次；可用參數覆寫來做故障演練
    [int]$MaxAttempts = 5,
    # 第 n 次失敗後等待 RetryDelaySeconds * n 秒
    [int]$RetryDelaySeconds = 30
)

$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $RepoRoot 'logs'
$LogFile = Join-Path $LogDir 'calendar-sync.log'
$ErrorFile = Join-Path $LogDir 'LAST_ERROR.txt'
$DataRelPaths = @('src/data/hkaa-calendar.json', 'docs/hkaa-calendar.json')
$DataPath = Join-Path $RepoRoot $DataRelPaths[0]
$PagesPath = Join-Path $RepoRoot $DataRelPaths[1]
$VendorLib = Join-Path $RepoRoot '.vendor/pylib'
$PythonPathFile = Join-Path $RepoRoot '.vendor/python-path.txt'

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')

    $line = '{0} [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message
    Add-Content -Path $LogFile -Value $line -Encoding utf8

    # 交給排程器收集（主控台輸出也會進到它的歷程）
    if ($Level -eq 'ERROR') { [Console]::Error.WriteLine($line) } else { Write-Host $line }
}

# 日誌不要無限長大
if ((Test-Path $LogFile) -and (Get-Item $LogFile).Length -gt 1MB) {
    Move-Item -Path $LogFile -Destination (Join-Path $LogDir 'calendar-sync.old.log') -Force
}

function Resolve-Python {
    # 1) 明確指定
    if ($env:CALENDAR_PYTHON -and (Test-Path $env:CALENDAR_PYTHON)) {
        return $env:CALENDAR_PYTHON
    }

    # 2) setup 時記下來的那一個
    if (Test-Path $PythonPathFile) {
        $recorded = (Get-Content $PythonPathFile -Raw).Trim()
        if ($recorded -and (Test-Path $recorded)) { return $recorded }
    }

    # 3) DSH 內建的 Python（3.12）
    $candidates = @(
        (Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe')
    )

    # 4) PATH 上的 python（排除 Windows Store 的轉接程式）
    foreach ($name in @('python', 'python3')) {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd -and $cmd.Source -notmatch 'WindowsApps') { $candidates += $cmd.Source }
    }

    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path $candidate)) { return $candidate }
    }

    throw '找不到可用的 Python；請設定 CALENDAR_PYTHON 或執行 tools\register_calendar_job.ps1'
}

function Invoke-Sync {
    param([string]$Python, [string]$OutputPath)

    $env:PYTHONPATH = $VendorLib
    $script = Join-Path $RepoRoot 'tools\sync_hkaa_calendar.py'

    $output = & $Python $script --output $OutputPath 2>&1 | Out-String
    $code = $LASTEXITCODE

    foreach ($lineContent in ($output -split "`r?`n")) {
        if ($lineContent.Trim()) { Write-Log ("  " + $lineContent.Trim()) }
    }

    if ($code -ne 0) { throw "同步腳本以 exit code $code 結束" }
    if (-not (Test-Path $OutputPath)) { throw '同步腳本沒有產出檔案' }
}

function Get-FileStamp {
    param([string]$Path)

    if (-not (Test-Path $Path)) { return '' }
    return (Get-FileHash -Path $Path -Algorithm SHA256).Hash
}

function Publish-Data {
    param([string]$SourcePath)

    $before = Get-FileStamp -Path $DataPath
    $pagesBefore = Get-FileStamp -Path $PagesPath
    $after = Get-FileStamp -Path $SourcePath
    if (($before -eq $after) -and ($pagesBefore -eq $after)) {
        Write-Log '資料沒有變動'
        return $false
    }

    Copy-Item -Path $SourcePath -Destination $DataPath -Force
    Copy-Item -Path $SourcePath -Destination $PagesPath -Force
    Write-Log '資料已更新（src/data 與 docs）'

    if ($NoCommit) {
        Write-Log '已指定 -NoCommit，略過 commit'
        return $true
    }

    try {
        & git -C $RepoRoot add -- $DataRelPaths 2>&1 | Out-Null
        $staged = & git -C $RepoRoot diff --cached --name-only 2>&1
        if (-not ($staged -match 'hkaa-calendar')) {
            Write-Log 'git 沒有偵測到需要提交的變更' 'WARN'
            return $true
        }

        $message = 'chore(calendar): daily sync {0}' -f (Get-Date -Format 'yyyy-MM-dd')
        & git -C $RepoRoot commit -m $message -- $DataRelPaths 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Log "已 commit：$message"
        } else {
            Write-Log 'git commit 失敗（檔案已更新，未提交）' 'WARN'
        }
    } catch {
        Write-Log "git 操作失敗：$($_.Exception.Message)" 'WARN'
    }

    return $true
}

function Push-ToRemote {
    # 把本機 commit 推到 origin/main；GitHub Pages 由 push 自動重建。
    # 排程以 Windows PowerShell 執行，PATH 未必有 Git Credential Manager 的目錄。
    try {
        $branch = (& git -C $RepoRoot rev-parse --abbrev-ref HEAD 2>&1 | Out-String).Trim()
        if ($branch -ne 'main') {
            Write-Log "目前分支是 $branch（不是 main）；略過 push" 'WARN'
            return $false
        }

        $gitCommand = Get-Command git -ErrorAction SilentlyContinue
        if ($gitCommand) {
            $gitRoot = Split-Path -Parent (Split-Path -Parent $gitCommand.Source)
            $gcmDir = Join-Path $gitRoot 'mingw64\bin'
            if (Test-Path $gcmDir) { $env:Path = "$gcmDir;$env:Path" }
        }

        # 無人值守：不要彈出 GCM 的互動視窗，也不要等終端輸入
        $env:GIT_TERMINAL_PROMPT = '0'
        $env:GCM_INTERACTIVE = 'never'

        # git push 會把正常進度寫到 stderr；Windows PowerShell 5.1 在 Stop 模式下
        # 會把它當成終止錯誤，所以 push 期間改用 Continue。
        $previousPreference = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            for ($pushAttempt = 1; $pushAttempt -le 3; $pushAttempt++) {
                $output = & git -C $RepoRoot push origin main 2>&1 | Out-String
                if ($LASTEXITCODE -eq 0) {
                    Write-Log '已 push 到 origin/main（GitHub Pages 會自動更新）'
                    return $true
                }
                Write-Log ("git push 失敗（第 {0}/3 次）：{1}" -f $pushAttempt, $output.Trim()) 'WARN'
                if ($pushAttempt -lt 3) { Start-Sleep -Seconds (15 * $pushAttempt) }
            }
        } finally {
            $ErrorActionPreference = $previousPreference
        }
        return $false
    } catch {
        Write-Log "git push 例外：$($_.Exception.Message)" 'WARN'
        return $false
    }
}

function Send-FailureSignal {
    param([string]$Reason)

    $payload = @(
        "時間: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
        "原因: $Reason"
        "嘗試次數: $MaxAttempts"
        "日誌: $LogFile"
        '處理: 檢查網路後手動執行 `powershell -NoProfile -ExecutionPolicy Bypass -File tools\sync_calendar_job.ps1`'
    ) -join "`r`n"

    Set-Content -Path $ErrorFile -Value $payload -Encoding utf8
    Write-Log "同步失敗（已嘗試 $MaxAttempts 次）：$Reason" 'ERROR'

    # 事件檢視器是唯一在半夜也看得到的地方（沒有權限建立來源時就跳過）
    try {
        Write-EventLog -LogName Application -Source 'Application' -EventId 1000 -EntryType Error `
            -Message "HKAA 賽程同步失敗：$Reason" -ErrorAction Stop
    } catch {
        Write-Log '無法寫入 Windows 事件記錄（略過）' 'WARN'
    }
}

# ---------------------------------------------------------------------------

Write-Log "===== 開始同步（最多 $MaxAttempts 次）====="

$python = $null
$tempOutput = Join-Path $env:TEMP ('hkaa-calendar-job-{0}.json' -f (Get-Date -Format 'yyyyMMddHHmmss'))
$lastError = $null

for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
    try {
        if (-not $python) { $python = Resolve-Python }
        Write-Log "第 $attempt 次嘗試（python: $python）"

        Invoke-Sync -Python $python -OutputPath $tempOutput
        $changed = Publish-Data -SourcePath $tempOutput

        if ($changed -and -not $NoCommit) {
            if (-not (Push-ToRemote)) {
                Write-Log '推送失敗：資料已 commit 在本機，但 GitHub Pages 尚未更新' 'ERROR'
                if (Test-Path $tempOutput) { Remove-Item $tempOutput -Force }
                exit 1
            }
        }

        if (Test-Path $ErrorFile) { Remove-Item $ErrorFile -Force }
        $summary = if ($changed) { '有更新' } else { '無變更' }
        Write-Log ("===== 完成（{0}）=====" -f $summary)
        if (Test-Path $tempOutput) { Remove-Item $tempOutput -Force }
        exit 0
    } catch {
        $lastError = $_.Exception.Message
        Write-Log "第 $attempt 次失敗：$lastError" 'WARN'

        # 被中斷（程序被殺、網路斷線、暫時性錯誤）就在下一次重試
        if ($attempt -lt $MaxAttempts) {
            $delay = $RetryDelaySeconds * $attempt
            Write-Log "等待 $delay 秒後重試"
            if ($delay -gt 0) { Start-Sleep -Seconds $delay }
        }
    }
}

if (Test-Path $tempOutput) { Remove-Item $tempOutput -Force }
Send-FailureSignal -Reason "$lastError"
exit 1
