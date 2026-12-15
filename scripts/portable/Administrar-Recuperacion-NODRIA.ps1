param(
  [ValidateSet("Reset", "Audit")]
  [string]$Action
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$instancePath = Join-Path $root "config\instance.json"
$psql = Join-Path $root "bin\pgsql\bin\psql.exe"

function ConvertTo-Hex([byte[]]$Bytes) {
  return [System.BitConverter]::ToString($Bytes).Replace("-", "").ToLowerInvariant()
}

function Test-FixedTimeBytesEqual([byte[]]$Left, [byte[]]$Right) {
  if ($Left.Length -ne $Right.Length) { return $false }
  $difference = 0
  for ($index = 0; $index -lt $Left.Length; $index++) {
    $difference = $difference -bor ($Left[$index] -bxor $Right[$index])
  }
  return $difference -eq 0
}

function ConvertTo-SqlUtf8Expression([string]$Value) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($Value)
  try {
    $hex = ConvertTo-Hex $bytes
    return "pg_catalog.convert_from(pg_catalog.decode('$hex', 'hex'), 'UTF8')"
  } finally {
    [Array]::Clear($bytes, 0, $bytes.Length)
  }
}

function Get-ValidatedInstance {
  if (-not (Test-Path -LiteralPath $instancePath -PathType Leaf)) {
    throw "No se encontró la configuración de esta instalación NODRIA."
  }
  $file = Get-Item -LiteralPath $instancePath
  if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "La configuración es un enlace; no se siguió."
  }
  if (-not (Test-Path -LiteralPath $psql -PathType Leaf)) {
    throw "Falta el cliente PostgreSQL incluido en esta instalación."
  }

  $instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
  $dbPort = 0
  if (-not [int]::TryParse([string]$instance.dbPort, [ref]$dbPort) -or $dbPort -lt 1024 -or $dbPort -gt 65535) {
    throw "El puerto de la base de datos configurado no es válido."
  }
  if ([string]$instance.dbPassword -notmatch '^[a-f0-9]{64}$') {
    throw "La credencial local de la base de datos no es válida."
  }
  return [pscustomobject]@{ Port = $dbPort; Password = [string]$instance.dbPassword }
}

function Invoke-LocalSql([string]$Query, [string]$DatabasePassword, [int]$Port) {
  $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
  $startInfo.FileName = $psql
  $startInfo.Arguments = "-X -v ON_ERROR_STOP=1 -qAt -h 127.0.0.1 -p $Port -U nodria_admin -d nodria"
  $startInfo.WorkingDirectory = $root
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.RedirectStandardInput = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  $startInfo.EnvironmentVariables["PGPASSWORD"] = $DatabasePassword
  $startInfo.EnvironmentVariables["PGCLIENTENCODING"] = "UTF8"
  $startInfo.EnvironmentVariables["PGOPTIONS"] = "-c log_statement=none -c log_min_error_statement=panic -c log_parameter_max_length_on_error=0"
  $process = [System.Diagnostics.Process]::new()
  $process.StartInfo = $startInfo
  try {
    if (-not $process.Start()) { throw "database_start_failed" }
    $stdoutTask = $process.StandardOutput.ReadToEndAsync()
    $stderrTask = $process.StandardError.ReadToEndAsync()
    $process.StandardInput.WriteLine($Query)
    $process.StandardInput.Close()
    if (-not $process.WaitForExit(20000)) {
      try { $process.Kill(); $null = $process.WaitForExit(5000) } catch {}
      throw "database_timeout"
    }
    $output = $stdoutTask.GetAwaiter().GetResult().Trim()
    $null = $stderrTask.GetAwaiter().GetResult()
    if ($process.ExitCode -ne 0) { throw "database_command_failed" }
    return $output
  } catch {
    throw "No se pudo completar la operación local. Comprueba que NODRIA está ejecutándose y revisa sus diagnósticos."
  } finally {
    $startInfo.EnvironmentVariables.Remove("PGPASSWORD")
    $process.Dispose()
  }
}

