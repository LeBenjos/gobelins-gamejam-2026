export const ZoneId = {
    NEUTRAL: 'NEUTRAL',
    FOG: 'FOG',
    TYPHOON: 'TYPHOON',
    GHOSTS: 'GHOSTS',
    ROCKS: 'ROCKS',
    KRAKEN: 'KRAKEN',
} as const;

export type ZoneId = (typeof ZoneId)[keyof typeof ZoneId];
