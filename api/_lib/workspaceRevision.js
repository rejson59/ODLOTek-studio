/** Atomowy zapis: inna karta nie może nadpisać zmiany między odczytem a zapisem. */
export async function saveWorkspaceRow(rest, existing, row) {
  const { data } = existing
    ? await rest(
        `odlotek_workspace?id=eq.${row.id}&revision=eq.${Number(existing.revision || 0)}`,
        {
          method: 'PATCH',
          prefer: 'return=representation',
          body: row,
        },
      )
    : await rest('odlotek_workspace?on_conflict=id', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates,return=representation',
        body: row,
      });
  return Array.isArray(data) && data.length === 1;
}
