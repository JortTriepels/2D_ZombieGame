import { describe, expect, it } from 'vitest';
import {
  HIGH_SCORE_STORAGE_KEY,
  HighScoreStore,
  type StorageLike,
} from '../src/client/storage/HighScoreStore.ts';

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
  it('saves and reloads per-map Solo & Co-op records independently with accurate NEW RECORD flags', () => {
    const storage = new MemoryStorage();
    const store = new HighScoreStore(storage);

    expect(store.get('facility', 'solo')).toBeNull();
    expect(store.get('facility', 'coop')).toBeNull();

    const first = store.recordRun('facility', { round: 6, kills: 74, points: 11250 }, 'solo');
    expect(first.anyNewRecord).toBe(true);

    const second = store.recordRun('facility', { round: 4, kills: 50, points: 14800 }, 'solo');
    expect(second.isNewBestRound).toBe(false);
    expect(second.isNewBestKills).toBe(false);
    expect(second.isNewBestPoints).toBe(true);
    expect(second.record.bestRound).toBe(6);
    expect(second.record.bestPoints).toBe(14800);

    // Co-op record on same map does not overwrite Solo record!
    const coopRes = store.recordRun('facility', { round: 14, kills: 220, points: 36000 }, 'coop');
    expect(coopRes.anyNewRecord).toBe(true);
    expect(store.get('facility', 'solo')?.bestRound).toBe(6);
    expect(store.get('facility', 'coop')?.bestRound).toBe(14);

    const reloaded = new HighScoreStore(storage);
    expect(reloaded.get('facility', 'solo')?.bestPoints).toBe(14800);
    expect(reloaded.get('facility', 'coop')?.bestRound).toBe(14);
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
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const store2 = new HighScoreStore(throwingStorage);
    expect(store2.get('school')).toBeNull();
    const memRes = store2.recordRun('school', { round: 5, kills: 40, points: 6000 });
    expect(memRes.record.bestRound).toBe(5);
  });
});
