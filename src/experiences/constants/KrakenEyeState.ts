export const KrakenEyeState = {
    CLOSED: 'CLOSED',
    WARNING: 'WARNING',
    OPEN: 'OPEN',
} as const;

export type KrakenEyeState = (typeof KrakenEyeState)[keyof typeof KrakenEyeState];
