export const DebugSectionId = {
    MENU: 'MENU',
    CALIBRATION: 'CALIBRATION',
    SEA: 'SEA',
    ROCKS: 'ROCKS',
    FOG: 'FOG',
    TYPHOON: 'TYPHOON',
    GHOSTS: 'GHOSTS',
    SHIPWRECK: 'SHIPWRECK',
    ARRIVAL: 'ARRIVAL',
    REPAIR: 'REPAIR',
} as const;

export type DebugSectionId = (typeof DebugSectionId)[keyof typeof DebugSectionId];
