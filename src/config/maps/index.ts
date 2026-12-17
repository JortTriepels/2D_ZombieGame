import type { MapDefinition } from '../../types/map.ts';
import { FACILITY_MAP } from './facility.ts';
import { SCHOOL_MAP } from './school.ts';

export const MAP_REGISTRY: readonly MapDefinition[] = [FACILITY_MAP, SCHOOL_MAP];

export const DEFAULT_MAP_ID = FACILITY_MAP.id;

export function getMapById(id: string): MapDefinition {
  const found = MAP_REGISTRY.find((m) => m.id === id);
  return found ?? FACILITY_MAP;
}
