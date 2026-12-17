import { FACILITY_MAP } from "./facility.js";
import { SCHOOL_MAP } from "./school.js";
export const MAP_REGISTRY = [FACILITY_MAP, SCHOOL_MAP];
export const DEFAULT_MAP_ID = FACILITY_MAP.id;
export function getMapById(id) {
    const found = MAP_REGISTRY.find((m) => m.id === id);
    return found ?? FACILITY_MAP;
}
//# sourceMappingURL=index.js.map