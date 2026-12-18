export const KrakenPhase = {
    DORMANT: 'DORMANT',
    TENTACLES: 'TENTACLES',
    WATCH: 'WATCH',
} as const;

export type KrakenPhase = (typeof KrakenPhase)[keyof typeof KrakenPhase];
