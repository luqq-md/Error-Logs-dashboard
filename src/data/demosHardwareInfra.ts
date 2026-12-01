import type { ForensicCase } from '../types/forensics';

export interface DemoPreset {
  id: string;
  shortLabel: string;
  tagLine: string;
  domainLabel: string;
  rawInputPreview: string;
  dossier: ForensicCase;
}

export const HARDWARE_INFRA_DEMOS: DemoPreset[] = [
  {
    id: 'win11-bsod',
    shortLabel: 'Windows 11 BSOD',
    tagLine: 'VIDEO_TDR_FAILURE · nvlddmkm.sys + GPU power transient',
    domainLabel: 'OS / Kernel',
    rawInputPreview:
      'Bugcheck 0x00000116 VIDEO_TDR_FAILURE in nvlddmkm.sys (WDDM 3.2). Screen freezes under 3D load, fans spike 100%, Event ID 153 followed by BSOD on RTX 4090 / 850W ATX 2.52 PSU using daisy-chained PCIe 8-pin cable.',
    dossier: {
      caseId: 'CASE-A9-116E',
      title: 'Windows 11 VIDEO_TDR_FAILURE (0x116) — GPU Transient Rail Droop & Driver Timeout',
      createdAt: '2026-11-29T04:12:00Z',
      status: 'Open',
      isDemo: true,
      demoId: 'win11-bsod',
      domain: 'OS / Kernel',
      stackBadge: 'Windows 11 24H2 · WDDM 3.2 · nvlddmkm.sys',
      severity: 'P0 CRITICAL',
      confidence: 96,
      estimatedFixTime: '14 min',
      errorDna: {
        dataLossRisk: 38,
        hardwareRisk: 64,
        blastRadius: 72,
        fixComplexity: 42,
      },
      verdict: {
        panic:
          'Your graphics card briefly lost steady power during a heavy spike, causing Windows to reset the display driver and crash to protect your system.',
        engineer:
          'Stop code 0x116 (VIDEO_TDR_FAILURE) in nvlddmkm.sys triggered after a 2.0s WDDM GPU preempt timeout caused by a >600W 100us transient load droop across a single daisy-chained 12V PCIe rail.',
        exec:
          'Workstation crash traced to GPU power delivery droop triggering Windows display timeout recovery; immediate mitigation via clean driver + power rail split restores stability within 15 minutes.',
      },
      telemetryRibbon: {
        origin: 'PSU 12V PCIe Daisy-Chain Rail (11.18V Droop)',
        propagation: 'PCIe Gen4 x16 -> nvlddmkm.sys WDDM Scheduler',
        failure: 'dxgkrnl.sys BugCheck 0x00000116 (VIDEO_TDR_FAILURE)',
      },
      safetyInterlock: {
        triggered: true,
        hazardCategory: 'Live Power & Windows Registry',
        warningMessage:
          'Reseating GPU power cables requires shutting down, switching off the PSU rocker, and unplugging AC mains. Modifying TdrDelay edits HKLM Windows Registry.',
        requiredBackupFirst:
          'Create a System Restore Point and export HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers before editing Registry keys.',
      },
      visualEvidence: {
        imageUrl: '/src/assets/images/demo_bsod_screen_1795957743638.jpg',
        caption: 'Forensic Display Capture — Windows 11 Kernel Bugcheck 0x116',
        boundingBoxes: [
          {
            id: 'ar-bsod-stopcode',
            label: 'STOP CODE: VIDEO_TDR_FAILURE / nvlddmkm.sys',
            severity: 'critical',
            box2d: [630, 350, 710, 480],
            linkedNodeId: 'node-dxgkrnl',
            detail: 'Kernel display watchdog fired after nvlddmkm.sys failed to reset the hung GPU command ring within 2000ms.',
          },
          {
            id: 'ar-bsod-dump',
            label: 'MINIDUMP STALL (0% COMPLETE)',
            severity: 'origin',
            box2d: [570, 295, 675, 355],
            linkedNodeId: 'node-nvlddmkm',
            detail: 'Crash dump hang at 0% confirms PCIe bus/GPU controller entered unrecoverable bus-reset state during transient voltage droop.',
          },
          {
            id: 'ar-bsod-header',
            label: 'UNHANDLED KERNEL EXCEPTION',
            severity: 'info',
            box2d: [380, 290, 500, 625],
            linkedNodeId: 'node-vrm',
            detail: 'NTOSKRNL halted execution after GPU VRM brownout to prevent VRAM corruption across system memory.',
          },
        ],
      },
      expectedReality: {
        title: 'Expected System State',
        summary: 'Stable 12.0V ±3% GPU rail across dedicated PCIe cables and <16ms WDDM frame submission.',
        technicalProof: '12VHPWR Rail: 11.94V–12.08V | Event ID 153: 0 | TDR Preempt: <8ms',
        metrics: [
          { label: '12V PCIe Rail', value: '12.02 V' },
          { label: 'WDDM Preempt', value: '4.2 ms' },
          { label: 'PCIe Link Width', value: 'Gen4 x16' },
        ],
      },
      actualReality: {
        title: 'Actual Failing State',
        summary: '12V rail sags to 11.18V during 100us load spike, stalling GPU clock state and tripping 2000ms TDR.',
        technicalProof: 'BugCheck 0x116 (Arg1: ffffc90a14e2a010, Arg2: nvlddmkm+0x154b890) | Rail: 11.18V',
        metrics: [
          { label: '12V Transient Min', value: '11.18 V' },
          { label: 'TDR Watchdog', value: '2000 ms TIMEOUT' },
          { label: 'Event Log', value: 'nvlddmkm ID 153' },
        ],
      },
      blastGraph: {
        architectureStyle: 'Hardware-to-Kernel Display Pipeline',
        nodes: [
          {
            id: 'node-psu',
            label: '850W PSU 12V Rail',
            layer: 'Power Delivery',
            role: 'entry',
            summary: 'Single pigtail PCIe 8-pin cable carries dual 150W connectors during load spike.',
            telemetry: [
              { key: 'Rail Spec', value: 'ATX 2.52 (No 2x excursion buffer)', status: 'warn' },
              { key: 'Cable Topology', value: '1x Daisy-Chain Pigtail', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'PSU_12V_RAIL: 12.04V idle -> 11.18V @ 180us transient excursion',
            latencyDelta: '+0 ms',
          },
          {
            id: 'node-vrm',
            label: 'GPU VRM & PCIe Bus',
            layer: 'Physical GPU',
            role: 'origin',
            summary: 'Voltage droop triggers GPU boost-clock brownout and drops PCIe link retraining.',
            telemetry: [
              { key: 'Core Voltage', value: '0.88V brownout drop', status: 'fail' },
              { key: 'Link State', value: 'PCIe L0 -> Recovery Loop', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'PCIe AER: Uncorrectable Fatal Error — Completion Timeout on Bus 01:00.0',
            latencyDelta: '+0.4 ms',
          },
          {
            id: 'node-dwm',
            label: 'DWM Compositor Proxy',
            layer: 'User-Mode Shell',
            role: 'noise',
            summary: 'Desktop Window Manager queues frame flip packets normally until kernel stall.',
            telemetry: [
              { key: 'Present Queue', value: 'Waiting on GPU fence', status: 'warn' },
            ],
            codeOrRegisterSnippet: 'dwm.exe -> IDXGISwapChain::Present1() blocked on fence 0x9F21',
            latencyDelta: '+16.6 ms',
          },
          {
            id: 'node-nvlddmkm',
            label: 'nvlddmkm.sys Driver',
            layer: 'Kernel Driver',
            role: 'intermediate',
            summary: 'NVIDIA kernel miniport fails to reset hung graphics engine after Event ID 153.',
            telemetry: [
              { key: 'Driver Build', value: '566.14 WHQL', status: 'warn' },
              { key: 'Reset Attempt', value: 'DxgkDdiResetFromTimeout FAILED', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'Event ID 153: The description for Event ID 153 from source nvlddmkm cannot be found (\\Device\\Video3 Resetting TDR occurred)',
            latencyDelta: '+1980 ms',
          },
          {
            id: 'node-dxgkrnl',
            label: 'dxgkrnl.sys Watchdog',
            layer: 'Windows Kernel',
            role: 'crash',
            summary: 'DirectX Graphics Kernel invokes KeBugCheckEx(0x116) after 2.0s unresponsive reset.',
            telemetry: [
              { key: 'Stop Code', value: '0x00000116 VIDEO_TDR_FAILURE', status: 'fail' },
              { key: 'Timeout Limit', value: 'TdrDelay = 2s (default)', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'KeBugCheckEx(0x116, ffffc90a14e2a010, fffff80572a1b890, 0xffffffffc000009a, 4)',
            latencyDelta: '+2000 ms',
          },
        ],
        edges: [
          { id: 'e1', from: 'node-psu', to: 'node-vrm', label: '12V Droop', isCriticalPath: true },
          { id: 'e2', from: 'node-vrm', to: 'node-dwm', label: 'Frame Stall', isCriticalPath: false },
          { id: 'e3', from: 'node-dwm', to: 'node-nvlddmkm', label: 'Fence Wait', isCriticalPath: false },
          { id: 'e4', from: 'node-vrm', to: 'node-nvlddmkm', label: 'PCIe Timeout', isCriticalPath: true },
          { id: 'e5', from: 'node-nvlddmkm', to: 'node-dxgkrnl', label: 'Reset Fail -> 0x116', isCriticalPath: true },
        ],
      },
      counterfactuals: [
        {
          id: 'cf-dedicated-rails',
          label: 'Use 2 Dedicated PSU PCIe Cables',
          description: 'Eliminates single-cable impedance droop during 100us GPU power excursions.',
          affectedNodeIds: ['node-vrm', 'node-nvlddmkm', 'node-dxgkrnl'],
          outcomeStatus: 'recovered',
          simulatedOutcome: '12V rail stays above 11.88V under load spikes; GPU never drops PCIe link and 0x116 BSOD disappears completely.',
          impactDelta: '12V min: 11.18V -> 11.91V (+730mV headroom)',
        },
        {
          id: 'cf-tdr-delay',
          label: 'Set TdrDelay = 8s + Power Cap 85%',
          description: 'Gives WDDM extra recovery window and trims peak excursion wattage by ~70W.',
          affectedNodeIds: ['node-nvlddmkm', 'node-dxgkrnl'],
          outcomeStatus: 'mitigated',
          simulatedOutcome: 'Prevents sudden BugCheck 0x116 during transient spikes while keeping system bootable until PSU cable swap.',
          impactDelta: 'Crash frequency: -82% (temporary mitigation)',
        },
      ],
      timeline: [
        { id: 't1', offset: '+0.0 ms', title: '3D Shader Peak Triggered', detail: 'GPU draws 580W transient spike across single daisy-chain PCIe cable.', severity: 'info', linkedNodeId: 'node-psu' },
        { id: 't2', offset: '+0.4 ms', title: '12V Rail Droops to 11.18V', detail: 'GPU VRM trips under-voltage protection and stalls PCIe Gen4 bus.', severity: 'warn', linkedNodeId: 'node-vrm' },
        { id: 't3', offset: '+16.6 ms', title: 'Display Frame Freezes', detail: 'DWM swapchain blocks waiting for hung GPU command fence.', severity: 'warn', linkedNodeId: 'node-dwm' },
        { id: 't4', offset: '+1980 ms', title: 'nvlddmkm Reset Fails', detail: 'Windows logs Event ID 153 after driver fails GPU engine recovery.', severity: 'critical', linkedNodeId: 'node-nvlddmkm' },
        { id: 't5', offset: '+2000 ms', title: 'BugCheck 0x116 BSOD', detail: 'dxgkrnl.sys halts Windows with VIDEO_TDR_FAILURE.', severity: 'critical', linkedNodeId: 'node-dxgkrnl' },
      ],
      fixTiers: {
        emergency: {
          id: 'emergency',
          title: '60-Second Emergency Unblock',
          subtitle: 'Stabilize Windows & extend WDDM recovery window',
          estimatedTime: '2 min',
          riskLevel: 'Low',
          mode: 'cli',
          summary: {
            panic: 'Set Windows power mode to stable defaults and extend the graphics timer so your PC stops suddenly blue-screening while you save your work.',
            engineer: 'Export GraphicsDrivers hive, set TdrDelay=8 (REG_DWORD), disable PCIe Link State Power Management, and verify recent nvlddmkm Event 153 entries.',
            exec: 'Apply non-invasive Windows driver timeout buffer to eliminate immediate workstation crashes during business hours.',
          },
          commands: [
            {
              label: 'Backup Registry & Set Safe TdrDelay = 8s (Admin PowerShell)',
              shell: 'PowerShell (Admin)',
              command: `reg export "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" "$env:USERPROFILE\\Desktop\\GraphicsDrivers_backup.reg" /y\nNew-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "TdrDelay" -Value 8 -PropertyType DWord -Force\npowercfg -setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 0\npowercfg -setactive SCHEME_CURRENT`,
              rollbackCommand: `Remove-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "TdrDelay" -ErrorAction SilentlyContinue\npowercfg -setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 1`,
            },
          ],
          downloadKit: {
            fileName: 'aether9-fix-tdr-unblock.ps1',
            mimeType: 'text/plain;charset=utf-8',
            description: 'PowerShell script with automatic registry backup, TdrDelay=8s, and PCIe ASPM disable.',
            content: `$ErrorActionPreference = 'Stop'\n$backup = Join-Path $env:USERPROFILE 'Desktop\\GraphicsDrivers_backup.reg'\nWrite-Host "[1/3] Backing up GraphicsDrivers Registry hive to $backup"\nreg export "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" "$backup" /y\n\nWrite-Host "[2/3] Configuring TdrDelay = 8 seconds"\nNew-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "TdrDelay" -Value 8 -PropertyType DWord -Force | Out-Null\n\nWrite-Host "[3/3] Disabling PCIe Active State Power Management (ASPM)"\npowercfg -setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 0\npowercfg -setactive SCHEME_CURRENT\nWrite-Host "Complete. Reboot once to activate TdrDelay."`,
          },
        },
        permanent: {
          id: 'permanent',
          title: 'Permanent Root-Cause Cure',
          subtitle: 'Split PSU rails + DDU clean driver install',
          estimatedTime: '14 min',
          riskLevel: 'Low',
          mode: 'hardware',
          summary: {
            panic: 'Power off and unplug your PC, connect two separate power cables from the power supply to your graphics card instead of one split cable, then reinstall the graphics driver cleanly.',
            engineer: 'Replace single daisy-chained 8-pin PCIe pigtail with two independent PSU 12V modular rails (or native ATX 3.0 12VHPWR), purge residual nvlddmkm state via Safe Mode DDU, and install verified WHQL driver.',
            exec: 'Hardware power rail remediation paired with clean graphics driver provisioning permanently resolves the root voltage droop.',
          },
          hardwareGuide: {
            menuTrail: 'Shutdown -> PSU Switch OFF -> Unplug AC -> Connect 2 Separate PCIe 8-Pin Cables -> Safe Mode DDU -> Clean WHQL Install',
            matrix: [
              { target: 'PSU Modular PCIe Ports', signalOrState: 'Single pigtail cable plugged in', meaning: 'Exceeds 150W/cable spec during transient spikes', action: 'Run 2 separate 8-pin cables from separate PSU PCIe/VGA ports' },
              { target: 'GPU 12VHPWR / 8-Pin Latch', signalOrState: 'Slight 1mm gap or bent strain', meaning: 'High contact resistance causing 12V rail drop', action: 'Seat firmly until audible click; keep 35mm straight bend clearance' },
              { target: 'BIOS PCIe Slot Mode', signalOrState: 'Auto (Gen5/Gen4 negotiate)', meaning: 'Signal integrity retry loops on riser cables', action: 'Lock PCIEX16_1 Link Speed to Gen4 in UEFI Advanced > PCIe' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-gpu-telemetry-check.ps1',
            mimeType: 'text/plain;charset=utf-8',
            description: 'Post-fix verification script scanning Windows System log for nvlddmkm Event 153/4101 and BugCheck 0x116.',
            content: `Write-Host "Scanning last 24h System Event Log for GPU TDR or BugCheck 0x116..."\n$events = Get-WinEvent -FilterHashtable @{LogName='System'; StartTime=(Get-Date).AddHours(-24)} -ErrorAction SilentlyContinue | Where-Object { $_.ProviderName -match 'nvlddmkm|Display|BugCheck' -and $_.Id -in 153,4101,1001 }\nif (-not $events) {\n  Write-Host "PASS: Zero GPU TDR or BugCheck events detected in last 24h."\n} else {\n  $events | Select-Object TimeCreated, Id, ProviderName, Message | Format-Table -AutoSize\n}`,
          },
        },
        nuclear: {
          id: 'nuclear',
          title: 'Nuclear Clean Reset / Safe Rollback',
          subtitle: 'Safe Mode DDU purge + known-good Studio driver + SFC/DISM',
          estimatedTime: '20 min',
          riskLevel: 'Medium',
          mode: 'cli',
          summary: {
            panic: 'Boot into Safe Mode, completely wipe all old graphics drivers, repair Windows system files, and install the ultra-stable Studio driver.',
            engineer: 'Boot into Safe Mode (minimal), execute DDU wipe with Windows Update driver block enabled, run DISM /RestoreHealth & sfc /scannow, then clean-install NVIDIA Studio branch.',
            exec: 'Full OS graphics subsystem sanitization and rollback to enterprise-validated Studio driver branch.',
          },
          commands: [
            {
              label: 'Queue Safe Mode Reboot & Repair Windows System Image',
              shell: 'PowerShell (Admin)',
              command: `DISM /Online /Cleanup-Image /RestoreHealth\nsfc /scannow\nbcdedit /set {current} safeboot minimal\nshutdown /r /t 10`,
              rollbackCommand: `bcdedit /deletevalue {current} safeboot`,
            },
          ],
          downloadKit: {
            fileName: 'aether9-win11-nuclear-gpu-reset.ps1',
            mimeType: 'text/plain;charset=utf-8',
            description: 'Runs DISM & SFC repair before optionally queuing Safe Mode for DDU cleanup.',
            content: `Write-Host "Running DISM RestoreHealth..."\nDISM /Online /Cleanup-Image /RestoreHealth\nWrite-Host "Running System File Checker..."\nsfc /scannow\nWrite-Host "System integrity check complete. To boot Safe Mode manually run: bcdedit /set {current} safeboot minimal"`,
          },
        },
      },
      differentialDiagnosis: [
        {
          id: 'win-s1',
          title: '12V PSU Transient Droop on Daisy-Chained PCIe Cable',
          probability: 79,
          rationale: 'Event ID 153 + 0% stalled crash dump under GPU spike matches ATX 2.x transient rail brownout.',
          eliminationTest: 'Log 12V PCIe Input Voltage in HWiNFO64 during a 3-minute FurMark/OCCT 3D test.',
          ifTrueSignal: '12V rail drops below 11.40V right before freeze.',
        },
        {
          id: 'win-s2',
          title: 'Corrupted WDDM 3.2 Shader Cache / Driver Branch Regression',
          probability: 15,
          rationale: 'Dirty in-place driver upgrades can leave mismatched nvlddmkm.sys / nvwgf2umx.dll shader state.',
          eliminationTest: 'Clear %LOCALAPPDATA%\\NVIDIA\\DXCache and roll back to previous WHQL Studio release.',
          ifTrueSignal: 'Crash disappears completely in identical 3D workload without touching hardware.',
        },
        {
          id: 'win-s3',
          title: 'Degraded GPU VRAM Solder Joint or PCIe Riser Signal Integrity',
          probability: 6,
          rationale: 'Physical VRAM ECC errors or noisy Gen4 riser cables can also hang the GPU command ring.',
          eliminationTest: 'Run OCCT VRAM 90% test and bypass any vertical GPU riser cable directly into slot 1.',
          ifTrueSignal: 'OCCT reports VRAM errors or colored checkerboard artifacts appear before reset.',
        },
      ],
      verificationChecklist: [
        {
          id: 'win-v1',
          stepNumber: 1,
          title: 'Verify PCIe Power Cabling',
          action: 'Power down, unplug AC, and confirm 2+ independent modular PCIe cables feed the GPU adapter (zero daisy-chained pigtails).',
          panicAction: 'Turn off your computer completely, unplug it from the wall, and make sure two separate cables go from the power supply to the graphics card.',
          successSignal: 'Two distinct cables run from separate PSU VGA/PCIe sockets and latches click flush.',
        },
        {
          id: 'win-v2',
          stepNumber: 2,
          title: 'Disable PCIe ASPM & Apply TdrDelay',
          action: 'Run the Tier 1 PowerShell script to back up GraphicsDrivers Registry, set TdrDelay=8, and disable PCIe ASPM.',
          panicAction: 'Run the quick fix script as Administrator so Windows stops putting the graphics slot into power-saving sleep.',
          successSignal: 'PowerShell outputs "Complete. Reboot once to activate TdrDelay." with exit code 0.',
        },
        {
          id: 'win-v3',
          stepNumber: 3,
          title: 'Clean Reinstall WHQL Driver',
          action: 'Clean-install latest NVIDIA WHQL / Studio driver with "Perform a clean installation" checked.',
          panicAction: 'Reinstall your NVIDIA driver and tick the "Perform a clean installation" box during setup.',
          successSignal: 'Device Manager shows RTX GPU with Status: "This device is working properly" and zero yellow exclamation marks.',
        },
        {
          id: 'win-v4',
          stepNumber: 4,
          title: 'Run 10-Minute 3D + Rail Stress Proof',
          action: 'Run OCCT 3D Adaptive stress test for 10 minutes while monitoring HWiNFO64 GPU 12V Input Voltage.',
          panicAction: 'Open a heavy game or graphics test for 10 minutes to verify the screen no longer freezes.',
          successSignal: '12V PCIe rail remains >= 11.75V and Event Viewer logs 0 nvlddmkm ID 153 errors.',
        },
      ],
      diagnosticProbe: {
        title: 'Windows Event Log & BugCheck 0x116 Telemetry Probe',
        tool: 'PowerShell',
        command: `Get-WinEvent -FilterHashtable @{LogName='System'; Id=153,4101,1001} -MaxEvents 12 | Format-Table TimeCreated, Id, ProviderName, Message -Wrap`,
        beforeSignal: 'Repeated Event ID 153 (nvlddmkm) followed by BugCheck 0x00000116',
        afterSignal: 'Zero new ID 153 / 4101 / 1001 entries after 10 min GPU load',
      },
      groundedSources: [
        {
          title: 'Microsoft Learn — Bug Check 0x116: VIDEO_TDR_FAILURE',
          url: 'https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/bug-check-0x116---video-tdr-failure',
          sourceType: 'Official Vendor Docs',
        },
        {
          title: 'Microsoft Learn — Timeout Detection and Recovery (TDR) Registry Keys',
          url: 'https://learn.microsoft.com/en-us/windows-hardware/drivers/display/tdr-registry-keys',
          sourceType: 'Official Vendor Docs',
        },
        {
          title: 'Intel ATX 3.0 Power Supply Design Guide — 200% Power Excursion Spec',
          url: 'https://www.intel.com/content/www/us/en/developer/articles/technical/atx-3-0-power-supply-design-guide.html',
          sourceType: 'Hardware Specification',
        },
      ],
      deepVault: {
        rawEvidenceExtract: `*******************************************************************************
*                        Bugcheck Analysis                                    *
*******************************************************************************
VIDEO_TDR_FAILURE (116)
Attempt to reset the display driver and recover from timeout failed.
Arguments:
Arg1: ffffc90a14e2a010, Optional pointer to internal TDR recovery context (TDR_RECOVERY_CONTEXT).
Arg2: fffff80572a1b890, The pointer into responsible device driver module (nvlddmkm).
Arg3: ffffffffc000009a, Optional error code (STATUS_INSUFFICIENT_RESOURCES).
Arg4: 0000000000000004, Optional internal context dependent data.
IMAGE_NAME:  nvlddmkm.sys
MODULE_NAME: nvlddmkm
FAILURE_BUCKET_ID:  0x116_IMAGE_nvlddmkm.sys`,
        evidenceFormat: 'WinDbg Minidump',
        systemFingerprint: [
          { label: 'OS Build', value: 'Windows 11 24H2 (26100.2454)' },
          { label: 'Faulting Module', value: 'nvlddmkm.sys (WDDM 3.2)' },
          { label: 'BugCheck Code', value: '0x00000116 (VIDEO_TDR_FAILURE)' },
          { label: 'NTSTATUS Arg3', value: '0xC000009A (STATUS_INSUFFICIENT_RESOURCES)' },
        ],
        secondaryDamageWarnings: [
          'Repeated hard-resets during active writes can corrupt NTFS USN journal or active game/project files — run chkdsk /scan after stabilizing.',
          'Continuing to pull >450W through a single daisy-chained 8-pin PCIe connector risks melting the 16AWG terminal housing.',
        ],
        permanentImmunityRule: {
          title: 'Windows Scheduled Task — GPU TDR Early-Warning Alert',
          kind: 'Windows Event Trigger',
          ruleContent: `wevtutil qe System "/q:*[System[(EventID=153 or EventID=4101)]]" /c:5 /rd:true /f:text`,
        },
      },
    },
  },

  {
    id: 'mobo-no-post',
    shortLabel: 'Motherboard No-POST',
    tagLine: '3 short BIOS beeps + solid Amber DRAM Q-LED on DDR5',
    domainLabel: 'Hardware / BIOS',
    rawInputPreview:
      'Custom PC powers on, fans spin, no display signal. AMI UEFI speaker emits 3 short beeps in loop; motherboard DRAM Q-LED stays solid Amber next to 24-pin header. 2x32GB DDR5-6400 XMP kit enabled just before reboot.',
    dossier: {
      caseId: 'CASE-A9-D503',
      title: 'UEFI No-POST — DDR5 Memory Training Failure (3 Short Beeps + Solid Amber DRAM Q-LED)',
      createdAt: '2026-11-29T04:18:00Z',
      status: 'Open',
      isDemo: true,
      demoId: 'mobo-no-post',
      domain: 'Hardware / BIOS',
      stackBadge: 'AMI UEFI · DDR5-6400 XMP · ASUS Q-LED',
      severity: 'P0 CRITICAL',
      confidence: 97,
      estimatedFixTime: '9 min',
      errorDna: {
        dataLossRisk: 10,
        hardwareRisk: 48,
        blastRadius: 100,
        fixComplexity: 34,
      },
      verdict: {
        panic:
          'Your computer cannot finish starting because the high-speed memory profile failed its startup check—clearing the motherboard settings and reseating one stick in slot A2 will get your screen back.',
        engineer:
          'AMI 3-short-beep code + latched Amber DRAM Q-LED confirms IMC DDR5 memory training failed at XMP 6400 MT/s (MRC post-code 0x55/C5), blocking handoff to VGA initialization.',
        exec:
          'Workstation boot failure isolated to unstable DDR5 XMP memory timing profile; CMOS clear and single-DIMM verification restores operation in under 10 minutes with zero data loss.',
      },
      telemetryRibbon: {
        origin: 'DDR5 XMP-6400 Profile / Slot A2-B2 Contact',
        propagation: 'CPU Integrated Memory Controller (IMC) MRC Training',
        failure: 'AMI UEFI Halt (3 Short Beeps · Solid Amber DRAM Q-LED)',
      },
      safetyInterlock: {
        triggered: true,
        hazardCategory: 'Live ESD & Motherboard Power',
        warningMessage:
          'Never pull or seat DDR5 DIMM modules while 5VSB standby power is live. Switch PSU OFF, unplug AC cord, and hold the case power button for 10 seconds to discharge capacitors.',
        requiredBackupFirst:
          'Document your custom BIOS fan curves or RAID mode settings before clearing CMOS so you can restore boot order cleanly.',
      },
      visualEvidence: {
        imageUrl: '/src/assets/images/demo_motherboard_qled_1795957745622.jpg',
        caption: 'Forensic Chassis Capture — Solid Amber DRAM Q-LED & DDR5 DIMM Bank',
        boundingBoxes: [
          {
            id: 'ar-mobo-qled',
            label: 'SOLID AMBER DRAM Q-LED FAULT',
            severity: 'critical',
            box2d: [525, 470, 605, 535],
            linkedNodeId: 'node-qled',
            detail: 'Board halted in Memory Reference Code (MRC) before VGA/BOOT phase. Confirms base 64KB memory initialization failed.',
          },
          {
            id: 'ar-mobo-dimms',
            label: 'DDR5 DIMM SLOTS A2 / B2',
            severity: 'origin',
            box2d: [35, 395, 540, 810],
            linkedNodeId: 'node-dimm',
            detail: 'Verify bottom locking tabs sit completely flush and test 1 module solo in slot A2 after CMOS clear.',
          },
          {
            id: 'ar-mobo-atx',
            label: '24-PIN ATX RAIL NOMINAL',
            severity: 'info',
            box2d: [425, 520, 695, 735],
            linkedNodeId: 'node-vrm-dram',
            detail: '24-pin mainboard power latched cleanly; VDDQ/VDDIO standby rails are energized.',
          },
        ],
      },
      expectedReality: {
        title: 'Expected System State',
        summary: 'DDR5 passes JEDEC 4800 MT/s training in <15s; Q-LED sequences CPU -> DRAM -> VGA -> BOOT -> OFF.',
        technicalProof: 'Q-LED Sequence: Amber (3s) -> White (1s) -> Green (1s) -> OFF | 1 Short POST Beep',
        metrics: [
          { label: 'POST Code', value: '0xAA / 0xA0' },
          { label: 'DDR5 JEDEC', value: '4800 MT/s @ 1.10V' },
          { label: 'Beep Signal', value: '1 Short Beep' },
        ],
      },
      actualReality: {
        title: 'Actual Failing State',
        summary: 'IMC rejects unstable 6400 MT/s timing parameters or unseated DIMM pin; POST halts before GPU init.',
        technicalProof: 'AMI Beep: 3 Short (Base 64K RAM Fail) | Q-LED: Solid Amber DRAM | Display: No Signal',
        metrics: [
          { label: 'POST Halt', value: 'MRC 0x55 / C5' },
          { label: 'Q-LED State', value: 'Solid Amber DRAM' },
          { label: 'Acoustic Code', value: '3 Short Beeps' },
        ],
      },
      blastGraph: {
        architectureStyle: 'UEFI Hardware POST Sequence',
        nodes: [
          {
            id: 'node-vrm-dram',
            label: '24-Pin ATX & DRAM VRM',
            layer: 'Power Rails',
            role: 'entry',
            summary: 'Motherboard receives PG (Power Good) and energizes DDR5 1.1V/1.4V PMIC rails.',
            telemetry: [
              { key: 'PWR_OK', value: 'HIGH (5.01V)', status: 'ok' },
              { key: 'VDD / VDDQ', value: '1.40V XMP Target', status: 'warn' },
            ],
            codeOrRegisterSnippet: 'PMIC_DDR5_SW_A = 1.400V | CPU_SA = 1.25V',
            latencyDelta: '+120 ms',
          },
          {
            id: 'node-dimm',
            label: 'DDR5 DIMMs (A2 / B2)',
            layer: 'Physical Memory',
            role: 'origin',
            summary: 'Aggressive XMP-6400 tRFC/tCL timings or uneven bottom latch prevents valid SPD training.',
            telemetry: [
              { key: 'Target Clock', value: '6400 MT/s CL32', status: 'fail' },
              { key: 'Channel Margin', value: 'Read Eye Closed', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'SPD_XMP3_PROFILE1: 6400MT/s 32-39-39-102 1.40V -> Training Margin < 0',
            latencyDelta: '+840 ms',
          },
          {
            id: 'node-rgb',
            label: 'AURA / Fan Controller',
            layer: 'Board Telemetry',
            role: 'noise',
            summary: 'Chassis PWM fans and RGB strips run on independent EC microcontroller.',
            telemetry: [{ key: 'EC MCU', value: 'PWM 1200 RPM Nominal', status: 'ok' }],
            codeOrRegisterSnippet: 'SUPER_IO_EC: Fan headers active (unrelated to POST halt)',
            latencyDelta: '+900 ms',
          },
          {
            id: 'node-imc',
            label: 'CPU IMC (MRC Phase)',
            layer: 'Silicon',
            role: 'intermediate',
            summary: 'Memory Reference Code fails 3 consecutive training retries and aborts PEI phase.',
            telemetry: [
              { key: 'PEI Status', value: 'EFI_DEVICE_ERROR', status: 'fail' },
              { key: 'Retries', value: '3/3 Exhausted', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'MRC_ERR: Channel B Rank 0 Write Leveling Timeout -> Halt POST',
            latencyDelta: '+4200 ms',
          },
          {
            id: 'node-qled',
            label: 'Q-LED DRAM & Beep Halt',
            layer: 'UEFI Diagnostics',
            role: 'crash',
            summary: 'Board latches solid Amber DRAM LED, emits 3 short beeps, and never initializes GPU display.',
            telemetry: [
              { key: 'Q-LED', value: 'SOLID AMBER (DRAM)', status: 'fail' },
              { key: 'AMI Speaker', value: '3 Short Beeps', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'POST_HALT: 0x55 (Memory Not Installed / Training Failure) -> No VGA Signal',
            latencyDelta: '+4300 ms',
          },
        ],
        edges: [
          { id: 'me1', from: 'node-vrm-dram', to: 'node-dimm', label: 'PMIC 1.4V', isCriticalPath: true },
          { id: 'me2', from: 'node-vrm-dram', to: 'node-rgb', label: 'EC 12V', isCriticalPath: false },
          { id: 'me3', from: 'node-dimm', to: 'node-imc', label: 'SPD Training', isCriticalPath: true },
          { id: 'me4', from: 'node-rgb', to: 'node-qled', label: 'Chassis Power', isCriticalPath: false },
          { id: 'me5', from: 'node-imc', to: 'node-qled', label: 'MRC Abort 0x55', isCriticalPath: true },
        ],
      },
      counterfactuals: [
        {
          id: 'cf-cmos-a2',
          label: 'Clear CMOS + Single Stick in Slot A2',
          description: 'Forces safe JEDEC 4800 MT/s timing and eliminates dual-channel signal load.',
          affectedNodeIds: ['node-dimm', 'node-imc', 'node-qled'],
          outcomeStatus: 'recovered',
          simulatedOutcome: 'IMC completes JEDEC 4800 MT/s training in 18 seconds; Amber Q-LED clears and UEFI display posts immediately.',
          impactDelta: 'POST Recovery: Immediate UEFI boot',
        },
        {
          id: 'cf-bios-update',
          label: 'Flash Latest AGESA / Microcode BIOS',
          description: 'Updates DDR5 memory training tables for high-density 32GB dual-rank kits.',
          affectedNodeIds: ['node-imc', 'node-qled'],
          outcomeStatus: 'recovered',
          simulatedOutcome: 'Stabilizes full 6000–6400 MT/s XMP operation across both A2 and B2 channels.',
          impactDelta: 'XMP Stability: 99.4% pass rate',
        },
      ],
      timeline: [
        { id: 'mt1', offset: '+0.0 s', title: 'Power Button Pressed', detail: 'PSU asserts PWR_OK and chassis fans spin up.', severity: 'info', linkedNodeId: 'node-vrm-dram' },
        { id: 'mt2', offset: '+0.8 s', title: 'UEFI Loads XMP-6400 Profile', detail: 'Saved NVRAM timing profile pushes DDR5 VDDQ to 1.40V.', severity: 'warn', linkedNodeId: 'node-dimm' },
        { id: 'mt3', offset: '+4.2 s', title: 'IMC Write Leveling Fails', detail: 'Channel B fails eye margin training after 3 retries.', severity: 'critical', linkedNodeId: 'node-imc' },
        { id: 'mt4', offset: '+4.3 s', title: 'Amber DRAM LED + 3 Beeps', detail: 'POST halts at 0x55; monitor stays black with no signal.', severity: 'critical', linkedNodeId: 'node-qled' },
      ],
      fixTiers: {
        emergency: {
          id: 'emergency',
          title: '60-Second Emergency Unblock',
          subtitle: 'Clear CMOS + Single-DIMM Boot in Slot A2',
          estimatedTime: '4 min',
          riskLevel: 'Low',
          mode: 'hardware',
          summary: {
            panic: 'Unplug the PC, reset the motherboard memory settings using the Clear CMOS button (or removing the round silver battery for 60 seconds), and boot with just one RAM stick in slot A2.',
            engineer: 'Discharge standby rails, bridge CLRTC jumper for 10s (or press Rear I/O Clear CMOS), seat a single DDR5 module in Slot A2 (2nd slot from CPU), and allow up to 90s for cold DDR5 training.',
            exec: 'Reset volatile UEFI timing parameters to factory JEDEC defaults to immediately restore bootability.',
          },
          hardwareGuide: {
            menuTrail: 'Power OFF & Unplug -> Hold Power 10s -> Clear CMOS 15s -> Keep 1 Stick in Slot A2 -> Power ON (Wait 90s)',
            matrix: [
              { target: 'DRAM Q-LED (Amber)', signalOrState: 'Solid Amber > 2 min', meaning: 'DDR5 training failed or module unseated', action: 'Clear CMOS and test 1 DIMM in Slot A2' },
              { target: 'AMI Beep Code', signalOrState: '3 Short Beeps', meaning: 'Base 64KB RAM read/write failure', action: 'Inspect gold fingers for dust; confirm latch clicks' },
              { target: 'DDR5 Cold Boot Wait', signalOrState: 'Blank screen 30-90s', meaning: 'Normal first-time DDR5 memory retraining', action: 'Wait full 90 seconds before assuming no-POST' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-ddr5-nopost-verify.ps1',
            mimeType: 'text/x-powershell;charset=utf-8',
            description: 'Executable PowerShell DDR5 DIMM channel & BIOS POST telemetry verification kit.',
            content: `#Requires -Version 5.1\n$ErrorActionPreference = 'Stop'\nWrite-Host "=== AETHER-9 DDR5 No-POST Recovery & Post-Boot Verification ===" -ForegroundColor Cyan\nWrite-Host "Physical Recovery Sequence (complete while AC unplugged):" -ForegroundColor Yellow\nWrite-Host "  1. Switch PSU rocker OFF, unplug AC, hold front power button 10s."\nWrite-Host "  2. Bridge CLRTC 2-pin CMOS header 10s (or remove CR2032 60s)."\nWrite-Host "  3. Reseat single DDR5 DIMM firmly in Slot A2; wait 90s for JEDEC training."\nWrite-Host ""\nWrite-Host "Inspecting active SMBIOS DDR5 modules and current training speed..." -ForegroundColor Cyan\nGet-CimInstance Win32_PhysicalMemory | Select-Object DeviceLocator, Manufacturer, PartNumber, @{N='GB';E={[math]::Round($_.Capacity/1GB,1)}}, Speed, ConfiguredClockSpeed, ConfiguredVoltage | Format-Table -AutoSize\nGet-CimInstance Win32_BIOS | Select-Object Manufacturer, SMBIOSBIOSVersion, ReleaseDate | Format-Table -AutoSize`,
          },
        },
        permanent: {
          id: 'permanent',
          title: 'Permanent Root-Cause Cure',
          subtitle: 'Update UEFI BIOS + Stabilize DDR5-6000 MT/s',
          estimatedTime: '12 min',
          riskLevel: 'Medium',
          mode: 'hardware',
          summary: {
            panic: 'Update the motherboard BIOS to the newest version so it recognizes your memory properly, then set the memory speed to a safe 6000 MHz.',
            engineer: 'Flash latest vendor UEFI containing updated DDR5 MRC microcode, reinstall 2nd DIMM in B2, enable XMP/EXPO I, and drop DRAM Frequency 1 step to 6000 MT/s with Memory Context Restore enabled.',
            exec: 'Update motherboard firmware to resolve DDR5 compatibility and validate stability with memory diagnostics.',
          },
          hardwareGuide: {
            menuTrail: 'UEFI Advanced Mode (F7) > Tool > EZ Flash 3 > Ai Tweaker > XMP I > DRAM Frequency: DDR5-6000 > Memory Context Restore: Enabled',
            matrix: [
              { target: 'UEFI Firmware', signalOrState: 'Factory release BIOS', meaning: 'Outdated DDR5 training tables for 2x32GB kits', action: 'Update via EZ Flash / BIOS FlashBack USB (FAT32)' },
              { target: 'CPU Cooler Mounting', signalOrState: 'Over-torqued corner screw', meaning: 'Warps LGA socket causing lost memory channel B', action: 'Loosen cooler mounting screws 1/4 turn evenly' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-memtest-verify.ps1',
            mimeType: 'text/plain;charset=utf-8',
            description: 'Windows PowerShell script to launch Windows Memory Diagnostic and verify DDR5 speed/channels.',
            content: `Write-Host "Inspecting active DDR5 DIMM channels and configured clock speed..."\nGet-CimInstance Win32_PhysicalMemory | Select-Object DeviceLocator, Manufacturer, PartNumber, @{N='GB';E={$_.Capacity/1GB}}, ConfiguredClockSpeed | Format-Table -AutoSize\nWrite-Host "To schedule an automated boot memory check, run: mdsched.exe"`,
          },
        },
        nuclear: {
          id: 'nuclear',
          title: 'Nuclear Clean Reset / Safe Rollback',
          subtitle: 'USB BIOS FlashBack Recovery + Breadboard Isolation',
          estimatedTime: '20 min',
          riskLevel: 'Medium',
          mode: 'hardware',
          summary: {
            panic: 'Use the motherboard USB FlashBack port to rewrite the BIOS from a USB stick without needing the screen to turn on.',
            engineer: 'Format FAT32 USB with renamed vendor `.CAP` image, insert into dedicated BIOS FlashBack USB port with PSU on standby, hold FlashBack button 3s until LED blinks to completion (~4 min).',
            exec: 'Blind firmware recovery procedure bypassing faulty NVRAM state completely.',
          },
          hardwareGuide: {
            menuTrail: 'FAT32 USB Root (.CAP renamed) -> Rear BIOS FlashBack Port -> PSU Standby ON -> Hold FlashBack 3s -> Wait for LED OFF',
            matrix: [
              { target: 'FlashBack LED', signalOrState: 'Slow then fast blink -> OFF', meaning: 'Firmware rewrite succeeded cleanly', action: 'Power on normally with 1 stick in A2' },
              { target: 'FlashBack LED', signalOrState: 'Solid LED after 5s', meaning: 'Wrong filename or NTFS USB format', action: 'Reformat USB to FAT32 MBR and verify exact vendor filename' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-bios-flashback-prep.ps1',
            mimeType: 'text/x-powershell;charset=utf-8',
            description: 'Executable PowerShell helper to inspect <=32GB USB FAT32 drives for Blind BIOS FlashBack.',
            content: `#Requires -Version 5.1\n$ErrorActionPreference = 'Stop'\nWrite-Host "=== AETHER-9 Blind BIOS FlashBack USB Validator ===" -ForegroundColor Cyan\n$usbDisks = Get-Disk | Where-Object { $_.BusType -eq 'USB' -and $_.Size -le 34359738368 }\nif (-not $usbDisks) {\n  Write-Warning "No <=32GB USB flash drive detected. Insert a <=32GB drive formatted FAT32 (MBR)."\n} else {\n  $usbDisks | Select-Object Number, FriendlyName, PartitionStyle, @{N='GB';E={[math]::Round($_.Size/1GB,2)}} | Format-Table -AutoSize\n  Get-Volume | Where-Object { $_.DriveType -eq 'Removable' } | Select-Object DriveLetter, FileSystem, FileSystemLabel, @{N='GB';E={[math]::Round($_.Size/1GB,2)}} | Format-Table -AutoSize\n}\nWrite-Host "Next: Copy ONLY the renamed vendor .CAP/.ROM file to USB root, plug into rear BIOS FlashBack port (PSU standby ON), and hold FlashBack 3s until LED turns OFF." -ForegroundColor Green`,
          },
        },
      },
      differentialDiagnosis: [
        {
          id: 'mb-s1',
          title: 'Unstable DDR5 XMP-6400 Training Profile Stored in NVRAM',
          probability: 81,
          rationale: 'Symptom started immediately after enabling XMP-6400 on dual-rank 2x32GB kit; classic MRC 0x55 lockup.',
          eliminationTest: 'Clear CMOS to force JEDEC 4800 MT/s and test single stick in Slot A2.',
          ifTrueSignal: 'Amber DRAM LED clears within 60s and display shows UEFI POST logo.',
        },
        {
          id: 'mb-s2',
          title: 'Single Faulty DIMM Module or Dust-Contaminated Slot Contact',
          probability: 13,
          rationale: 'One dead PMIC or unseated bottom clip on either stick trips the identical 3-beep DRAM fault.',
          eliminationTest: 'Swap Stick A and Stick B individually in Slot A2.',
          ifTrueSignal: 'One stick boots cleanly every time while the other latches Amber DRAM LED.',
        },
        {
          id: 'mb-s3',
          title: 'Uneven CPU Cooler Mounting Pressure / Bent LGA Socket Pin',
          probability: 6,
          rationale: 'Excessive corner torque on LGA1700/AM5 sockets lifts memory channel B pads.',
          eliminationTest: 'Loosen cooler screws 1/4 turn and inspect Channel B slot recognition.',
          ifTrueSignal: 'Slot A2 boots, but adding any known-good stick to B2 always hangs on DRAM LED.',
        },
      ],
      verificationChecklist: [
        {
          id: 'mb-v1',
          stepNumber: 1,
          title: 'Discharge Power & Clear CMOS',
          action: 'Unplug AC power, hold power button 10s, then bridge CLRTC pins or remove CR2032 battery for 60s.',
          panicAction: 'Unplug the PC from the wall, hold the power button for 10 seconds, then press the Clear CMOS button (or pop out the coin battery for 1 minute).',
          successSignal: 'Motherboard NVRAM resets to safe JEDEC 4800 MT/s defaults.',
        },
        {
          id: 'mb-v2',
          stepNumber: 2,
          title: 'Single-Stick POST Test in Slot A2',
          action: 'Remove B2 stick, reseat A2 stick firmly until latch clicks, power on and wait up to 90s.',
          panicAction: 'Take out the far-right RAM stick, push the remaining stick in slot A2 firmly until it clicks, turn on the PC, and wait 90 seconds.',
          successSignal: 'Amber DRAM Q-LED turns OFF, single short beep sounds, and BIOS screen appears.',
        },
        {
          id: 'mb-v3',
          stepNumber: 3,
          title: 'Reinstall Second Stick in B2 & Update BIOS',
          action: 'Flash latest UEFI BIOS, power down, add second DIMM in B2, and confirm full 64GB detected.',
          panicAction: 'Update the BIOS, turn off the PC, put the second RAM stick back into slot B2, and check that Windows sees all 64GB.',
          successSignal: 'UEFI Main screen shows 65536 MB DDR5 running in Dual Channel mode.',
        },
        {
          id: 'mb-v4',
          stepNumber: 4,
          title: 'Validate Stability Under Load',
          action: 'Enable XMP I at DDR5-6000 MT/s and pass 15 minutes of TestMem5 / Windows Memory Diagnostic.',
          panicAction: 'Run Windows Memory Diagnostic once you boot into Windows to confirm zero errors.',
          successSignal: 'Zero memory errors reported and cold reboot completes in <18 seconds.',
        },
      ],
      diagnosticProbe: {
        title: 'Post-Recovery Windows DIMM Topology & Clock Check',
        tool: 'PowerShell',
        command: `Get-CimInstance Win32_PhysicalMemory | Format-Table DeviceLocator, Capacity, ConfiguredClockSpeed, PartNumber -AutoSize`,
        beforeSignal: 'System fails to reach OS; solid Amber DRAM Q-LED & 3 short AMI beeps',
        afterSignal: 'Both A2 & B2 DIMMs listed at 6000 MT/s with full capacity active',
      },
      groundedSources: [
        {
          title: 'AMI Aptio V UEFI Status Codes & Beep Code Specification',
          url: 'https://www.ami.com/resources/support-documentation/',
          sourceType: 'Firmware Spec',
        },
        {
          title: 'ASUS Technical Support — Troubleshooting Q-LED DRAM Amber Indicator',
          url: 'https://www.asus.com/support/faq/1042678/',
          sourceType: 'Official Vendor Docs',
        },
      ],
      deepVault: {
        rawEvidenceExtract: `Acoustic Beep Pattern: [SHORT 120ms] [PAUSE 120ms] [SHORT 120ms] [PAUSE 120ms] [SHORT 120ms] -> AMI Base 64K Memory Fail
Q-LED Telemetry: CPU=OFF | DRAM=SOLID AMBER | VGA=OFF | BOOT=OFF
Last Configuration Change: Enabled XMP 3.0 Profile 1 (6400 MT/s, CL32-39-39-102, 1.40V) on 2x32GB Dual-Rank kit.`,
        evidenceFormat: 'Acoustic + Q-LED Diagnostic',
        systemFingerprint: [
          { label: 'UEFI Vendor', value: 'AMI Aptio V' },
          { label: 'POST Failure Stage', value: 'PEI / Memory Reference Code (0x55)' },
          { label: 'Acoustic Signature', value: '3 Short Beeps (Base 64K RAM)' },
          { label: 'Visual Q-LED', value: 'Solid Amber (DRAM)' },
        ],
        secondaryDamageWarnings: [
          'Forcing repeated hard power cycles during BIOS updates can corrupt the SPI flash chip—always keep power uninterrupted during EZ Flash.',
        ],
        permanentImmunityRule: {
          title: 'UEFI Profile Backup Before Any Memory Overclock',
          kind: 'Hardware SOP',
          ruleContent: 'Save baseline JEDEC-stable UEFI settings to User Profile #1 (UEFI > Tool > User Profile) before enabling XMP/EXPO.',
        },
      },
    },
  },

  {
    id: 'wifi-router-meltdown',
    shortLabel: 'Wi-Fi / Router Meltdown',
    tagLine: 'WAN blinking orange + DNS_PROBE_FINISHED_NXDOMAIN + MTU mismatch',
    domainLabel: 'Networking',
    rawInputPreview:
      'Router front panel INTERNET/WAN LED glowing/blinking amber-orange while Wi-Fi 5G/6E stays solid white. All devices get local Wi-Fi IP 192.168.1.x, Chrome shows DNS_PROBE_FINISHED_NXDOMAIN, ping 1.1.1.1 works intermittently with "Packet needs to be fragmented but DF set" at 1500 bytes (PPPoE fiber ONT).',
    dossier: {
      caseId: 'CASE-A9-N53E',
      title: 'PPPoE WAN MTU Blackhole (1500 vs 1492) & Upstream ISP DNS Resolver Failure',
      createdAt: '2026-11-29T04:25:00Z',
      status: 'Open',
      isDemo: true,
      demoId: 'wifi-router-meltdown',
      domain: 'Networking',
      stackBadge: 'Wi-Fi 6E Router · PPPoE Fiber ONT · DNS / MTU',
      severity: 'P1 HIGH',
      confidence: 95,
      estimatedFixTime: '7 min',
      errorDna: {
        dataLossRisk: 5,
        hardwareRisk: 8,
        blastRadius: 88,
        fixComplexity: 28,
      },
      verdict: {
        panic:
          'Your Wi-Fi is working fine, but the router is sending oversized internet packets to your fiber box and using a broken ISP phonebook (DNS)—lowering MTU to 1492 and switching DNS to 1.1.1.1 fixes every device.',
        engineer:
          'Router WAN interface is configured for 1500-byte Ethernet MTU over an 8-byte PPPoE encapsulation link (max payload 1492) with PMTUD ICMP Type 3/Code 4 blocked, compounding an unresponsive ISP DHCP DNS forwarder causing NXDOMAIN/SERVFAIL.',
        exec:
          'Office/home internet outage isolated to PPPoE packet fragmentation mismatch and upstream ISP DNS resolver failure; router configuration update restores full connectivity in 7 minutes.',
      },
      telemetryRibbon: {
        origin: 'Router WAN PPPoE MTU=1500 + ISP DNS Auto',
        propagation: 'Fiber ONT Encapsulation Drop (8-Byte Overhead)',
        failure: 'WAN Amber LED & Client DNS_PROBE_FINISHED_NXDOMAIN',
      },
      safetyInterlock: {
        triggered: false,
        hazardCategory: 'None',
        warningMessage: 'Standard non-destructive network configuration update.',
        requiredBackupFirst: 'Optional: export router config.cfg before modifying WAN settings.',
      },
      visualEvidence: {
        imageUrl: '/src/assets/images/demo_router_wan_led_1795957747335.jpg',
        caption: 'Forensic Hardware Panel Capture — Wi-Fi 6E Router Front LED Matrix',
        boundingBoxes: [
          {
            id: 'ar-router-wan',
            label: 'AMBER WAN / INTERNET FAULT LED',
            severity: 'critical',
            box2d: [515, 408, 615, 463],
            linkedNodeId: 'node-wan',
            detail: 'Router health probe (DNS/HTTP connectivity check) failed over WAN interface despite active local Ethernet link.',
          },
          {
            id: 'ar-router-wifi',
            label: '5G / 6E RADIOS NOMINAL (WHITE)',
            severity: 'info',
            box2d: [492, 510, 588, 593],
            linkedNodeId: 'node-wifi',
            detail: 'Confirms local Wi-Fi AP & DHCP subnet (192.168.1.0/24) are healthy; fault is strictly upstream of LAN.',
          },
          {
            id: 'ar-router-pwr',
            label: 'POWER RAIL HEALTHY',
            severity: 'info',
            box2d: [530, 360, 625, 409],
            linkedNodeId: 'node-wifi',
            detail: 'Router firmware booted cleanly with stable DC input.',
          },
        ],
      },
      expectedReality: {
        title: 'Expected System State',
        summary: 'WAN MTU 1492 (MSS 1452) passes full TLS/DNS packets cleanly; authoritative resolvers return IPv4/IPv6 in <15ms.',
        technicalProof: 'WAN MTU: 1492 | ping -f -l 1464 1.1.1.1: 0% loss | DNS Query: 11ms NOERROR',
        metrics: [
          { label: 'WAN MTU', value: '1492 bytes' },
          { label: 'DNS Latency', value: '11 ms (1.1.1.1)' },
          { label: 'WAN LED', value: 'Solid White' },
        ],
      },
      actualReality: {
        title: 'Actual Failing State',
        summary: '1500-byte DF packets silently drop at PPPoE ONT; ISP DNS times out triggering WAN amber alert & NXDOMAIN.',
        technicalProof: 'WAN MTU: 1500 | DF Fragment Drop > 1464B | Chrome: DNS_PROBE_FINISHED_NXDOMAIN',
        metrics: [
          { label: 'WAN MTU', value: '1500 (OVERFLOW)' },
          { label: 'DNS Response', value: 'TIMEOUT / NXDOMAIN' },
          { label: 'WAN LED', value: 'Amber Fault' },
        ],
      },
      blastGraph: {
        architectureStyle: 'Client-to-ISP Network Path',
        nodes: [
          {
            id: 'node-wifi',
            label: 'Wi-Fi 6E Clients & AP',
            layer: 'LAN / WLAN',
            role: 'entry',
            summary: 'Laptops & phones associate cleanly on 5GHz/6GHz with valid DHCP leases.',
            telemetry: [
              { key: 'LAN Subnet', value: '192.168.1.0/24', status: 'ok' },
              { key: 'RF Signal', value: '-48 dBm', status: 'ok' },
            ],
            codeOrRegisterSnippet: 'DHCP Lease: 192.168.1.42 / GW 192.168.1.1 / DNS 192.168.1.1',
            latencyDelta: '+1 ms',
          },
          {
            id: 'node-nat',
            label: 'Router NAT Conntrack',
            layer: 'Routing Table',
            role: 'noise',
            summary: 'Standard stateful NAT masquerading forwards LAN packets to WAN interface.',
            telemetry: [{ key: 'Conntrack Load', value: '312 / 65536', status: 'ok' }],
            codeOrRegisterSnippet: 'MASQUERADE all -- 192.168.1.0/24 -> ppp0',
            latencyDelta: '+1.4 ms',
          },
          {
            id: 'node-wan',
            label: 'WAN PPPoE & DNS Forwarder',
            layer: 'Router WAN',
            role: 'origin',
            summary: 'MTU=1500 fails to account for 8-byte PPPoE header; ISP DNS forwarder times out.',
            telemetry: [
              { key: 'Configured MTU', value: '1500 (Invalid for PPPoE)', status: 'fail' },
              { key: 'Upstream DNS', value: 'ISP Auto (Unreachable)', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'ppp0: mtu 1500 -> exceeds 1492 PPPoE payload; dnsmasq[412]: upstream timeout',
            latencyDelta: '+42 ms',
          },
          {
            id: 'node-ont',
            label: 'Fiber ONT / ISP BRAS',
            layer: 'Access Link',
            role: 'intermediate',
            summary: 'Drops oversized DF frames silently without returning ICMP Fragmentation Needed.',
            telemetry: [{ key: 'Max Frame', value: '1492 B PPPoE', status: 'warn' }],
            codeOrRegisterSnippet: 'ICMP Type 3 Code 4 (Frag Needed) filtered by ISP BRAS',
            latencyDelta: '+120 ms',
          },
          {
            id: 'node-browser',
            label: 'Browser NXDOMAIN Failure',
            layer: 'Application',
            role: 'crash',
            summary: 'DNS queries and TLS ClientHello packets stall; Chrome surfaces DNS_PROBE_FINISHED_NXDOMAIN.',
            telemetry: [
              { key: 'HTTP Probe', value: 'FAILED (WAN LED Amber)', status: 'fail' },
              { key: 'Browser Code', value: 'DNS_PROBE_FINISHED_NXDOMAIN', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'ERR_NAME_NOT_RESOLVED / DNS_PROBE_FINISHED_NXDOMAIN',
            latencyDelta: '+5000 ms',
          },
        ],
        edges: [
          { id: 'ne1', from: 'node-wifi', to: 'node-nat', label: '802.11ax', isCriticalPath: false },
          { id: 'ne2', from: 'node-nat', to: 'node-wan', label: 'Route', isCriticalPath: false },
          { id: 'ne3', from: 'node-wifi', to: 'node-wan', label: 'DNS + 1500B Frame', isCriticalPath: true },
          { id: 'ne4', from: 'node-wan', to: 'node-ont', label: 'PPPoE Oversize Drop', isCriticalPath: true },
          { id: 'ne5', from: 'node-ont', to: 'node-browser', label: 'Timeout / NXDOMAIN', isCriticalPath: true },
        ],
      },
      counterfactuals: [
        {
          id: 'cf-mtu-dns',
          label: 'Clamp WAN MTU=1492 + Set DNS 1.1.1.1 / 8.8.8.8',
          description: 'Fits PPPoE 8-byte header cleanly and bypasses broken ISP DNS resolvers.',
          affectedNodeIds: ['node-wan', 'node-ont', 'node-browser'],
          outcomeStatus: 'recovered',
          simulatedOutcome: 'WAN LED turns solid white in <15s; DNS resolves in 11ms and large TLS handshakes pass with 0% packet loss.',
          impactDelta: 'Packet Loss: 34% -> 0.0% | DNS: 11ms',
        },
        {
          id: 'cf-client-dns',
          label: 'Override DNS on Laptop Only (DoH 1.1.1.1)',
          description: 'Bypass ISP DNS locally without fixing router WAN MTU.',
          affectedNodeIds: ['node-browser'],
          outcomeStatus: 'mitigated',
          simulatedOutcome: 'Domain names resolve on this laptop, but heavy HTTPS uploads and other Wi-Fi devices still stall on 1500B MTU drops.',
          impactDelta: 'Partial fix (1 device only)',
        },
      ],
      timeline: [
        { id: 'nt1', offset: '+0 ms', title: 'Client Sends DNS & TLS Hello', detail: '1500-byte DF packet leaves laptop over Wi-Fi 6E.', severity: 'info', linkedNodeId: 'node-wifi' },
        { id: 'nt2', offset: '+18 ms', title: 'PPPoE Header Adds 8 Bytes', detail: 'Total frame reaches 1508 bytes, exceeding 1500B fiber Ethernet limit.', severity: 'warn', linkedNodeId: 'node-wan' },
        { id: 'nt3', offset: '+42 ms', title: 'ONT Drops Frame & ISP DNS Stalls', detail: 'PMTUD blackhole drops packets silently; WAN LED switches to Amber.', severity: 'critical', linkedNodeId: 'node-ont' },
        { id: 'nt4', offset: '+5000 ms', title: 'Browser Throws NXDOMAIN', detail: 'DNS stub resolver times out and shows DNS_PROBE_FINISHED_NXDOMAIN.', severity: 'critical', linkedNodeId: 'node-browser' },
      ],
      fixTiers: {
        emergency: {
          id: 'emergency',
          title: '60-Second Emergency Unblock',
          subtitle: 'Flush local DNS & switch to Cloudflare/Google DNS immediately',
          estimatedTime: '60 sec',
          riskLevel: 'Low',
          mode: 'cli',
          summary: {
            panic: 'Reset your computer’s internet address cache and point it to Cloudflare (1.1.1.1) so websites open right away.',
            engineer: 'Flush OS DNS cache, verify exact Path MTU ceiling via non-fragmented ICMP sweep, and temporarily pin DNS to 1.1.1.1 / 8.8.8.8.',
            exec: 'Immediate client-side DNS override restores workstation web access while router WAN configuration is updated.',
          },
          commands: [
            {
              label: 'Flush DNS & Probe Exact Path MTU Ceiling (macOS / Linux)',
              shell: 'bash',
              command: `# Test 1492 PPPoE MTU (1492 - 28 ICMP/IP header = 1464 payload)\nping -c 4 -D -s 1464 1.1.1.1\n# Verify Cloudflare DNS resolution directly\ndig @1.1.1.1 google.com +short`,
              rollbackCommand: `# Read-only diagnostic commands; no rollback required`,
            },
            {
              label: 'Windows DNS Flush & Path MTU Sweep',
              shell: 'PowerShell',
              command: `ipconfig /flushdns\nping -f -l 1464 1.1.1.1\nResolve-DnsName google.com -Server 1.1.1.1`,
            },
          ],
          downloadKit: {
            fileName: 'aether9-mtu-dns-probe.sh',
            mimeType: 'text/plain;charset=utf-8',
            description: 'Cross-platform Bash Path MTU discovery & DNS verification probe.',
            content: `#!/usr/bin/env bash\nset -euo pipefail\necho "[1/2] Testing PPPoE Path MTU (1464 payload + 28 header = 1492 MTU)..."\nping -c 3 -M do -s 1464 1.1.1.1 || ping -c 3 -D -s 1464 1.1.1.1\necho "[2/2] Testing DNS via 1.1.1.1 vs local gateway..."\ndig @1.1.1.1 cloudflare.com +time=2 +short\necho "Probe complete."`,
          },
        },
        permanent: {
          id: 'permanent',
          title: 'Permanent Root-Cause Cure',
          subtitle: 'Set Router WAN MTU = 1492 & Static Upstream DNS',
          estimatedTime: '6 min',
          riskLevel: 'Low',
          mode: 'hardware',
          summary: {
            panic: 'Open your router settings page (192.168.1.1), set the Internet MTU number to 1492, and type 1.1.1.1 and 8.8.8.8 into the DNS boxes so every device on Wi-Fi stays fixed.',
            engineer: 'Update Router WAN PPPoE MTU to 1492 (auto-clamps TCP MSS to 1452), disable ISP Auto-DNS, and configure primary 1.1.1.1 / secondary 8.8.8.8 (or DoT) on WAN + DHCP.',
            exec: 'Permanent gateway WAN MTU alignment and redundant public DNS resolver cutover.',
          },
          hardwareGuide: {
            menuTrail: 'http://192.168.1.1 > WAN > Internet Connection > MTU: 1492 > Connect to DNS Server Automatically: No > DNS1: 1.1.1.1 / DNS2: 8.8.8.8 > Apply',
            matrix: [
              { target: 'WAN MTU Setting', signalOrState: '1500 (Default Ethernet)', meaning: 'Exceeds 1492 PPPoE frame cap', action: 'Set MTU = 1492 (or 1480 if VLAN tagged)' },
              { target: 'WAN DNS Server', signalOrState: 'ISP Automatic', meaning: 'ISP resolver returning SERVFAIL/timeout', action: 'Set Manual: 1.1.1.1 and 8.8.8.8' },
              { target: 'ONT Power Sequence', signalOrState: 'WAN LED stays Amber', meaning: 'Stale PPPoE session stuck on ISP BRAS', action: 'Unplug ONT + Router 60s; power ONT first, wait 2m, then Router' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-router-wan-verify.sh',
            mimeType: 'application/x-sh;charset=utf-8',
            description: 'Executable Bash script to verify PPPoE 1492 MTU path and 1.1.1.1/8.8.8.8 DNS resolution.',
            content: `#!/usr/bin/env bash\nset -euo pipefail\necho "[1/3] Sweeping DF-bit Path MTU against 1.1.1.1 (1464B payload = 1492 PPPoE MTU)..."\nfor sz in 1472 1464 1452; do\n  if ping -c 2 -M do -s "$sz" 1.1.1.1 >/dev/null 2>&1 || ping -c 2 -D -s "$sz" 1.1.1.1 >/dev/null 2>&1; then\n    echo "  PASS: payload \${sz}B (MTU $((sz + 28)))"\n  else\n    echo "  FAIL: payload \${sz}B fragmented/dropped"\n  fi\ndone\necho "[2/3] Verifying DNS resolution against Cloudflare (1.1.1.1) and Google (8.8.8.8)..."\ndig @1.1.1.1 cloudflare.com +time=2 +short\ndig @8.8.8.8 google.com +time=2 +short\necho "[3/3] Checking HTTPS TLS handshake (sensitive to MTU blackholes)..."\ncurl -sSI --max-time 5 https://www.cloudflare.com | head -n 1`,
          },
        },
        nuclear: {
          id: 'nuclear',
          title: 'Nuclear Clean Reset / Safe Rollback',
          subtitle: 'Cold ONT + Router Re-Sync & Clean PPPoE Session',
          estimatedTime: '10 min',
          riskLevel: 'Low',
          mode: 'hardware',
          summary: {
            panic: 'Unplug both the fiber box and the router for 2 minutes to force a fresh connection from your internet provider.',
            engineer: 'Force ISP BRAS LCP/IPCP session tear-down via 120s cold power cycle of ONT + Router, verify Cat6 WAN patch cable, and re-authenticate PPPoE.',
            exec: 'Clean ISP session reset to clear upstream BRAS lease or stale ARP bindings.',
          },
          hardwareGuide: {
            menuTrail: 'Unplug Router -> Unplug ONT -> Wait 120s -> Plug ONT (Wait Solid PON LED) -> Plug Router -> Verify Solid White WAN LED',
            matrix: [
              { target: 'Fiber ONT PON LED', signalOrState: 'Red / Flashing LOS', meaning: 'Physical fiber cut or ISP street outage', action: 'Contact ISP support — fault is outside premises' },
              { target: 'WAN Patch Cable', signalOrState: '100Mbps half-duplex or flapping', meaning: 'Damaged RJ45 crimp', action: 'Swap with certified Cat6 patch cable' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-wan-cold-sync.sh',
            mimeType: 'application/x-sh;charset=utf-8',
            description: 'Executable Bash WAN gateway monitor for ONT + Router cold re-sync.',
            content: `#!/usr/bin/env bash\nset -euo pipefail\necho "=== AETHER-9 Cold ONT + Router Re-Sync Monitor ==="\necho "1. Unplug power from Router AND Fiber ONT for 120s (clears ISP BRAS PPPoE session)."\necho "2. Power ONT first until PON LED is solid green, then power Router."\necho "Polling WAN connectivity every 3s until solid recovery..."\nfor i in $(seq 1 40); do\n  if ping -c 1 -W 2 1.1.1.1 >/dev/null 2>&1 && dig @1.1.1.1 cloudflare.com +time=2 +short | grep -q '.'; then\n    echo "  [RECOVERED] WAN + DNS online at poll #$i!"\n    exit 0\n  fi\n  printf '.'\n  sleep 3\ndone\necho ""\necho "WAN still offline after 120s — inspect ONT PON/LOS LED for ISP line fault." >&2\nexit 1`,
          },
        },
      },
      differentialDiagnosis: [
        {
          id: 'net-s1',
          title: 'PPPoE MTU 1500 Blackhole + Unresponsive ISP DNS',
          probability: 82,
          rationale: 'Local Wi-Fi healthy + small pings pass + 1500B DF fails + NXDOMAIN is the exact signature of PPPoE MTU + DNS outage.',
          eliminationTest: 'Run `ping -f -l 1464 1.1.1.1` vs `ping -f -l 1472 1.1.1.1`.',
          ifTrueSignal: '1464 passes with 0% loss while 1472 fails with "Packet needs to be fragmented".',
        },
        {
          id: 'net-s2',
          title: 'Stale ISP DHCP/PPPoE Lease After Upstream Maintenance',
          probability: 12,
          rationale: 'ISP BRAS rollover can leave router holding an orphaned WAN IPv4 lease.',
          eliminationTest: 'Click Release / Renew WAN in Router UI and inspect WAN IP.',
          ifTrueSignal: 'WAN IP stays 0.0.0.0 or 169.254.x.x after renew.',
        },
        {
          id: 'net-s3',
          title: 'Faulty Cat5e/Cat6 Patch Cable Between ONT and Router WAN Port',
          probability: 6,
          rationale: 'Damaged pair drops Ethernet frames under load while keeping physical link alive.',
          eliminationTest: 'Check WAN port negotiated speed and swap patch cable.',
          ifTrueSignal: 'WAN port drops from 1000Mbps Full to 100Mbps or logs CRC errors.',
        },
      ],
      verificationChecklist: [
        {
          id: 'net-v1',
          stepNumber: 1,
          title: 'Confirm Path MTU Ceiling',
          action: 'Run `ping -f -l 1464 1.1.1.1` (Windows) or `ping -D -s 1464 1.1.1.1` (macOS).',
          panicAction: 'Run the quick network check command to verify packet size.',
          successSignal: '4/4 packets reply cleanly with 0% loss.',
        },
        {
          id: 'net-v2',
          stepNumber: 2,
          title: 'Set Router WAN MTU to 1492',
          action: 'In Router UI (192.168.1.1 > WAN), update MTU from 1500 to 1492 and save.',
          panicAction: 'Open your router settings page and change the MTU setting to 1492.',
          successSignal: 'Large HTTPS pages and video calls load without hanging.',
        },
        {
          id: 'net-v3',
          stepNumber: 3,
          title: 'Switch Upstream DNS to 1.1.1.1 & 8.8.8.8',
          action: 'Disable ISP Auto-DNS and set Manual DNS 1.1.1.1 / 8.8.8.8 on WAN.',
          panicAction: 'Switch the router DNS servers to 1.1.1.1 and 8.8.8.8 and save.',
          successSignal: 'Front INTERNET/WAN LED turns from Amber to solid White.',
        },
        {
          id: 'net-v4',
          stepNumber: 4,
          title: 'Verify Browser & Multi-Device Access',
          action: 'Flush client DNS (`ipconfig /flushdns`) and test HTTPS load across phone and laptop.',
          panicAction: 'Reload your browser on both your laptop and phone.',
          successSignal: 'Zero DNS_PROBE_FINISHED_NXDOMAIN errors; DNS lookup < 20ms.',
        },
      ],
      diagnosticProbe: {
        title: 'Dual Path MTU + DNS Resolver Probe',
        tool: 'Terminal / PowerShell',
        command: `nslookup cloudflare.com 1.1.1.1 && ping -c 4 1.1.1.1`,
        beforeSignal: 'DNS request timed out / Fragmentation needed at 1500B',
        afterSignal: 'Resolves in <15ms with 0% packet loss and solid white WAN LED',
      },
      groundedSources: [
        {
          title: 'RFC 4638 — Accommodating a Maximum Transit Unit (MTU) Greater Than 1492 in PPPoE',
          url: 'https://datatracker.ietf.org/doc/html/rfc4638',
          sourceType: 'IETF Standard',
        },
        {
          title: 'Cloudflare 1.1.1.1 — Public DNS Resolver Setup Guide',
          url: 'https://developers.cloudflare.com/1.1.1.1/setup/',
          sourceType: 'Official Vendor Docs',
        },
      ],
      deepVault: {
        rawEvidenceExtract: `Router Status: WAN LED=AMBER | LAN=UP | 5GHz=UP | 6GHz=UP
dnsmasq[412]: nameserver 203.0.113.53 refused/timed out
ping -f -l 1472 1.1.1.1 -> Packet needs to be fragmented but DF set.
ping -f -l 1464 1.1.1.1 -> Reply from 1.1.1.1: bytes=1464 time=12ms TTL=57`,
        evidenceFormat: 'Router Syslog + ICMP Trace',
        systemFingerprint: [
          { label: 'WAN Encapsulation', value: 'PPPoE over Fiber ONT' },
          { label: 'Configured MTU', value: '1500 (8B Over Limit)' },
          { label: 'Client Error', value: 'DNS_PROBE_FINISHED_NXDOMAIN' },
          { label: 'Local Radio State', value: 'Wi-Fi 6E Nominal' },
        ],
        secondaryDamageWarnings: [
          'Corporate VPN tunnels (WireGuard/IPsec) nested inside PPPoE require an even lower VPN MTU (1420 or 1380) to avoid inner fragmentation.',
        ],
        permanentImmunityRule: {
          title: 'Router Dual-Resolver + DNS-over-TLS Guard',
          kind: 'Network Config',
          ruleContent: 'Configure WAN DNS1=1.1.1.1 (Cloudflare) + DNS2=8.8.8.8 (Google) with DNS-over-TLS enabled so single-ISP DNS outages never take down LAN.',
        },
      },
    },
  },

  {
    id: 'car-obd2-p0300',
    shortLabel: 'Car OBD-II Fault',
    tagLine: 'P0300 Random Multiple Cylinder Misfire + rough cold idle',
    domainLabel: 'Automotive / OBD-II',
    rawInputPreview:
      'OBD-II Scanner reports DTC P0300 (Random/Multiple Cylinder Misfire Detected) + Pending P0171 (System Too Lean Bank 1). Rough shaking cold idle for 90 seconds, smooths out at highway RPM. LTFT Bank 1 = +19.5% at idle, drops to +2.3% at 2500 RPM.',
    dossier: {
      caseId: 'CASE-A9-0300',
      title: 'OBD-II P0300 + P0171 — Unmetered Intake Vacuum Leak Driving Cold-Idle Lean Misfire',
      createdAt: '2026-11-29T04:31:00Z',
      status: 'Open',
      isDemo: true,
      demoId: 'car-obd2-p0300',
      domain: 'Automotive / OBD-II',
      stackBadge: 'OBD-II Mode 01/03 · P0300 + P0171 · Bank 1 Fuel Trim',
      severity: 'P1 HIGH',
      confidence: 94,
      estimatedFixTime: '25 min',
      errorDna: {
        dataLossRisk: 0,
        hardwareRisk: 71,
        blastRadius: 68,
        fixComplexity: 46,
      },
      verdict: {
        panic:
          'Extra unmeasured air is leaking into your engine through a cracked hose or intake gasket when idling cold, causing the engine to shake—avoid hard driving if the Check Engine Light starts flashing so you protect the catalytic converter.',
        engineer:
          'Classic vacuum-leak fuel-trim signature: LTFT +19.5% at high-vacuum idle collapsing to +2.3% at 2500 RPM proves unmetered air ingress downstream of the MAF sensor (cracked PCV hose or hardened intake manifold gasket), leaning cylinders past ignition threshold on cold start (P0300 + P0171).',
        exec:
          'Fleet vehicle misfire isolated to an intake vacuum leak rather than ignition coil failure; targeted smoke test and hose/gasket replacement prevents catalytic converter damage and unnecessary parts spend.',
      },
      telemetryRibbon: {
        origin: 'Post-MAF Vacuum Leak (PCV Hose / Intake Gasket)',
        propagation: 'Unmetered Air Ingress -> Bank 1 Lean A/F (+19.5% LTFT)',
        failure: 'ECU DTC P0300 (Multi-Cylinder Misfire) + P0171',
      },
      safetyInterlock: {
        triggered: true,
        hazardCategory: 'Catalytic Converter & Hot Engine Bay',
        warningMessage:
          'If the Check Engine Light FLASHES continuously, unburned fuel is dumping into the exhaust and will rapidly overheat and destroy the catalytic converter. Inspect hoses only with engine cool and clear of moving belts/fans.',
        requiredBackupFirst:
          'Save OBD-II Freeze Frame data before clearing DTCs so your technician retains cold-start fuel trim evidence.',
      },
      expectedReality: {
        title: 'Expected System State',
        summary: 'Sealed intake tract metered 100% by MAF sensor; Short & Long Term Fuel Trims within ±5% at idle and 2500 RPM.',
        technicalProof: 'LTFT Idle: -3% to +4% | LTFT 2500 RPM: ±3% | Misfire Counter: 0',
        metrics: [
          { label: 'Idle LTFT', value: '+1.8 %' },
          { label: '2500 RPM LTFT', value: '+1.2 %' },
          { label: 'Idle Vacuum', value: '19.5 inHg' },
        ],
      },
      actualReality: {
        title: 'Actual Failing State',
        summary: 'High idle vacuum sucks unmetered air through cracked PCV/intake seal; ECU maxes fuel trim (+19.5%) yet still misfires cold.',
        technicalProof: 'DTC P0300 + P0171 | LTFT Idle: +19.5% -> 2500 RPM: +2.3% (Vacuum Leak Signature)',
        metrics: [
          { label: 'Idle LTFT', value: '+19.5 % (LEAN)' },
          { label: '2500 RPM LTFT', value: '+2.3 % (DROPS)' },
          { label: 'Cold Misfires', value: 'Cyl 1,2,3,4 Random' },
        ],
      },
      blastGraph: {
        architectureStyle: 'Air-Fuel-Ignition Engine Control Loop',
        nodes: [
          {
            id: 'car-maf',
            label: 'MAF Sensor & Airbox',
            layer: 'Air Metering',
            role: 'entry',
            summary: 'Measures incoming filtered air accurately (2.4 g/s), unaware of downstream leak.',
            telemetry: [{ key: 'MAF Idle', value: '2.4 g/s (reads low)', status: 'warn' }],
            codeOrRegisterSnippet: 'PID 0x10 MAF = 2.41 g/s (expected ~3.2 g/s @ 750 RPM)',
            latencyDelta: '+0 ms',
          },
          {
            id: 'car-leak',
            label: 'PCV Hose / Intake Gasket',
            layer: 'Intake Manifold',
            role: 'origin',
            summary: 'Cracked rubber PCV elbow or shrunken cold intake gasket admits unmetered air under high idle vacuum.',
            telemetry: [
              { key: 'Idle Vacuum', value: 'High draw sucks air in', status: 'fail' },
              { key: '2500 RPM Delta', value: 'Leak % becomes negligible', status: 'warn' },
            ],
            codeOrRegisterSnippet: 'Unmetered Air Ingress -> Actual AFR 16.8:1 vs Commanded 14.7:1',
            latencyDelta: '+15 ms',
          },
          {
            id: 'car-coils',
            label: 'Ignition Coils & Plugs',
            layer: 'Secondary Ignition',
            role: 'noise',
            summary: 'All 4 coils fire normally; lean mixture simply fails to sustain flame front.',
            telemetry: [{ key: 'Coil Dwell', value: '2.8 ms Nominal', status: 'ok' }],
            codeOrRegisterSnippet: 'Note: Random ALL-cylinder misfire rules out single bad coil pack.',
            latencyDelta: '+25 ms',
          },
          {
            id: 'car-o2',
            label: 'Upstream O2 / ECU Fuel Trim',
            layer: 'Closed-Loop Feedback',
            role: 'intermediate',
            summary: 'Upstream A/F sensor detects excess oxygen and drives LTFT to +19.5% trying to compensate.',
            telemetry: [
              { key: 'PID 0x07 LTFT1', value: '+19.5% (Limit +25%)', status: 'fail' },
              { key: 'Pending Code', value: 'P0171 System Too Lean', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'ECU Closed-Loop Correction: STFT +8.4% + LTFT +19.5% = +27.9% Total Trim',
            latencyDelta: '+180 ms',
          },
          {
            id: 'car-ecu',
            label: 'Crankshaft Sensor -> P0300',
            layer: 'ECU Misfire Monitor',
            role: 'crash',
            summary: 'Crankshaft angular velocity dips across multiple cylinders; ECU trips MIL with P0300.',
            telemetry: [
              { key: 'Stored DTC', value: 'P0300 Random Misfire', status: 'fail' },
              { key: 'Idle State', value: 'Rough Cold Shake', status: 'fail' },
            ],
            codeOrRegisterSnippet: 'Mode 03 DTC: P0300 (Confirmed), P0171 (Pending)',
            latencyDelta: '+900 ms',
          },
        ],
        edges: [
          { id: 'ce1', from: 'car-maf', to: 'car-leak', label: 'Metered Air', isCriticalPath: true },
          { id: 'ce2', from: 'car-leak', to: 'car-coils', label: 'Lean Charge', isCriticalPath: false },
          { id: 'ce3', from: 'car-coils', to: 'car-o2', label: 'Exhaust O2', isCriticalPath: false },
          { id: 'ce4', from: 'car-leak', to: 'car-o2', label: 'Unmetered O2 Spike', isCriticalPath: true },
          { id: 'ce5', from: 'car-o2', to: 'car-ecu', label: 'Lean Misfire -> P0300', isCriticalPath: true },
        ],
      },
      counterfactuals: [
        {
          id: 'cf-seal-pcv',
          label: 'Replace Cracked PCV Hose / Intake Gasket',
          description: 'Seals unmetered air leak downstream of MAF sensor.',
          affectedNodeIds: ['car-leak', 'car-o2', 'car-ecu'],
          outcomeStatus: 'recovered',
          simulatedOutcome: 'Idle STFT immediately plunges toward -15% as ECU strips excess fuel, settling to ±2% total trim with zero cold misfires.',
          impactDelta: 'Idle LTFT: +19.5% -> +1.9% | Misfires: 0',
        },
        {
          id: 'cf-swap-plugs',
          label: 'Replace Spark Plugs Only (Do Not Fix Leak)',
          description: 'Common misdiagnosis that ignores the +19.5% lean fuel trim.',
          affectedNodeIds: ['car-ecu'],
          outcomeStatus: 'mitigated',
          simulatedOutcome: 'Slightly reduces cold misfire count for 1–2 weeks, but P0171 and P0300 inevitably return because the vacuum leak remains.',
          impactDelta: 'Temporary mask only (root leak unfixed)',
        },
      ],
      timeline: [
        { id: 'ct1', offset: '+0 s', title: 'Cold Start Crank', detail: 'Hardened rubber PCV hose/intake gasket shrinks in cold ambient temps.', severity: 'info', linkedNodeId: 'car-leak' },
        { id: 'ct2', offset: '+18 s', title: 'Closed-Loop O2 Active', detail: 'Upstream O2 sensor reads lean exhaust and pushes STFT/LTFT up sharply.', severity: 'warn', linkedNodeId: 'car-o2' },
        { id: 'ct3', offset: '+45 s', title: 'Random Cylinders Misfire', detail: 'Rough shaking idle triggers Crankshaft Position sensor misfire flags.', severity: 'critical', linkedNodeId: 'car-ecu' },
        { id: 'ct4', offset: '+180 s', title: 'Engine Warms & Smooths', detail: 'Thermal expansion partially closes gasket gap and highway throttle masks leak ratio.', severity: 'info', linkedNodeId: 'car-leak' },
      ],
      fixTiers: {
        emergency: {
          id: 'emergency',
          title: '60-Second Emergency Unblock',
          subtitle: 'Visual & Audible Vacuum Hose Inspection + Freeze Frame Save',
          estimatedTime: '5 min',
          riskLevel: 'Low',
          mode: 'hardware',
          summary: {
            panic: 'Pop the hood while listening for a sharp hissing sound near the rubber intake hoses, check that the air intake boot and oil dipstick/cap are tightly seated, and do not drive hard if the Check Engine Light blinks.',
            engineer: 'Inspect accordion air-intake boot downstream of MAF, PCV valve grommet/hose, brake booster vacuum line, and oil cap/dipstick seal while monitoring live OBD-II STFTPID 0x06.',
            exec: 'Rapid under-hood inspection and freeze-frame capture to prevent catalytic converter risk prior to shop repair.',
          },
          hardwareGuide: {
            menuTrail: 'OBD-II Live Data > Select PID 06 (STFT B1), PID 07 (LTFT B1), PID 10 (MAF) > Inspect Post-MAF Hoses',
            matrix: [
              { target: 'Intake Accordion Boot', signalOrState: 'Split in underside ribs', meaning: 'Direct unmetered air bypass behind MAF', action: 'Flex boot gently by hand to spot hidden hairline cracks' },
              { target: 'PCV Valve & Elbow Hose', signalOrState: 'Soft/collapsed or audible hiss', meaning: 'Classic vacuum leak causing idle LTFT > +15%', action: 'Pinch PCV hose briefly; if STFT drops sharply, hose/valve is leaking' },
              { target: 'Oil Cap / Dipstick O-Ring', signalOrState: 'Loose or missing O-ring', meaning: 'Crankcase vacuum leak routed via PCV', action: 'Reseat tightly and re-check STFT' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-obd2-p0300-fueltrim.py',
            mimeType: 'text/x-python;charset=utf-8',
            description: 'Executable Python OBD-II ELM327 live STFT/LTFT idle-vs-2500RPM vacuum leak analyzer.',
            content: `#!/usr/bin/env python3\nimport sys\ntry:\n    import obd\nexcept ImportError:\n    print("Install python-OBD first: pip install obd")\n    sys.exit(1)\n\nconn = obd.OBD()\nif not conn.is_connected():\n    print("No ELM327 OBD-II adapter detected. Plug in USB/BT adapter with ignition ON.")\n    sys.exit(2)\n\nrpm = conn.query(obd.commands.RPM).value\nstft = conn.query(obd.commands.SHORT_FUEL_TRIM_1).value\nltft = conn.query(obd.commands.LONG_FUEL_TRIM_1).value\nmaf = conn.query(obd.commands.MAF).value\nprint(f"RPM={rpm} | STFT_B1={stft} | LTFT_B1={ltft} | MAF={maf}")\nprint("RULE: High positive LTFT at idle (>+15%) that drops near 0% at 2500 RPM confirms a post-MAF vacuum leak.")`,
          },
        },
        permanent: {
          id: 'permanent',
          title: 'Permanent Root-Cause Cure',
          subtitle: '1-PSI Intake Smoke Test + OEM Hose/Gasket Replacement',
          estimatedTime: '25 min',
          riskLevel: 'Low',
          mode: 'hardware',
          summary: {
            panic: 'Have a low-pressure smoke test run on the air intake to pinpoint the exact leak, replace the cracked rubber hose or gasket, and clear the code.',
            engineer: 'Pressurize intake tract downstream of air filter to 1.5 PSI via smoke machine, replace leaking PCV hose/valve or intake manifold plenum gasket with OEM Viton seal, clear DTCs, and confirm cold-start fuel trims settle within ±5%.',
            exec: 'Pinpoint smoke-test verification and OEM seal replacement permanently eliminates P0300/P0171.',
          },
          hardwareGuide: {
            menuTrail: 'Engine OFF & Cool -> Plug Air Filter Outlet -> Inject 1.5 PSI Smoke -> Replace Leaking Seal -> Clear DTCs -> Cold-Idle Verify',
            matrix: [
              { target: 'Smoke Plume at Intake Runners', signalOrState: 'White smoke seeping along head seam', meaning: 'Shrunken rubber intake manifold gaskets (classic cold-only misfire)', action: 'Replace full intake manifold gasket set & torque to factory spec' },
              { target: 'Smoke Plume at PCV Hose', signalOrState: 'Smoke at elbow crack', meaning: 'Heat-cycled PCV breather hose failure', action: 'Replace OEM PCV hose & PCV valve together' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-obd2-postrepair-verify.py',
            mimeType: 'text/x-python;charset=utf-8',
            description: 'Executable Python OBD-II post-repair DTC clear & cold-idle fuel-trim verification script.',
            content: `#!/usr/bin/env python3\nimport sys\ntry:\n    import obd\nexcept ImportError:\n    print("Install python-OBD first: pip install obd")\n    sys.exit(1)\n\nconn = obd.OBD()\nif not conn.is_connected():\n    print("Connect ELM327 adapter with engine idling after intake seal replacement.")\n    sys.exit(2)\n\ndtcs = conn.query(obd.commands.GET_DTC).value\nstft = conn.query(obd.commands.SHORT_FUEL_TRIM_1).value\nltft = conn.query(obd.commands.LONG_FUEL_TRIM_1).value\nprint(f"Active DTCs: {dtcs}")\nprint(f"Post-Repair Fuel Trims -> STFT: {stft} | LTFT: {ltft}")\nprint("Expected healthy idle combined trim: within -5% to +5% with zero P0300/P0171 recurrence.")`,
          },
        },
        nuclear: {
          id: 'nuclear',
          title: 'Nuclear Clean Reset / Safe Rollback',
          subtitle: 'Secondary Fuel Pressure & Compression Exclusion Test',
          estimatedTime: '45 min',
          riskLevel: 'Medium',
          mode: 'hardware',
          summary: {
            panic: 'If the smoke test finds zero air leaks, test the fuel pump pressure and clean the mass airflow sensor next before replacing any expensive parts.',
            engineer: 'If smoke test is 100% tight, clean MAF hot-wire element with dedicated MAF cleaner, measure fuel rail pressure at idle/WOT, and run relative compression test.',
            exec: 'Full fuel/air/compression exclusion matrix if intake tract tests hermetically sealed.',
          },
          hardwareGuide: {
            menuTrail: 'Verify Zero Smoke Leak -> Clean MAF Sensor -> Check Fuel Rail PSI -> Inspect Mode 06 Per-Cylinder Misfire Counts',
            matrix: [
              { target: 'Fuel Rail Pressure', signalOrState: 'Below OEM PSI spec under load', meaning: 'Weak fuel pump or clogged filter', action: 'Verify fuel pressure regulator & pump draw' },
              { target: 'MAF Sensor Element', signalOrState: 'Oil film contamination', meaning: 'Under-reports airflow at idle', action: 'Spray strictly with dedicated CRC MAF cleaner (never brake cleaner)' },
            ],
          },
          downloadKit: {
            fileName: 'aether9-obd2-fuel-maf-audit.py',
            mimeType: 'text/x-python;charset=utf-8',
            description: 'Executable Python OBD-II escalation script auditing MAF g/s, Fuel Rail Pressure, and O2 voltage.',
            content: `#!/usr/bin/env python3\nimport sys\ntry:\n    import obd\nexcept ImportError:\n    print("Install python-OBD first: pip install obd")\n    sys.exit(1)\n\nconn = obd.OBD()\nif not conn.is_connected():\n    print("Connect ELM327 OBD-II interface to run MAF + Fuel Rail Pressure audit.")\n    sys.exit(2)\n\nfor cmd in (obd.commands.MAF, obd.commands.FUEL_PRESSURE, obd.commands.FUEL_RAIL_PRESSURE_DIRECT, obd.commands.O2_B1S1):\n    resp = conn.query(cmd)\n    print(f"{cmd.name}: {resp.value}")\nprint("Escalation: If smoke test = 0 leaks, clean MAF with dedicated MAF cleaner and check fuel rail PSI under load.")`,
          },
        },
      },
      differentialDiagnosis: [
        {
          id: 'car-s1',
          title: 'Post-MAF Vacuum Leak (PCV Hose or Cold Intake Manifold Gasket)',
          probability: 78,
          rationale: 'LTFT +19.5% at idle collapsing to +2.3% at 2500 RPM + cold-only rough idle is textbook vacuum leak physics.',
          eliminationTest: 'Perform 1.5 PSI intake smoke test or watch STFT while pinching PCV/purge hoses.',
          ifTrueSignal: 'Visible smoke escapes hose/gasket or STFT drops sharply toward 0%.',
        },
        {
          id: 'car-s2',
          title: 'Stuck-Open EVAP Purge Solenoid Valve',
          probability: 15,
          rationale: 'A stuck-open purge solenoid acts identically to a vacuum leak at idle and often causes hard starts after refueling.',
          eliminationTest: 'Disconnect and cap the EVAP purge vacuum hose at the intake manifold.',
          ifTrueSignal: 'STFT immediately drops by >10% and idle smooths out.',
        },
        {
          id: 'car-s3',
          title: 'Contaminated MAF Sensor or Weak Fuel Pump Pressure',
          probability: 7,
          rationale: 'Under-reported airflow or low rail pressure leans all cylinders simultaneously, though usually worsens at 2500+ RPM.',
          eliminationTest: 'Verify LTFT at steady 2500 RPM and check fuel rail PSI.',
          ifTrueSignal: 'LTFT climbs higher (> +15%) under load instead of dropping.',
        },
      ],
      verificationChecklist: [
        {
          id: 'car-v1',
          stepNumber: 1,
          title: 'Confirm MIL Is Solid (Not Flashing)',
          action: 'Check instrument cluster MIL state before idling or driving to protect catalytic converter.',
          panicAction: 'Check if the Check Engine Light is steady or blinking—if blinking, shut the engine off and tow instead of driving.',
          successSignal: 'Check Engine Light is steady (or engine is parked safely for inspection).',
        },
        {
          id: 'car-v2',
          stepNumber: 2,
          title: 'Verify Fuel Trim RPM Drop Test',
          action: 'Hold 2500 RPM in Park for 20s and confirm Bank 1 Combined Fuel Trim drops from ~+20% down below +5%.',
          panicAction: 'Check live scanner numbers at idle vs revving gently to 2500 RPM to confirm it is an air leak.',
          successSignal: 'Combined trim falls sharply at 2500 RPM, confirming vacuum leak with 95%+ certainty.',
        },
        {
          id: 'car-v3',
          stepNumber: 3,
          title: 'Pinpoint & Seal Intake / PCV Leak',
          action: 'Run 1.5 PSI smoke test (or inspect intake boot, PCV hose, and EVAP purge valve) and replace damaged seal.',
          panicAction: 'Locate the leaking rubber hose or gasket and replace it with the exact matching part.',
          successSignal: 'Intake tract holds 1.5 PSI smoke with zero escaping plumes.',
        },
        {
          id: 'car-v4',
          stepNumber: 4,
          title: 'Clear DTCs & Confirm Cold-Idle Fuel Trim',
          action: 'Clear codes via OBD-II Mode 04 and monitor next morning cold start STFT/LTFT + Mode 06 misfire counters.',
          panicAction: 'Clear the trouble codes and verify the car starts smoothly the next cold morning with no light returning.',
          successSignal: 'Idle combined fuel trim within ±5%, 0 misfires, and P0300/P0171 stay cleared.',
        },
      ],
      diagnosticProbe: {
        title: 'OBD-II Mode 01 Fuel Trim & Mode 06 Misfire Check',
        tool: 'OBD-II Scanner / ELM327',
        command: `Mode 01 PIDs: 0x06 (STFT B1), 0x07 (LTFT B1), 0x10 (MAF g/s) @ Idle vs 2500 RPM`,
        beforeSignal: 'Idle LTFT +19.5% -> 2500 RPM +2.3% | Random misfires on cold start',
        afterSignal: 'Idle Combined Trim -3% to +4% | Mode 06 Misfire Counts = 0',
      },
      groundedSources: [
        {
          title: 'SAE J2012 — OBD-II Diagnostic Trouble Code P0300 / P0171 Definitions',
          url: 'https://www.obd-codes.com/p0300',
          sourceType: 'Automotive Standard',
        },
        {
          title: 'OBD-Codes Technical Reference — P0171 System Too Lean (Bank 1) Fuel Trim Diagnosis',
          url: 'https://www.obd-codes.com/p0171',
          sourceType: 'Diagnostic Reference',
        },
      ],
      deepVault: {
        rawEvidenceExtract: `OBD-II Scan Summary:
Confirmed DTC: P0300 (Random/Multiple Cylinder Misfire Detected)
Pending DTC:   P0171 (System Too Lean Bank 1)
Freeze Frame @ 740 RPM, ECT 38°C, Load 26%:
  STFT Bank 1: +8.6%
  LTFT Bank 1: +19.5%
Live Comparison @ 2500 RPM No-Load:
  STFT Bank 1: -0.8%
  LTFT Bank 1: +2.3%`,
        evidenceFormat: 'OBD-II Freeze Frame + Live PIDs',
        systemFingerprint: [
          { label: 'Primary DTC', value: 'P0300 (Multi-Cylinder Misfire)' },
          { label: 'Companion DTC', value: 'P0171 (Lean Bank 1)' },
          { label: 'Idle Total Fuel Trim', value: '+28.1% (Critical Lean)' },
          { label: '2500 RPM Total Trim', value: '+1.5% (Vacuum Leak Proof)' },
        ],
        secondaryDamageWarnings: [
          'Prolonged driving with active misfires superheats catalytic converter monolith substrate (>900°C), causing costly P0420 failure.',
        ],
        permanentImmunityRule: {
          title: 'Annual Rubber Intake & PCV Inspection Schedule',
          kind: 'Preventive Maintenance',
          ruleContent: 'Inspect rubber PCV breather hoses, intake accordion boots, and check idle LTFT (< ±6%) during every 15,000-mile service.',
        },
      },
    },
  },
];
