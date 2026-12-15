param(
  [string]$Address = "127.0.0.1",
  [ValidateRange(1, 65535)]
  [int]$Port = 3000,
  [string]$CaCertificatePath
)

$ErrorActionPreference = "Stop"
$failures = [System.Collections.Generic.List[string]]::new()

function Write-Check([string]$Name, [bool]$Passed, [string]$Details) {
  $status = if ($Passed) { "PASS" } else { "FAIL" }
  Write-Host ("[{0}] {1}: {2}" -f $status, $Name, $Details)
  if (-not $Passed) { $failures.Add($Name) }
}

function Test-TcpConnection([string]$HostName, [int]$TargetPort, [int]$TimeoutMilliseconds = 2000) {
  $client = [System.Net.Sockets.TcpClient]::new()
  try {
    $connection = $client.ConnectAsync($HostName, $TargetPort)
    if (-not $connection.Wait($TimeoutMilliseconds)) { return $false }
    return $client.Connected
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

function Read-PrivatePort([object]$Instance, [string]$PropertyName) {
  $value = 0
  if (-not [int]::TryParse([string]$Instance.$PropertyName, [ref]$value) -or $value -lt 1024 -or $value -gt 65535) {
    throw "The private NODRIA port '$PropertyName' is invalid. No services were changed."
  }
  return $value
}

function Write-FirewallRuleDiagnostics([int]$TargetPort, [System.Net.IPAddress]$TargetAddress) {
  $caddyExe = Join-Path $PSScriptRoot "bin\caddy.exe"
  if (-not (Test-Path -LiteralPath $caddyExe -PathType Leaf)) {
    Write-Host "[INFO] No se encontró el runtime portable de Caddy; no se inspeccionaron reglas del proxy."
    return
  }
  if (-not (Get-Command Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue)) {
    Write-Host "[INFO] NetSecurity no está disponible; no se inspeccionaron las reglas del firewall."
    return
  }

  try {
    Import-Module -Name (Join-Path $PSScriptRoot "Firewall-Rule-Assessment.psm1") -Force -ErrorAction Stop
    try {
      $applicationFilters = @(Get-NetFirewallApplicationFilter -PolicyStore ActiveStore -Program $caddyExe -ErrorAction Stop |
        Where-Object { $_.Program -and ([string]$_.Program).Equals($caddyExe, [System.StringComparison]::OrdinalIgnoreCase) })
    } catch {
      if ($_.FullyQualifiedErrorId -like "CmdletizationQuery_NotFound_AppPath,*") { $applicationFilters = @() }
      else { throw }
    }
    $rules = [System.Collections.Generic.List[object]]::new()
    foreach ($applicationFilter in $applicationFilters) {
      foreach ($rule in @(Get-NetFirewallRule -PolicyStore ActiveStore -AssociatedNetFirewallApplicationFilter $applicationFilter -ErrorAction Stop)) {
        $rules.Add($rule)
      }
    }

    $targetProfile = $null
    if (Get-Command Get-NetConnectionProfile -ErrorAction SilentlyContinue) {
      $targetInterface = Get-NetIPAddress -IPAddress $TargetAddress.ToString() -ErrorAction SilentlyContinue |
        Select-Object -First 1
      if ($targetInterface) {
        $networkProfile = Get-NetConnectionProfile -InterfaceIndex $targetInterface.InterfaceIndex -ErrorAction SilentlyContinue |
          Select-Object -First 1
        if ($networkProfile -and [string]$networkProfile.NetworkCategory -in @("Domain", "Private", "Public")) {
          $targetProfile = [string]$networkProfile.NetworkCategory
        }
      }
    }
    if ($targetProfile) {
      Write-Host ("[INFO] Perfil de red de la interfaz consultada: {0}." -f $targetProfile)
    } else {
      Write-Host "[INFO] Windows no devolvió un perfil para la interfaz consultada; no se puede confirmar si una regla coincide con su perfil."
    }

    $entries = foreach ($rule in $rules) {
      [pscustomobject]@{
        Rule = $rule
        PortFilter = Get-NetFirewallPortFilter -PolicyStore ActiveStore -AssociatedNetFirewallRule $rule -ErrorAction Stop
        AddressFilter = Get-NetFirewallAddressFilter -PolicyStore ActiveStore -AssociatedNetFirewallRule $rule -ErrorAction Stop
      }
    }
    if ($targetProfile) {
      $assessment = Get-NodriaFirewallRuleAssessment -Entries @($entries) -TargetPort $TargetPort -TargetProfile $targetProfile
    } else {
      # ValidateSet rejects an explicitly bound empty string; omit the optional
      # profile so the assessment records an unknown profile without failing.
      $assessment = Get-NodriaFirewallRuleAssessment -Entries @($entries) -TargetPort $TargetPort
    }

    Write-Host ("[INFO] Reglas TCP entrantes activas de Caddy que incluyen el puerto {0}: Allow={1}, Block={2}." -f $TargetPort, $assessment.AllowCount, $assessment.BlockRules.Count)
    if ($assessment.ScopedAllowCount -gt 0) {
      Write-Host ("[INFO] Hay {0} regla(s) Allow TCP del puerto {1}, perfil Private y origen LocalSubnet." -f $assessment.ScopedAllowCount, $TargetPort)
    } else {
      Write-Host ("[INFO] No se encontró una regla TCP limitada al puerto {0}, perfil Private y origen LocalSubnet." -f $TargetPort)
    }
    if ($assessment.BroadAllowCount -gt 0) {
      Write-Host ("[WARN] Hay {0} regla(s) Allow TCP de Caddy más amplias que el acceso LAN necesario (puertos, perfiles o direcciones). Revísalas manualmente; este diagnóstico no las modifica." -f $assessment.BroadAllowCount)
    }
    foreach ($blockRule in $assessment.BlockRules) {
      $source = if ($blockRule.PolicyStoreSource) { $blockRule.PolicyStoreSource } else { "desconocido" }
      if ($blockRule.ProfileMatchesTarget -eq $true) {
        Write-Host ("[WARN] Regla Block TCP con perfil coincidente: puertos={0}; origen={1}; perfil={2}; origen de regla={3}." -f $blockRule.LocalPorts, $blockRule.RemoteAddresses, $blockRule.Profiles, $source)
      } elseif ($blockRule.ProfileMatchesTarget -eq $false) {
        Write-Host ("[INFO] Regla Block TCP de otro perfil: puertos={0}; origen={1}; perfil={2}; perfil consultado={3}." -f $blockRule.LocalPorts, $blockRule.RemoteAddresses, $blockRule.Profiles, $targetProfile)
      } else {
        Write-Host ("[WARN] Regla Block TCP coincidente por programa/puerto; el perfil de interfaz no pudo verificarse: puertos={0}; origen={1}; perfil={2}; origen de regla={3}." -f $blockRule.LocalPorts, $blockRule.RemoteAddresses, $blockRule.Profiles, $source)
      }
    }
  } catch {
    Write-Host ("[INFO] No se pudieron enumerar las reglas activas del firewall: {0}" -f $_.Exception.Message)
  }
  Write-Host "[INFO] La enumeración se limita a reglas vinculadas al ejecutable y no representa toda la política efectiva de Windows; tampoco prueba conectividad. Hace falta una petición desde otro dispositivo."
}

try {
  $targetIp = [System.Net.IPAddress]::Parse($Address)
} catch {
  throw "Address must be an IPv4 or IPv6 literal, for example 192.168.1.100."
}

$instancePath = Join-Path $PSScriptRoot "config\instance.json"
$instance = $null
if (Test-Path -LiteralPath $instancePath -PathType Leaf) {
  if ((Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "The NODRIA instance configuration is a reparse point; diagnostics stopped without following it."
  }
  $instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
  if ($instance.PSObject.Properties["webPort"]) {
    $configuredWebPort = 0
    if (-not [int]::TryParse([string]$instance.webPort, [ref]$configuredWebPort) -or $configuredWebPort -lt 1 -or $configuredWebPort -gt 65535) {
      throw "The configured NODRIA web port is invalid."
    }
    if ($Port -eq 3000) { $Port = $configuredWebPort }
    elseif ($Port -ne $configuredWebPort) { throw "The requested port does not match the NODRIA instance configuration." }
  }
}

$networkMode = if ($instance -and $instance.PSObject.Properties["networkMode"]) { [string]$instance.networkMode } else { "unknown" }
$healthProtocol = if ($networkMode -eq "lan") { "https" } else { "http" }
$healthUri = [System.UriBuilder]::new($healthProtocol, $targetIp.ToString(), $Port, "/api/supabase-local/auth/v1/health").Uri
if ($healthProtocol -eq "https") {
  $nodeExe = Join-Path $PSScriptRoot "bin\node\node.exe"
  $probeScript = Join-Path $PSScriptRoot "https-probe.mjs"
  if (-not $CaCertificatePath) { $CaCertificatePath = Join-Path $PSScriptRoot "data\Caddy\pki\authorities\local\root.crt" }
  if (-not (Test-Path -LiteralPath $CaCertificatePath -PathType Leaf)) {
    Write-Check "Aplicación NODRIA HTTPS" $false "Falta el certificado raíz local. Para una prueba desde cliente, indica -CaCertificatePath con el root.crt exportado por el servidor."
  } elseif (-not (Test-Path -LiteralPath $nodeExe -PathType Leaf) -or -not (Test-Path -LiteralPath $probeScript -PathType Leaf)) {
    Write-Check "Aplicación NODRIA HTTPS" $false "Falta el runtime o el comprobador TLS incluido en NODRIA."
  } else {
    & $nodeExe $probeScript $healthUri.AbsoluteUri $CaCertificatePath "portable-anon-key"
    $healthPassed = $LASTEXITCODE -eq 0
    $healthDetails = "HTTPS con validación de CA y nombre de host en {0}:{1}" -f $targetIp, $Port
    Write-Check "Aplicación NODRIA HTTPS" $healthPassed $healthDetails
  }
} else {
  try {
    $health = Invoke-WebRequest -Uri $healthUri -Headers @{ apikey = "portable-anon-key" } -TimeoutSec 5 -UseBasicParsing
    $healthPassed = $health.StatusCode -eq 200
    $healthDetails = "HTTP {0} en {1}:{2}" -f $health.StatusCode, $targetIp, $Port
    Write-Check "Aplicación NODRIA" $healthPassed $healthDetails
  } catch {
    Write-Check "Aplicación NODRIA" $false ("No responde en {0}:{1} ({2})" -f $targetIp, $Port, $_.Exception.Message)
  }
}

if ($instance) {
  $dbPort = Read-PrivatePort $instance "dbPort"
  $postgrestPort = Read-PrivatePort $instance "postgrestPort"
  if ($dbPort -eq $Port -or $postgrestPort -eq $Port -or $dbPort -eq $postgrestPort) {
    throw "The configured NODRIA service ports conflict."
  }

  $dbLoopback = Test-TcpConnection "127.0.0.1" $dbPort
  $postgrestLoopback = Test-TcpConnection "127.0.0.1" $postgrestPort
  $dbDetails = if ($dbLoopback) { "disponible en loopback:$dbPort" } else { "no responde en loopback:$dbPort" }
  $postgrestDetails = if ($postgrestLoopback) { "disponible en loopback:$postgrestPort" } else { "no responde en loopback:$postgrestPort" }
  Write-Check "PostgreSQL interno" $dbLoopback $dbDetails
  Write-Check "PostgREST interno" $postgrestLoopback $postgrestDetails

  $localAddresses = @()
  try {
    $localAddresses = @(Get-NetIPAddress -AddressState Preferred -ErrorAction Stop | Select-Object -ExpandProperty IPAddress)
  } catch {
    Write-Host "[INFO] No se pudo enumerar las interfaces locales; se comprobará únicamente conectividad TCP."
  }
  $isLocalAddress = $localAddresses -contains $targetIp.ToString()
  if ($targetIp.IsLoopback -or $isLocalAddress) {
    if ($networkMode -eq "lan") {
      $proxyListeners = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
      $caddyExe = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "bin\caddy.exe"))
      $proxyValid = $proxyListeners.Count -gt 0 -and @($proxyListeners | Where-Object { $_.LocalAddress -eq $targetIp.ToString() }).Count -eq $proxyListeners.Count
      if ($proxyValid) {
        foreach ($listener in $proxyListeners) {
          $owner = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)" -ErrorAction SilentlyContinue
          if (-not $owner -or -not ([System.IO.Path]::GetFullPath([string]$owner.ExecutablePath)).Equals($caddyExe, [System.StringComparison]::OrdinalIgnoreCase)) {
            $proxyValid = $false
            break
          }
        }
      }
      $proxyDetails = if ($proxyValid) { "listener Caddy limitado a la IP LAN seleccionada" } else { "listener ausente o ligado a otra interfaz" }
      Write-Check "Bind HTTPS Caddy" $proxyValid $proxyDetails
      $appPort = 0
      if (-not [int]::TryParse([string]$instance.appPort, [ref]$appPort) -or $appPort -lt 1024 -or $appPort -gt 65535) {
        Write-Check "Bind loopback aplicación" $false "El puerto interno de Next.js no está registrado en config/instance.json."
      } else {
        $appListeners = @(Get-NetTCPConnection -State Listen -LocalPort $appPort -ErrorAction SilentlyContinue)
        $appLoopback = $appListeners.Count -gt 0 -and @($appListeners | Where-Object { $_.LocalAddress -notin @("127.0.0.1", "::1") }).Count -eq 0
        $appDetails = if ($appLoopback) { "Next.js solo escucha en loopback:$appPort" } else { "listener ausente o expuesto en otra interfaz" }
        Write-Check "Bind loopback aplicación" $appLoopback $appDetails
      }
    }
    foreach ($entry in @(@{ Name = "PostgreSQL"; Port = $dbPort }, @{ Name = "PostgREST"; Port = $postgrestPort })) {
      $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $entry.Port -ErrorAction SilentlyContinue)
      $nonLoopbackListeners = @($listeners | Where-Object { $_.LocalAddress -notin @("127.0.0.1", "::1") })
      $onlyLoopback = $listeners.Count -gt 0 -and $nonLoopbackListeners.Count -eq 0
      $bindDetails = if ($onlyLoopback) { "listener limitado a loopback" } else { "listener ausente o ligado a una interfaz no local" }
      Write-Check ("Bind privado " + $entry.Name) $onlyLoopback $bindDetails
    }
    if ($targetIp.IsLoopback) { Write-Host "[INFO] Se seleccionó loopback; la accesibilidad LAN desde otro dispositivo no se ha comprobado." }
    else { Write-Host "[INFO] La IP consultada pertenece a este equipo; la accesibilidad desde un cliente físico no se ha comprobado." }
  } else {
    foreach ($entry in @(@{ Name = "PostgreSQL"; Port = $dbPort }, @{ Name = "PostgREST"; Port = $postgrestPort })) {
      $reachable = Test-TcpConnection $targetIp.ToString() $entry.Port
      $privateDetails = if ($reachable) { "accesible desde $($targetIp):$($entry.Port)" } else { "no accesible desde $($targetIp):$($entry.Port)" }
      Write-Check ("Servicio interno no expuesto " + $entry.Name) (-not $reachable) $privateDetails
    }
    Write-Host "[INFO] La comprobación remota no puede distinguir un bind loopback de un bloqueo del firewall."
  }
} else {
  Write-Host "[INFO] No hay config/instance.json: solo se comprobó la aplicación desde este equipo cliente."
}

Write-FirewallRuleDiagnostics $Port $targetIp

if ($failures.Count -gt 0) {
  Write-Host ("Diagnóstico fallido: {0}" -f ($failures -join ", "))
  exit 1
}

Write-Host "Diagnóstico completado. Una prueba desde loopback no acredita acceso desde otro dispositivo ni el estado del firewall."
exit 0
