export const DebugSectionId = {
    MENU: 'MENU',
    INTRO: 'INTRO',
    CALIBRATION: 'CALIBRATION',
    SEA: 'SEA',
    ROCKS: 'ROCKS',
    FOG: 'FOG',
    TYPHOON: 'TYPHOON',
    GHOSTS: 'GHOSTS',
    SHIPWRECK: 'SHIPWRECK',
    ARRIVAL: 'ARRIVAL',
    OUTRO: 'OUTRO',
    REPAIR: 'REPAIR',
    KRAKEN: 'KRAKEN',
} as const;

export type DebugSectionId = (typeof DebugSectionId)[keyof typeof DebugSectionId];
