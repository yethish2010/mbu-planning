/** Load unrelated lookups independently: one failure must not discard others. */
export async function loadIndependentLookups(
  paths: string[],
  fetchLookup: (path: string) => Promise<unknown>,
  onValue: (path: string, value: any[]) => void,
) {
  const results = await Promise.all(paths.map(async path => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const value = await fetchLookup(path);
        if (!Array.isArray(value)) throw new Error('Unexpected lookup response');
        onValue(path, value);
        return { path, value, error: false };
      } catch (error: any) {
        if (attempt === 1 || (error?.status >= 400 && error.status < 500 && error.status !== 429)) {
          return { path, value: null, error: true };
        }
      }
    }
    return { path, value: null, error: true };
  }));
  return results;
}
