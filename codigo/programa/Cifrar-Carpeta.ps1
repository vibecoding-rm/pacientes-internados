# Ejecutar desde la cuenta que usa Pacientes y con el programa cerrado.
[CmdletBinding(SupportsShouldProcess,ConfirmImpact='High')]
param([Parameter(Mandatory)][string]$Carpeta,
      [Parameter(Mandatory)][switch]$CertificadoRespaldado)
$ErrorActionPreference='Stop'
$dir = Get-Item -LiteralPath $Carpeta
if (!$CertificadoRespaldado -or !$dir.PSIsContainer -or $dir.FullName -eq $dir.Root.FullName) { throw 'Comprueba carpeta y certificado EFS' }
if ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Enlace no permitido' }
if (!(Test-Path -LiteralPath (Join-Path $dir.FullName 'pacientes.db')) -and
    !(Get-ChildItem -LiteralPath $dir.FullName -Filter 'pacientes-*.json' -File)) { throw 'No se reconoce la carpeta de datos o respaldo' }
if (Get-ChildItem -LiteralPath $dir.FullName -Recurse -Force -Attributes ReparsePoint) { throw 'Hay enlaces en la carpeta' }
if ($PSCmdlet.ShouldProcess($dir.FullName,'Cifrar con EFS todo el contenido y los nuevos archivos')) {
  Push-Location -LiteralPath $dir.FullName
  try {
    & "$env:SystemRoot\System32\cipher.exe" /E /A /H /B /S:. .
    if ($LASTEXITCODE -ne 0) { throw 'EFS incompleto. Comprueba los archivos.' }
    $items = @($dir) + @(Get-ChildItem -Recurse -Force)
    foreach ($item in $items) {
      $item.Refresh()
      if (!($item.Attributes -band [IO.FileAttributes]::Encrypted)) { throw "Sin cifrar $($item.FullName)" }
    }
  } finally { Pop-Location }
}
