export const HIGH_SCORE_STORAGE_KEY = 'dead_protocol_highscores_v1';
export const COOP_HIGH_SCORE_STORAGE_KEY = 'dead_protocol_coop_highscores_v1';

export interface MapHighScore {
  bestRound: number;
  bestKills: number;
  bestPoints: number;
  updatedAt: number;
}

export interface HighScoreStorePayload {
  version: 1;
  maps: Record<string, MapHighScore>;
}

export interface RunSummaryInput {
  round: number;
  kills: number;
  points: number;
}

export interface RecordUpdateResult {
  record: MapHighScore;
  isNewBestRound: boolean;
  isNewBestKills: boolean;
  isNewBestPoints: boolean;
  anyNewRecord: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function resolveBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeScore(raw: unknown): MapHighScore | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const bestRound = Number(obj.bestRound);
  const bestKills = Number(obj.bestKills);
  const bestPoints = Number(obj.bestPoints);
  const updatedAt = Number(obj.updatedAt);

  if (
    !Number.isFinite(bestRound) ||
    bestRound < 0 ||
    !Number.isFinite(bestKills) ||
    bestKills < 0 ||
    !Number.isFinite(bestPoints) ||
    bestPoints < 0
  ) {
    return null;
  }

  return {
    bestRound: Math.floor(bestRound),
    bestKills: Math.floor(bestKills),
    bestPoints: Math.floor(bestPoints),
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
  };
}

export class HighScoreStore {
  private storage: StorageLike | null;
  private soloCache: Record<string, MapHighScore> = {};
  private coopCache: Record<string, MapHighScore> = {};

  constructor(storage?: StorageLike | null) {
    this.storage = storage === undefined ? resolveBrowserStorage() : storage;
    this.soloCache = this.loadBucket(HIGH_SCORE_STORAGE_KEY);
    this.coopCache = this.loadBucket(COOP_HIGH_SCORE_STORAGE_KEY);
  }

  private loadBucket(key: string): Record<string, MapHighScore> {
    const out: Record<string, MapHighScore> = {};
    if (!this.storage) return out;
    try {
      const raw = this.storage.getItem(key);
      if (!raw) return out;
      const parsed = JSON.parse(raw) as Partial<HighScoreStorePayload>;
      if (!parsed || parsed.version !== 1 || !parsed.maps || typeof parsed.maps !== 'object') {
        return out;
      }
      for (const [mapId, entry] of Object.entries(parsed.maps)) {
        const clean = sanitizeScore(entry);
        if (clean) out[mapId] = clean;
      }
    } catch {
      return {};
    }
    return out;
  }

  private persistBucket(key: string, cache: Record<string, MapHighScore>): void {
    if (!this.storage) return;
    const payload: HighScoreStorePayload = { version: 1, maps: cache };
    try {
      this.storage.setItem(key, JSON.stringify(payload));
    } catch {
      // Ignore quota / private browsing errors safely
    }
  }

  get(mapId: string, mode: 'solo' | 'coop' = 'solo'): MapHighScore | null {
    const bucket = mode === 'coop' ? this.coopCache : this.soloCache;
    const existing = bucket[mapId];
    return existing ? { ...existing } : null;
  }

  recordRun(
    mapId: string,
    run: RunSummaryInput,
    mode: 'solo' | 'coop' = 'solo'
  ): RecordUpdateResult {
    const bucket = mode === 'coop' ? this.coopCache : this.soloCache;
    const key = mode === 'coop' ? COOP_HIGH_SCORE_STORAGE_KEY : HIGH_SCORE_STORAGE_KEY;

    const round = Math.max(0, Math.floor(run.round));
    const kills = Math.max(0, Math.floor(run.kills));
    const points = Math.max(0, Math.floor(run.points));

    const prev = bucket[mapId];
    const isNewBestRound = !prev || round > prev.bestRound;
    const isNewBestKills = !prev || kills > prev.bestKills;
    const isNewBestPoints = !prev || points > prev.bestPoints;
    const anyNewRecord = isNewBestRound || isNewBestKills || isNewBestPoints;

    const next: MapHighScore = {
      bestRound: prev ? Math.max(prev.bestRound, round) : round,
      bestKills: prev ? Math.max(prev.bestKills, kills) : kills,
      bestPoints: prev ? Math.max(prev.bestPoints, points) : points,
      updatedAt: anyNewRecord ? Date.now() : (prev?.updatedAt ?? Date.now()),
    };

    if (anyNewRecord) {
      bucket[mapId] = next;
      this.persistBucket(key, bucket);
    }

    return {
      record: { ...next },
      isNewBestRound,
      isNewBestKills,
      isNewBestPoints,
      anyNewRecord,
    };
  }
}
