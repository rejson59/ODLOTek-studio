/** Select a contiguous set of scenes and the part actually read, without touching other scenes. */
export function narrationRange<T>(scenes: readonly T[], start: number, end: number): T[] {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end >= scenes.length) return [];
  return scenes.slice(start, end + 1);
}

export function spokenScenes<T>(selected: readonly T[], lastSpoken: number): T[] {
  return narrationRange(selected, 0, lastSpoken);
}
