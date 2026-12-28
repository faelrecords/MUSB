$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$source = Join-Path $projectRoot 'native\Musb.WindowsBridge\Program.cs'
$outputDirectory = Join-Path $projectRoot 'native\bin'
$output = Join-Path $outputDirectory 'Musb.WindowsBridge.exe'
$iconDirectory = Join-Path $projectRoot 'build'
$iconPath = Join-Path $iconDirectory 'icon.ico'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$runtime = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\System.Runtime.WindowsRuntime.dll'
$systemRuntime = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\System.Runtime.dll'
$uiAutomationClient = Get-ChildItem -Path (Join-Path $env:WINDIR 'Microsoft.NET\assembly\GAC_MSIL\UIAutomationClient') -Recurse -Filter UIAutomationClient.dll -ErrorAction Stop | Select-Object -First 1 -ExpandProperty FullName
$uiAutomationTypes = Get-ChildItem -Path (Join-Path $env:WINDIR 'Microsoft.NET\assembly\GAC_MSIL\UIAutomationTypes') -Recurse -Filter UIAutomationTypes.dll -ErrorAction Stop | Select-Object -First 1 -ExpandProperty FullName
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
$extensionIconDirectory = Join-Path $projectRoot 'chrome-extension\icons'
New-Item -ItemType Directory -Force -Path $extensionIconDirectory | Out-Null

function New-MusbIconPng([int]$size) {
    $scale = 4
    $canvasSize = $size * $scale
    $bitmap = New-Object System.Drawing.Bitmap $canvasSize, $canvasSize
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.Clear([System.Drawing.Color]::Transparent)
    $unit = $canvasSize / 32.0
    $background = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 34, 12, 14))
    $accent = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 139, 61))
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
    $mPoints = @(
        (New-Object System.Drawing.PointF (5.5*$unit), (23.5*$unit)),
        (New-Object System.Drawing.PointF (5.5*$unit), (8.5*$unit)),
        (New-Object System.Drawing.PointF (9.5*$unit), (8.5*$unit)),
        (New-Object System.Drawing.PointF (14.5*$unit), (15.6*$unit)),
        (New-Object System.Drawing.PointF (19.5*$unit), (8.5*$unit)),
        (New-Object System.Drawing.PointF (23.1*$unit), (8.5*$unit)),
        (New-Object System.Drawing.PointF (23.1*$unit), (23.5*$unit)),
        (New-Object System.Drawing.PointF (19.1*$unit), (23.5*$unit)),
        (New-Object System.Drawing.PointF (19.1*$unit), (15*$unit)),
        (New-Object System.Drawing.PointF (14.5*$unit), (21.2*$unit)),
        (New-Object System.Drawing.PointF (9.8*$unit), (15*$unit)),
        (New-Object System.Drawing.PointF (9.8*$unit), (23.5*$unit))
    )
    $graphics.FillPolygon($accent, $mPoints)
    $graphics.FillRectangle($accent, (26*$unit), (5.5*$unit), (2.8*$unit), (21*$unit))
    $small = New-Object System.Drawing.Bitmap $size, $size
    $smallGraphics = [System.Drawing.Graphics]::FromImage($small)
    $smallGraphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $smallGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $smallGraphics.DrawImage($bitmap, 0, 0, $size, $size)
    $stream = New-Object System.IO.MemoryStream
    $small.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
    $bytes = $stream.ToArray()
    $stream.Dispose(); $smallGraphics.Dispose(); $small.Dispose()
    $backgroundPath.Dispose(); $background.Dispose(); $accent.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
    return $bytes
}

$iconSizes = @(16, 20, 24, 32, 40, 48, 64, 128, 256)
$iconImages = @()
foreach ($size in $iconSizes) {
    [byte[]]$png = @(New-MusbIconPng $size)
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
$trayBytes = New-MusbIconPng 16
[System.IO.File]::WriteAllBytes((Join-Path $iconDirectory 'tray-16.png'), $trayBytes)
foreach ($size in @(16, 32, 48, 128)) {
    [System.IO.File]::WriteAllBytes((Join-Path $extensionIconDirectory ("icon{0}.png" -f $size)), (New-MusbIconPng $size))
}
$writer.Dispose()
$iconStream.Dispose()

& $compiler /nologo /target:exe /platform:x64 /optimize+ /warn:4 /out:$output `
  /reference:$runtime `
  /reference:$systemRuntime `
  /reference:$uiAutomationClient `
  /reference:$uiAutomationTypes `
  /reference:$($windowsMetadata.FullName) `
  /reference:System.Web.Extensions.dll `
  /reference:System.Drawing.dll `
  $source

if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar a ponte nativa (código $LASTEXITCODE)." }
Write-Host "Ponte nativa criada em $output"
Write-Host "Ícone criado em $iconPath"
