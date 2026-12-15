$ErrorActionPreference = "Stop"
$modulePath = Join-Path (Split-Path -Parent $PSScriptRoot) "Firewall-Rule-Assessment.psm1"
Import-Module -Name $modulePath -Force

function New-TestEntry(
  [string]$Action,
  [string]$Protocol,
  [string]$LocalPort,
  [string]$RemoteAddress,
  [string]$Profile,
  [bool]$Enabled = $true
) {
  [pscustomobject]@{
    Rule = [pscustomobject]@{ Action = $Action; Direction = "Inbound"; Enabled = $Enabled; Profile = $Profile }
    PortFilter = [pscustomobject]@{ Protocol = $Protocol; LocalPort = $LocalPort }
    AddressFilter = [pscustomobject]@{ RemoteAddress = $RemoteAddress }
  }
}

function Assert-Equal([object]$Actual, [object]$Expected, [string]$Name) {
  if ($Actual -ne $Expected) {
    throw "$Name expected '$Expected' but received '$Actual'."
  }
}

$entries = @(
  (New-TestEntry "Allow" "TCP" "Any" "Any" "Private, Public"),
  (New-TestEntry "Allow" "6" "58018" "LocalSubnet" "Private"),
  (New-TestEntry "Block" "TCP" "58018" "Any" "Private"),
  (New-TestEntry "Block" "256" "Any" "LocalSubnet" "Private, Public"),
  (New-TestEntry "Block" "UDP" "58018" "Any" "Any"),
  (New-TestEntry "Block" "TCP" "443" "Any" "Any"),
  (New-TestEntry "Block" "TCP" "Any" "Any" "Any" $false)
)

$assessment = Get-NodriaFirewallRuleAssessment -Entries $entries -TargetPort 58018
Assert-Equal $assessment.RelevantTcpRuleCount 4 "Relevant enabled TCP rules"
Assert-Equal $assessment.AllowCount 2 "Relevant allow rules"
Assert-Equal $assessment.BlockRules.Count 2 "Relevant block rules"
Assert-Equal $assessment.BroadAllowCount 1 "Broad TCP allow rules"
Assert-Equal $assessment.ScopedAllowCount 1 "Scoped TCP allow rules"
Assert-Equal $assessment.BlockRules[0].Protocol "TCP" "First reported block protocol"
Assert-Equal $assessment.BlockRules[0].ProfileMatchesTarget $null "Unknown target profile"

$privateAssessment = Get-NodriaFirewallRuleAssessment -Entries $entries -TargetPort 58018 -TargetProfile Private
Assert-Equal $privateAssessment.BlockRules[0].ProfileMatchesTarget $true "Matching target profile"
$privateConflicts = @(Get-NodriaFirewallBlockConflicts -Entries $entries -TargetPort 58018 -TargetProfile Private)
Assert-Equal $privateConflicts.Count 2 "Private profile Block-rule conflicts"
$publicAssessment = Get-NodriaFirewallRuleAssessment -Entries $entries -TargetPort 58018 -TargetProfile Public
Assert-Equal $publicAssessment.BlockRules[0].ProfileMatchesTarget $false "Non-matching target profile"
Assert-Equal $publicAssessment.BlockRules[1].ProfileMatchesTarget $true "Any rule profile matches target"
$publicOnly = @(Get-NodriaFirewallBlockConflicts -Entries @((New-TestEntry "Block" "TCP" "58018" "Any" "Public")) -TargetPort 58018 -TargetProfile Private)
Assert-Equal $publicOnly.Count 0 "Block rule on another profile"
$udpOnly = @(Get-NodriaFirewallBlockConflicts -Entries @((New-TestEntry "Block" "UDP" "58018" "Any" "Private")) -TargetPort 58018 -TargetProfile Private)
Assert-Equal $udpOnly.Count 0 "UDP-only Block rule does not conflict with HTTPS TCP"

$empty = Get-NodriaFirewallRuleAssessment -Entries @() -TargetPort 58018
Assert-Equal $empty.RelevantTcpRuleCount 0 "Empty rule set"

Write-Output "PASS firewall rule assessment fixtures: TCP/UDP, port, action, state, and scope"
