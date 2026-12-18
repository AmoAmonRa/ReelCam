param([switch]$Uninstall)
$ErrorActionPreference='Stop'
$base='HKCU:\Software\Classes\CLSID'
$id='{5C2CD55C-92AD-4999-8666-912BD3E70018}'
$filter="$base\$id"
$device="$base\{860BB310-5D01-11D0-BD3B-00A0C911CE86}\Instance\$id"
$native='HKCU:\Software\Google\Chrome\NativeMessagingHosts\app.reelcam.host'
$dir=Join-Path $PSScriptRoot 'host'
$dll=Join-Path $PSScriptRoot 'vendor\UnityCapture\Install\UnityCaptureFilter64.dll'
foreach ($key in @($filter,$device,$native)) {
    if ((Test-Path -LiteralPath $key) -and ((Get-Item -LiteralPath $key).GetValue('ReelCamOwner') -ne $PSScriptRoot)) {
        throw "Registration already exists at $key. Leaving it unchanged."
    }
}
if ($Uninstall) {
    foreach ($key in @($device,$filter,$native)) {
        if (Test-Path -LiteralPath $key) { Remove-Item -LiteralPath $key -Recurse }
    }
    return
}
if ((Get-FileHash $dll).Hash -ne '72812F5363D8ECB45632253F8C8C888844B1B62E27616F3C8CC21064CCDE25E5') { throw 'Camera filter hash mismatch.' }
$python=(Get-Command python.exe).Source
$ffmpeg=(Get-Command ffmpeg.exe).Source
& $python -c 'import tkinter, PIL.Image'
if ($LASTEXITCODE) { throw 'Install Pillow and tkinter first.' }
@('@echo off',('set "REEL_FFMPEG='+$ffmpeg+'"'),('"'+$python+'" -u "%~dp0camera.py"')) | Set-Content "$dir\launch.cmd" -Encoding ascii
@{name='app.reelcam.host';description='ReelCam';path="$dir\launch.cmd";type='stdio';allowed_origins=@('chrome-extension://gakokahjmnjggfnhnhpclmbkahmndlhg/')} | ConvertTo-Json | Set-Content "$dir\host.json" -Encoding ascii
foreach ($key in @($filter,$device,$native)) {
    if (!(Test-Path -LiteralPath $key)) { New-Item -Path $key -Force | Out-Null }
    Set-ItemProperty -LiteralPath $key -Name ReelCamOwner -Value $PSScriptRoot
}
$server="$filter\InprocServer32"
if (!(Test-Path $server)) {New-Item $server | Out-Null}
Set-Item $server -Value $dll
Set-ItemProperty $server ThreadingModel Both
Set-ItemProperty $device CLSID $id
Set-ItemProperty $device FriendlyName 'ReelCam'
Set-ItemProperty $device DevicePath 'reelcam:video7'
Set-Item $native -Value "$dir\host.json"
Write-Output 'ReelCam registered for this Windows account.'
