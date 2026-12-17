export const HIGH_SCORE_STORAGE_KEY = 'dead_protocol_highscores_v1';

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
  private cache: Record<string, MapHighScore> = {};

  constructor(storage?: StorageLike | null) {
    this.storage = storage === undefined ? resolveBrowserStorage() : storage;
    this.load();
  }

  private load(): void {
    this.cache = {};
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(HIGH_SCORE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<HighScoreStorePayload>;
      if (!parsed || parsed.version !== 1 || !parsed.maps || typeof parsed.maps !== 'object') {
        return;
      }
      for (const [mapId, entry] of Object.entries(parsed.maps)) {
        const clean = sanitizeScore(entry);
        if (clean) {
          this.cache[mapId] = clean;
        }
      }
    } catch {
      // Safe fallback to empty in-memory cache if storage is corrupted or blocked
      this.cache = {};
    }
  }

  private persist(): void {
    if (!this.storage) return;
    const payload: HighScoreStorePayload = {
      version: 1,
      maps: this.cache,
    };
    try {
      this.storage.setItem(HIGH_SCORE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / private browsing errors safely
    }
  }

  get(mapId: string): MapHighScore | null {
    const existing = this.cache[mapId];
    return existing ? { ...existing } : null;
  }

  recordRun(mapId: string, run: RunSummaryInput): RecordUpdateResult {
    const round = Math.max(0, Math.floor(run.round));
    const kills = Math.max(0, Math.floor(run.kills));
    const points = Math.max(0, Math.floor(run.points));

    const prev = this.cache[mapId];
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
      this.cache[mapId] = next;
      this.persist();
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
