import { HARDWARE_INFRA_DEMOS, type DemoPreset } from './demosHardwareInfra';
import { SOFTWARE_CLOUD_DEMOS } from './demosSoftwareCloud';

export type { DemoPreset };

/**
 * 8 Cross-Domain Live Demos ordered cleanly to match the exact requested lineup:
 * 1. Windows 11 BSOD
 * 2. Motherboard No-POST
 * 3. Spring Boot Prod Outage
 * 4. Android Native Crash
 * 5. Wi-Fi / Router Meltdown
 * 6. Kubernetes Cascade
 * 7. Next.js Hydration + API 502
 * 8. Car OBD-II Fault
 */
export const LIVE_DEMOS: DemoPreset[] = [
  HARDWARE_INFRA_DEMOS[0], // Windows 11 BSOD
  HARDWARE_INFRA_DEMOS[1], // Motherboard No-POST
  SOFTWARE_CLOUD_DEMOS[0], // Spring Boot Prod Outage
  SOFTWARE_CLOUD_DEMOS[1], // Android Native Crash
  HARDWARE_INFRA_DEMOS[2], // Wi-Fi / Router Meltdown
  SOFTWARE_CLOUD_DEMOS[2], // Kubernetes Cascade
  SOFTWARE_CLOUD_DEMOS[3], // Next.js Hydration + API 502
  HARDWARE_INFRA_DEMOS[3], // Car OBD-II Fault
];

export function getDemoById(id: string): DemoPreset | undefined {
  return LIVE_DEMOS.find((d) => d.id === id);
}
