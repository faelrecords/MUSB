$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$source = Join-Path $projectRoot 'native\Sidehum.WindowsBridge\Program.cs'
$outputDirectory = Join-Path $projectRoot 'native\bin'
$output = Join-Path $outputDirectory 'Sidehum.WindowsBridge.exe'
$iconDirectory = Join-Path $projectRoot 'build'
$iconPath = Join-Path $iconDirectory 'icon.ico'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$runtime = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\System.Runtime.WindowsRuntime.dll'
$systemRuntime = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\System.Runtime.dll'
$metadataRoot = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\UnionMetadata'
$windowsMetadata = Get-ChildItem -Path $metadataRoot -Recurse -Filter Windows.winmd -ErrorAction Stop |
  Where-Object { $_.FullName -notlike '*\Facade\*' } |
  Sort-Object FullName -Descending |
  Select-Object -First 1

if (-not (Test-Path $compiler)) { throw "Compilador C# do .NET Framework não encontrado: $compiler" }
if (-not (Test-Path $runtime)) { throw "System.Runtime.WindowsRuntime.dll não encontrado: $runtime" }
if (-not $windowsMetadata) { throw "Windows.winmd não encontrado em $metadataRoot" }

New-Item -ItemType Directory -Force -Path $outputDirectory | Out-Null
New-Item -ItemType Directory -Force -Path $iconDirectory | Out-Null

Add-Type -AssemblyName System.Drawing
function New-SidehumIconPng([int]$size) {
    $scale = 4
    $canvasSize = $size * $scale
    $bitmap = New-Object System.Drawing.Bitmap $canvasSize, $canvasSize
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.Clear([System.Drawing.Color]::Transparent)
    $unit = $canvasSize / 32.0
    $background = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 14, 17, 19))
    $accent = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 30, 215, 96))
    $backgroundPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $radius = 7 * $unit
    $edge = 1 * $unit
    $diameter = $radius * 2
    $backgroundPath.AddArc($edge, $edge, $diameter, $diameter, 180, 90)
    $backgroundPath.AddArc($canvasSize - $edge - $diameter, $edge, $diameter, $diameter, 270, 90)
    $backgroundPath.AddArc($canvasSize - $edge - $diameter, $canvasSize - $edge - $diameter, $diameter, $diameter, 0, 90)
    $backgroundPath.AddArc($edge, $canvasSize - $edge - $diameter, $diameter, $diameter, 90, 90)
    $backgroundPath.CloseFigure()
    $graphics.FillPath($background, $backgroundPath)
    # The same line as BrandMark, in Common.tsx.
    $pen = New-Object System.Drawing.Pen $accent, (3.4*$unit)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $curve = 17.6,11.3, 16.6,9.3, 14.6,8.3, 12.3,8.3, 9.1,8.3, 7,10, 7,12.3, 7,18, 18.2,14, 18.2,19.7, 18.2,22, 16,23.7, 12.6,23.7, 9.9,23.7, 7.7,22.6, 6.7,20.6
    $points = for ($index = 0; $index -lt $curve.Count; $index += 2) { New-Object System.Drawing.PointF ($curve[$index]*$unit), ($curve[$index + 1]*$unit) }
    $graphics.DrawBeziers($pen, [System.Drawing.PointF[]]$points)
    $graphics.DrawLine($pen, [single](25*$unit), [single](6.9*$unit), [single](25*$unit), [single](25.1*$unit))
    $small = New-Object System.Drawing.Bitmap $size, $size
    $smallGraphics = [System.Drawing.Graphics]::FromImage($small)
    $smallGraphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $smallGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $smallGraphics.DrawImage($bitmap, 0, 0, $size, $size)
    $stream = New-Object System.IO.MemoryStream
    $small.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
    $bytes = $stream.ToArray()
    $stream.Dispose(); $smallGraphics.Dispose(); $small.Dispose()
    $backgroundPath.Dispose(); $background.Dispose(); $pen.Dispose(); $accent.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
    return $bytes
}

$iconSizes = @(16, 20, 24, 32, 40, 48, 64, 128, 256)
$iconImages = @()
foreach ($size in $iconSizes) {
    [byte[]]$png = @(New-SidehumIconPng $size)
    $iconImages += ,$png
}
$iconStream = New-Object System.IO.MemoryStream
$writer = New-Object System.IO.BinaryWriter $iconStream
$writer.Write([uint16]0)
$writer.Write([uint16]1)
$writer.Write([uint16]$iconSizes.Count)
$offset = 6 + (16 * $iconSizes.Count)
for ($index = 0; $index -lt $iconSizes.Count; $index++) {
    $size = $iconSizes[$index]
    [byte[]]$bytes = $iconImages[$index]
    $writer.Write([byte]$(if ($size -eq 256) { 0 } else { $size }))
    $writer.Write([byte]$(if ($size -eq 256) { 0 } else { $size }))
    $writer.Write([byte]0); $writer.Write([byte]0)
    $writer.Write([uint16]1); $writer.Write([uint16]32)
    $writer.Write([uint32]$bytes.Length); $writer.Write([uint32]$offset)
    $offset += $bytes.Length
}
foreach ($bytes in $iconImages) { $writer.Write([byte[]]$bytes) }
[System.IO.File]::WriteAllBytes($iconPath, $iconStream.ToArray())
$trayBytes = New-SidehumIconPng 16
[System.IO.File]::WriteAllBytes((Join-Path $iconDirectory 'tray-16.png'), $trayBytes)
$writer.Dispose()
$iconStream.Dispose()

& $compiler /nologo /target:exe /platform:x64 /optimize+ /warn:4 /out:$output `
  /reference:$runtime `
  /reference:$systemRuntime `
  /reference:$($windowsMetadata.FullName) `
  /reference:System.Web.Extensions.dll `
  /reference:System.Drawing.dll `
  $source

if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar a ponte nativa (código $LASTEXITCODE)." }
Write-Host "Ponte nativa criada em $output"
Write-Host "Ícone criado em $iconPath"
