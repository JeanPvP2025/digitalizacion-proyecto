Set-StrictMode -Version Latest

function Get-NodriaFirewallRuleAssessment {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)]
    [AllowEmptyCollection()]
    [object[]]$Entries,

    [Parameter(Mandatory = $true)]
    [ValidateRange(1, 65535)]
    [int]$TargetPort,

    [ValidateSet("Domain", "Private", "Public")]
    [string]$TargetProfile
  )

  $relevantTcpCount = 0
  $allowCount = 0
  $blockRules = [System.Collections.Generic.List[object]]::new()
  $broadAllowCount = 0
  $scopedAllowCount = 0

  foreach ($entry in $Entries) {
    if (-not $entry.Rule -or -not $entry.PortFilter -or -not $entry.AddressFilter) { continue }
    $rule = $entry.Rule

    $enabled = $false
    if (-not [bool]::TryParse([string]$rule.Enabled, [ref]$enabled) -or -not $enabled) { continue }
    if ([string]$rule.Direction -ine "Inbound") { continue }

    $action = ([string]$rule.Action).Trim()
    if ($action -ine "Allow" -and $action -ine "Block") { continue }

    $portFilter = $entry.PortFilter
    $addressFilter = $entry.AddressFilter
    $protocol = ([string]$portFilter.Protocol).Trim()
    if ($protocol -notin @("TCP", "6", "Any", "256")) { continue }

    $localPorts = @($portFilter.LocalPort | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ })
    if ($localPorts.Count -eq 0) { $localPorts = @("Any") }
    $includesTargetPort = $localPorts -contains "Any" -or $localPorts -contains [string]$TargetPort
    if (-not $includesTargetPort) { continue }

    $relevantTcpCount++
    $remoteAddresses = @($addressFilter.RemoteAddress | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ })
    if ($remoteAddresses.Count -eq 0) { $remoteAddresses = @("Any") }
    $profiles = @(([string]$rule.Profile -split ",") | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    $allowsAnyRemote = $remoteAddresses -contains "Any" -or
      $remoteAddresses -contains "0.0.0.0/0" -or $remoteAddresses -contains "::/0"

    if ($action -ieq "Block") {
      $profileMatchesTarget = $null
      if ($TargetProfile) {
        $profileMatchesTarget = $profiles -contains "Any" -or $profiles -contains $TargetProfile
      }
      $policyStoreSource = if ($rule.PSObject.Properties["PolicyStoreSource"]) { [string]$rule.PolicyStoreSource } else { "" }
      $policyStoreSourceType = if ($rule.PSObject.Properties["PolicyStoreSourceType"]) { [string]$rule.PolicyStoreSourceType } else { "" }
      $blockRules.Add([pscustomobject]@{
        Protocol = $protocol
        LocalPorts = ($localPorts -join ",")
        RemoteAddresses = ($remoteAddresses -join ",")
        Profiles = ($profiles -join ",")
        ProfileMatchesTarget = $profileMatchesTarget
        PolicyStoreSource = $policyStoreSource
        PolicyStoreSourceType = $policyStoreSourceType
      })
      continue
    }

    $allowCount++
    $isNarrowAllow = $protocol -in @("TCP", "6") -and
      $localPorts.Count -eq 1 -and $localPorts -contains [string]$TargetPort -and
      $remoteAddresses.Count -eq 1 -and $remoteAddresses -contains "LocalSubnet" -and
      $profiles.Count -eq 1 -and $profiles -contains "Private"
    if ($isNarrowAllow) { $scopedAllowCount++ }

    if ($localPorts -contains "Any" -or $allowsAnyRemote -or
        $profiles -contains "Public" -or $profiles -contains "Any") {
      $broadAllowCount++
    }
  }

  [pscustomobject]@{
    RelevantTcpRuleCount = $relevantTcpCount
    AllowCount = $allowCount
    BlockRules = @($blockRules.ToArray())
    BroadAllowCount = $broadAllowCount
    ScopedAllowCount = $scopedAllowCount
  }
}

function Get-NodriaFirewallBlockConflicts {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)]
    [AllowEmptyCollection()]
    [object[]]$Entries,

    [Parameter(Mandatory = $true)]
    [ValidateRange(1, 65535)]
    [int]$TargetPort,

    [Parameter(Mandatory = $true)]
    [ValidateSet("Domain", "Private", "Public")]
    [string]$TargetProfile
  )

  $assessment = Get-NodriaFirewallRuleAssessment -Entries $Entries -TargetPort $TargetPort -TargetProfile $TargetProfile
  @($assessment.BlockRules | Where-Object { $_.ProfileMatchesTarget -ne $false })
}

Export-ModuleMember -Function Get-NodriaFirewallRuleAssessment, Get-NodriaFirewallBlockConflicts
