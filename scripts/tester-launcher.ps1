$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$project = Split-Path -Parent $PSScriptRoot
$node = Get-Command node.exe -ErrorAction SilentlyContinue
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
$nodeVersion = if ($node) { & $node.Source --version } else { '' }
$nodeReady = $nodeVersion -match '^v(\d+)\.' -and [int]$Matches[1] -ge 24
$logs = Join-Path ([IO.Path]::GetTempPath()) ('Punchly Tester\' + [guid]::NewGuid().ToString('N'))
$state = @{ Preview = $null; Check = $null; Url = $null }

function Add-Button($parent, [string]$label, [scriptblock]$action) {
    $button = New-Object Windows.Forms.Button
    $button.Text = $label
    $button.AutoSize = $true
    $button.Height = 32
    $button.Add_Click($action)
    $parent.Controls.Add($button)
    return $button
}

function Add-Label($parent, [string]$label) {
    $control = New-Object Windows.Forms.Label
    $control.Text = $label
    $control.AutoSize = $true
    $control.Margin = New-Object Windows.Forms.Padding(3, 8, 3, 3)
    $parent.Controls.Add($control)
    return $control
}

function Add-Row($layout) {
    $row = New-Object Windows.Forms.FlowLayoutPanel
    $row.AutoSize = $true
    $row.AutoSizeMode = 'GrowAndShrink'
    $row.Dock = 'Fill'
    $row.Margin = New-Object Windows.Forms.Padding(0, 4, 0, 4)
    $layout.Controls.Add($row)
    return $row
}

function Add-Choice($row, [string[]]$labels, [int]$width) {
    $control = New-Object Windows.Forms.ComboBox
    $control.DropDownStyle = 'DropDownList'
    $control.Width = $width
    $control.Items.AddRange($labels)
    $control.SelectedIndex = 0
    $row.Controls.Add($control)
    return $control
}

function Open-Path([string]$path) {
    try { Start-Process -FilePath $path }
    catch { [void][Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Punchly Tester') }
}

function Edit-Config([string]$file) {
    Start-Process -FilePath 'notepad.exe' -ArgumentList ('"' + (Join-Path $project $file) + '"')
}

function Read-Log([string]$file) {
    Get-Content -LiteralPath $file -Encoding UTF8 -Raw -ErrorAction SilentlyContinue
}

function Start-Task([string]$kind, [string]$exe, [string[]]$arguments) {
    if ($state[$kind]) { return }
    $destination = $outputs[$kind]
    $tabs.SelectedTab = $destination.Parent
    if (!$nodeReady -or ($kind -eq 'Check' -and !$npm)) {
        $destination.Text = 'Install Node.js 24 or newer with npm, then reopen Punchly Tester.'
        return
    }
    try {
        [void][IO.Directory]::CreateDirectory($logs)
        $prefix = Join-Path $logs ($kind + '-' + [guid]::NewGuid().ToString('N'))
        $job = @{ Out = $prefix + '.log'; Err = $prefix + '.errors.log'; Cancelled = $false }
        $job.Process = Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory $project `
            -WindowStyle Hidden -RedirectStandardOutput $job.Out -RedirectStandardError $job.Err -PassThru
        # Keep the process handle available for ExitCode after a Windows PowerShell child exits.
        [void]$job.Process.Handle
        $destination.Text = 'Starting...'
        $state[$kind] = $job
    } catch {
        $destination.Text = $_.Exception.Message
    }
    Refresh-Buttons
}

function Stop-Task([string]$kind) {
    $job = $state[$kind]
    if (!$job -or $job.Cancelled -or $job.Process.HasExited) { return }
    # Stop this launcher's process tree without blocking the window while it exits.
    Start-Process -FilePath "$env:SystemRoot\System32\taskkill.exe" `
        -ArgumentList @('/PID', $job.Process.Id, '/T', '/F') -WindowStyle Hidden
    $job.Cancelled = $true
}

function Refresh-Buttons {
    $launchPreview.Enabled = !$state.Preview
    $stopPreview.Enabled = [bool]$state.Preview
    $viewPreview.Enabled = $viewSettings.Enabled = [bool]$state.Url
    $runCheck.Enabled = !$state.Check
    $stopCheck.Enabled = [bool]$state.Check
}

$form = New-Object Windows.Forms.Form
$form.Text = 'Punchly Tester'
$form.Font = New-Object Drawing.Font('Segoe UI', 10)
$form.AutoScaleMode = 'Dpi'
$form.ClientSize = New-Object Drawing.Size(860, 605)
$form.MinimumSize = New-Object Drawing.Size(795, 485)
$form.StartPosition = 'CenterScreen'

$layout = New-Object Windows.Forms.TableLayoutPanel
$layout.Dock = 'Fill'
$layout.Padding = New-Object Windows.Forms.Padding(16)
$layout.ColumnCount = 1
$layout.RowCount = 6
for ($index = 0; $index -lt 5; $index++) {
    [void]$layout.RowStyles.Add((New-Object Windows.Forms.RowStyle('AutoSize')))
}
[void]$layout.RowStyles.Add((New-Object Windows.Forms.RowStyle('Percent', 100)))
$form.Controls.Add($layout)

$intro = Add-Row $layout
$title = Add-Label $intro 'Punchly Tester'
$title.Font = New-Object Drawing.Font('Segoe UI', 15, [Drawing.FontStyle]::Bold)
$runtime = if ($nodeReady -and $npm) { "Node.js $nodeVersion" } else { 'Requires Node.js 24+ and npm' }
[void](Add-Label $intro ("$runtime   |   $project"))

$previewRow = Add-Row $layout
[void](Add-Label $previewRow 'Preview')
$preview = Add-Choice $previewRow @('App at current time', 'App at a test date and time', 'Defaults and SFX', 'Defaults and SFX at a test date') 245
$preview.AccessibleName = 'Preview mode'
$launchPreview = Add-Button $previewRow 'Start preview' {
    $arguments = @('scripts/preview-date.mjs')
    if ($preview.SelectedIndex -ge 2) { $arguments += '--config' }
    if ($preview.SelectedIndex % 2 -eq 1) {
        $culture = [Globalization.CultureInfo]::InvariantCulture
        $arguments += @($testDate.Value.ToString('yyyy-MM-dd', $culture), $testTime.Value.ToString('HH:mm', $culture))
    }
    $state.Url = $null
    $previewStatus.Text = 'Starting preview...'
    Start-Task 'Preview' $node.Source $arguments
    if (!$state.Preview) { $previewStatus.Text = 'Preview unavailable. See the preview log.' }
    Refresh-Buttons
}
$stopPreview = Add-Button $previewRow 'Stop' { Stop-Task 'Preview' }
$viewPreview = Add-Button $previewRow 'Open browser' { if ($state.Url) { Open-Path $state.Url } }
$viewSettings = Add-Button $previewRow 'App settings' {
    if ($state.Url) { Open-Path ([uri]::new([uri]$state.Url, '/#settings-view').AbsoluteUri) }
}

$clockRow = Add-Row $layout
[void](Add-Label $clockRow 'Test date')
$testDate = New-Object Windows.Forms.DateTimePicker
$testDate.Format = 'Short'
$testDate.Width = 132
$testDate.AccessibleName = 'Preview test date'
$clockRow.Controls.Add($testDate)
[void](Add-Label $clockRow 'Local time')
$testTime = New-Object Windows.Forms.DateTimePicker
$testTime.Format = 'Custom'
$testTime.CustomFormat = 'HH:mm'
$testTime.ShowUpDown = $true
$testTime.Width = 80
$testTime.Value = [DateTime]::Today.AddHours(9)
$testTime.AccessibleName = 'Preview local time'
$clockRow.Controls.Add($testTime)
$previewStatus = Add-Label $clockRow 'Each preview uses a fresh localhost port.'
$testDate.Enabled = $testTime.Enabled = $false
$preview.Add_SelectedIndexChanged({ $testDate.Enabled = $testTime.Enabled = $preview.SelectedIndex % 2 -eq 1 })

$editRow = Add-Row $layout
[void](Add-Label $editRow 'Config')
[void](Add-Button $editRow 'Edit app defaults' { Edit-Config 'config/app-defaults.json' })
[void](Add-Button $editRow 'Edit SFX settings' { Edit-Config 'config/ui-sounds.ts' })
[void](Add-Button $editRow 'Configuration guide' { Edit-Config 'docs/UI-SOUNDS.md' })
[void](Add-Button $editRow 'Project folder' { Open-Path $project })

$checks = @(
    @{ Name = 'All npm tests'; Args = 'test' },
    @{ Name = 'Full preflight (updates generated files)'; Args = 'run preflight' },
    @{ Name = 'Type checks'; Args = 'run typecheck' },
    @{ Name = 'Build sound bundle'; Args = 'run build' },
    @{ Name = 'Sync release files'; Args = 'run release:sync' },
    @{ Name = 'Check release files'; Args = 'run release:check' },
    @{ Name = 'Check links'; Args = 'run links:check' },
    @{ Name = 'Install dependencies (npm ci)'; Args = 'ci' }
)
$checkRow = Add-Row $layout
[void](Add-Label $checkRow 'Checks')
$checkChoice = Add-Choice $checkRow ($checks | ForEach-Object { $_.Name }) 294
$checkChoice.AccessibleName = 'npm check'
$runCheck = Add-Button $checkRow 'Run' {
    $command = $checks[$checkChoice.SelectedIndex].Args
    Start-Task 'Check' "$env:SystemRoot\System32\cmd.exe" @('/d', '/c', 'npm.cmd', $command)
}
$stopCheck = Add-Button $checkRow 'Cancel' { Stop-Task 'Check' }
[void](Add-Button $checkRow 'Log files' {
    [void][IO.Directory]::CreateDirectory($logs)
    Open-Path $logs
})

$tabs = New-Object Windows.Forms.TabControl
$tabs.Dock = 'Fill'
$layout.Controls.Add($tabs)
$outputs = @{}
foreach ($kind in @('Preview', 'Check')) {
    $tab = New-Object Windows.Forms.TabPage("$kind log")
    $output = New-Object Windows.Forms.TextBox
    $output.Dock = 'Fill'
    $output.Multiline = $true
    $output.ReadOnly = $true
    $output.WordWrap = $false
    $output.ScrollBars = 'Both'
    $output.Font = New-Object Drawing.Font('Consolas', 10)
    $output.AccessibleName = "$kind output"
    $tab.Controls.Add($output)
    $tabs.TabPages.Add($tab)
    $outputs[$kind] = $output
}

$poll = New-Object Windows.Forms.Timer
$poll.Interval = 350
$poll.Add_Tick({
    foreach ($kind in @('Preview', 'Check')) {
        $job = $state[$kind]
        if (!$job) { continue }
        $stdout = Read-Log $job.Out
        $stderr = Read-Log $job.Err
        $output = if ($stderr) { "$stdout`r`n--- Errors and warnings ---`r`n$stderr" } else { $stdout }
        if ($kind -eq 'Preview' -and !$state.Url -and !$job.Cancelled -and !$job.Process.HasExited -and
            $stdout -match '(?m)^Open (http://127\.0\.0\.1:\d+/\S*) to preview ') {
            $state.Url = $Matches[1]
            $previewStatus.Text = $state.Url
            Open-Path $state.Url
        }
        if ($job.Process.HasExited) {
            $exitCode = $job.Process.ExitCode
            $result = if ($job.Cancelled) { 'Stopped.' } elseif ($exitCode -eq 0) { 'Finished.' }
                elseif ($null -eq $exitCode) { 'Process exited. Exit status unavailable.' }
                else { "Failed (exit code $exitCode)." }
            $output = "$output`r`n$result"
            $job.Process.Dispose()
            $state[$kind] = $null
            if ($kind -eq 'Preview') {
                $state.Url = $null
                $previewStatus.Text = $result
            }
        }
        $output = $output -replace '(?<!\r)\n', "`r`n"
        if ($output -and $outputs[$kind].Text -ne $output) {
            $outputs[$kind].Text = $output
            $outputs[$kind].SelectionStart = $outputs[$kind].TextLength
            $outputs[$kind].ScrollToCaret()
        }
    }
    Refresh-Buttons
})

$form.Add_FormClosed({
    $poll.Stop()
    Stop-Task 'Preview'
    Stop-Task 'Check'
})
Refresh-Buttons
$poll.Start()
[void]$form.ShowDialog()
$poll.Dispose()
$form.Dispose()
