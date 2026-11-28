type Identified = { id: string; isSeed?: boolean };
type SeedState<T> = { records: T[]; deletedSeedIds: string[] };

function readState<T extends Identified>(storage: Storage, key: string): SeedState<T> {
  const raw = storage.getItem(key);
  if (!raw) return { records: [], deletedSeedIds: [] };
  const value: unknown = JSON.parse(raw);
  if (Array.isArray(value)) return { records: value as T[], deletedSeedIds: [] };
  if (value && typeof value === 'object' && 'records' in value && Array.isArray(value.records) &&
      'deletedSeedIds' in value && Array.isArray(value.deletedSeedIds) && value.deletedSeedIds.every(id => typeof id === 'string')) {
    return { records: value.records as T[], deletedSeedIds: value.deletedSeedIds };
  }
  throw new Error('Deal storage is invalid. The saved data has not been changed.');
}

export function readSeededDeals<T extends Identified>(storage: Storage, key: string, seeds: readonly T[]): T[] {
  const { records, deletedSeedIds } = readState<T>(storage, key);
  const present = new Set(records.map(record => record.id));
  const deleted = new Set(deletedSeedIds);
  return [...records, ...seeds.filter(seed => !present.has(seed.id) && !deleted.has(seed.id))];
}

export function writeSeededDeals<T extends Identified>(storage: Storage, key: string, seeds: readonly T[], records: T[]): void {
  const previous = readState<T>(storage, key);
  const persistedIds = new Set(previous.records.map(record => record.id));
  const seedById = new Map(seeds.map(seed => [seed.id, seed]));
  const ids = new Set(records.map(record => record.id));
  const deletedSeedIds = [...new Set([...previous.deletedSeedIds, ...seeds.filter(seed => !ids.has(seed.id)).map(seed => seed.id)])];
  const overrides = records.filter(record => {
    const seed = seedById.get(record.id);
    return persistedIds.has(record.id) || !seed || JSON.stringify(record) !== JSON.stringify(seed);
  });
  storage.setItem(key, JSON.stringify({ records: overrides, deletedSeedIds }));
}
