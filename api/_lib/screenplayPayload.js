/** Wspólna walidacja danych z API i lokalnej kopii odzyskiwania. */
export function cleanScreenplay(payload) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    typeof payload.title !== 'string' ||
    payload.title.length > 160 ||
    typeof payload.notes !== 'string' ||
    payload.notes.length > 12000 ||
    !['9:16', '16:9'].includes(payload.aspectRatio) ||
    !Array.isArray(payload.scenes) ||
    payload.scenes.length > 100
  )
    return null;
  const ids = new Set();
  for (const scene of payload.scenes) {
    if (
      !scene ||
      typeof scene.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(scene.id) ||
      ids.has(scene.id) ||
      ['action', 'dialogue', 'speaker', 'notes'].some(
        (key) => typeof scene[key] !== 'string' || scene[key].length > 5000,
      )
    )
      return null;
    ids.add(scene.id);
  }
  return {
    title: payload.title,
    notes: payload.notes,
    aspectRatio: payload.aspectRatio,
    scenes: payload.scenes.map(({ id, action, dialogue, speaker, notes }) => ({
      id,
      action,
      dialogue,
      speaker,
      notes,
    })),
  };
}
