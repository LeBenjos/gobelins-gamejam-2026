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
    OUTRO: 'OUTRO',
    REPAIR: 'REPAIR',
} as const;

export type DebugSectionId = (typeof DebugSectionId)[keyof typeof DebugSectionId];