function Read-NewPasswordBytes {
  Write-Host "La contraseña se introduce sin mostrarla y no se escribe en argumentos ni archivos."
  $first = Read-Host "Escribe la nueva contraseña (8–72 bytes UTF-8)" -AsSecureString
  $second = Read-Host "Confirma la nueva contraseña" -AsSecureString
  $firstPointer = [IntPtr]::Zero
  $secondPointer = [IntPtr]::Zero
  $firstBytes = $null
  $secondBytes = $null
  try {
    $firstPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($first)
    $secondPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($second)
    $firstPlain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($firstPointer)
    $secondPlain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secondPointer)
    $firstBytes = [System.Text.Encoding]::UTF8.GetBytes($firstPlain)
    $secondBytes = [System.Text.Encoding]::UTF8.GetBytes($secondPlain)
    if ($firstPlain.IndexOf([char]0) -ge 0 -or $firstBytes.Length -lt 8 -or $firstBytes.Length -gt 72 -or -not (Test-FixedTimeBytesEqual $firstBytes $secondBytes)) {
      throw "La contraseña no cumple los límites o las confirmaciones no coinciden."
    }
    return ,$firstBytes.Clone()
  } finally {
    if ($firstPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($firstPointer) }
    if ($secondPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secondPointer) }
    if ($firstBytes) { [Array]::Clear($firstBytes, 0, $firstBytes.Length) }
    if ($secondBytes) { [Array]::Clear($secondBytes, 0, $secondBytes.Length) }
    if ($first) { $first.Dispose() }
    if ($second) { $second.Dispose() }
    Remove-Variable firstPlain, secondPlain -ErrorAction SilentlyContinue
  }
}

function Get-OperatorName {
  $name = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  $name = [regex]::Replace($name, '[^\p{L}\p{N}._@\\ -]', '?').Trim()
  if (-not $name) { return "Windows local operator" }
  return $name.Substring(0, [Math]::Min(128, $name.Length))
}

function Invoke-PasswordReset($Instance) {
  $email = (Read-Host "Correo de la cuenta que se va a recuperar").Trim().ToLowerInvariant()
  if ($email.Length -gt 254 -or $email -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') {
    throw "El correo indicado no tiene un formato válido."
  }
  $passwordBytes = Read-NewPasswordBytes
  try {
    $emailExpression = ConvertTo-SqlUtf8Expression $email
    $passwordHex = ConvertTo-Hex $passwordBytes
    $passwordExpression = "pg_catalog.convert_from(pg_catalog.decode('$passwordHex', 'hex'), 'UTF8')"
    $operatorExpression = ConvertTo-SqlUtf8Expression (Get-OperatorName)
    $query = "select private.local_auth_admin_recover_password($emailExpression, $passwordExpression, $operatorExpression);"
    $eventId = Invoke-LocalSql $query $Instance.Password $Instance.Port
    if ($eventId -notmatch '^[0-9a-fA-F-]{36}$') {
      throw "La cuenta no existe o no se pudo completar el restablecimiento. No se modificaron sus permisos."
    }
    Write-Host "Contraseña actualizada. Las sesiones anteriores han sido revocadas. No se modificaron roles ni datos de la cuenta." -ForegroundColor Green
    Write-Host ("Evento de auditoría: " + $eventId)
    Write-Host "Entrega la nueva contraseña en persona; no la envíes por correo o mensajería sin un canal seguro."
  } finally {
    if ($passwordBytes) { [Array]::Clear($passwordBytes, 0, $passwordBytes.Length) }
    Remove-Variable passwordHex, passwordExpression, query -ErrorAction SilentlyContinue
  }
}

function Show-RecoveryAudit($Instance) {
  $query = "select pg_catalog.to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS') || ' UTC', operator_name, coalesce(target_user_id::text, 'deleted-account'), event_id::text from private.local_auth_admin_recovery_events order by occurred_at desc limit 50;"
  $output = Invoke-LocalSql $query $Instance.Password $Instance.Port
  if (-not $output) {
    Write-Host "No hay restablecimientos administrativos registrados."
    return
  }
  Write-Host "Fecha UTC | Operador Windows | ID de cuenta | Evento"
  Write-Host $output
}

try {
  if (-not $Action) {
    Write-Host "Administración de recuperación offline de NODRIA"
    Write-Host "1. Restablecer contraseña de una cuenta"
    Write-Host "2. Consultar los últimos eventos de auditoría"
    $selection = Read-Host "Selecciona 1, 2 o Enter para salir"
    if ($selection -eq "1") { $Action = "Reset" }
    elseif ($selection -eq "2") { $Action = "Audit" }
    else { exit 0 }
  }
  $instance = Get-ValidatedInstance
  if ($Action -eq "Reset") { Invoke-PasswordReset $instance }
  else { Show-RecoveryAudit $instance }
  exit 0
} catch {
  Write-Error $_.Exception.Message
  exit 1
}
