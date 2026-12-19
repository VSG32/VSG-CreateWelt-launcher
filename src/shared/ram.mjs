export const RAM_MIN_MB = 1024;
export const RAM_MAX_MB = 16384;
export const RAM_AUTO_MAX_MB = 12288;

export function clampRamMb(value, min = RAM_MIN_MB, max = RAM_MAX_MB) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function autoRamMb(totalRamMb) {
  const total = Number(totalRamMb) > 0 ? Number(totalRamMb) : 16384;
  return clampRamMb(Math.min(RAM_AUTO_MAX_MB, Math.floor(total * 0.6)));
}

export function effectiveRamMb(memory, totalRamMb) {
  if (memory && memory.auto) return autoRamMb(totalRamMb);
  return clampRamMb(memory?.ramMb ?? RAM_MIN_MB);
}

export function memoryPatch({ auto, ramMb, totalRamMb }) {
  if (auto) {
    return { memory: { auto: true, ramMb: autoRamMb(totalRamMb) } };
  }
  return { memory: { auto: false, ramMb: clampRamMb(ramMb) } };
}
