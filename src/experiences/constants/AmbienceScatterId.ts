export const AmbienceScatterId = {
    HULL_CREAKS: 'HULL_CREAKS',
    BUOY_BELL: 'BUOY_BELL',
} as const;

export type AmbienceScatterId = (typeof AmbienceScatterId)[keyof typeof AmbienceScatterId];
