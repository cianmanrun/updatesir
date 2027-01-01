# Install only from the independent, reviewed runtime directory with pinned dependencies.
$ErrorActionPreference='Stop'
$taskName='HostZero-Official-v1'
if(Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue){throw 'HostZero task already installed.'}
$account=[Security.Principal.WindowsIdentity]::GetCurrent().Name
$script=Join-Path $PSScriptRoot 'operator.ps1'
$ps=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$action=New-ScheduledTaskAction -Execute $ps -Argument ('-WindowStyle Hidden -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "'+$script+'" start') -WorkingDirectory $PSScriptRoot
$trigger=New-ScheduledTaskTrigger -AtLogOn -User $account
$policy=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 10 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
$principal=New-ScheduledTaskPrincipal -UserId $account -RunLevel Limited -LogonType Interactive
Register-ScheduledTask -Action $action -Trigger $trigger -Settings $policy -TaskName $taskName -Principal $principal -Description 'Official HostZero opt-in distributions. Requires a separately pinned mint and verified creator fee assignment.' | Out-Null
Start-ScheduledTask -TaskName $taskName

