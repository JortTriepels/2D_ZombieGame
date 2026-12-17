import { describe, expect, it } from 'vitest';
import {
  HIGH_SCORE_STORAGE_KEY,
  HighScoreStore,
  type StorageLike,
} from '../src/storage/HighScoreStore.ts';

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('HighScoreStore persistence', () => {
  it('saves and reloads per-map records independently with accurate NEW RECORD flags', () => {
    const storage = new MemoryStorage();
    const store = new HighScoreStore(storage);

    expect(store.get('facility')).toBeNull();
    expect(store.get('school')).toBeNull();

    // First run on Sector 9 sets all 3 records
    const first = store.recordRun('facility', { round: 6, kills: 74, points: 11250 });
    expect(first.anyNewRecord).toBe(true);
    expect(first.isNewBestRound).toBe(true);
    expect(first.isNewBestKills).toBe(true);
    expect(first.isNewBestPoints).toBe(true);

    // Second run beats only points -> only isNewBestPoints should be true
    const second = store.recordRun('facility', { round: 4, kills: 50, points: 14800 });
    expect(second.isNewBestRound).toBe(false);
    expect(second.isNewBestKills).toBe(false);
    expect(second.isNewBestPoints).toBe(true);
    expect(second.record.bestRound).toBe(6);
    expect(second.record.bestKills).toBe(74);
    expect(second.record.bestPoints).toBe(14800);

    // School map remains independent
    expect(store.get('school')).toBeNull();
    const schoolRun = store.recordRun('school', { round: 11, kills: 180, points: 29400 });
    expect(schoolRun.anyNewRecord).toBe(true);

    // Reload from same storage into a fresh instance
    const reloaded = new HighScoreStore(storage);
    expect(reloaded.get('facility')?.bestRound).toBe(6);
    expect(reloaded.get('facility')?.bestPoints).toBe(14800);
    expect(reloaded.get('school')?.bestRound).toBe(11);
    expect(reloaded.get('school')?.bestKills).toBe(180);
  });

  it('falls back safely when localStorage contains corrupted JSON or throws errors', () => {
    const corruptStorage = new MemoryStorage();
    corruptStorage.setItem(HIGH_SCORE_STORAGE_KEY, '{not valid json!!!');
    const store1 = new HighScoreStore(corruptStorage);
    expect(store1.get('facility')).toBeNull();
    const res = store1.recordRun('facility', { round: 3, kills: 20, points: 2500 });
    expect(res.record.bestRound).toBe(3);

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError: storage disabled');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const store2 = new HighScoreStore(throwingStorage);
    expect(store2.get('school')).toBeNull();
    const memRes = store2.recordRun('school', { round: 5, kills: 40, points: 6000 });
    expect(memRes.record.bestRound).toBe(5);
    expect(store2.get('school')?.bestRound).toBe(5);
  });
});
