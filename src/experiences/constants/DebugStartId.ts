export const DebugStartId = {
    LIGHTHOUSE: 'LIGHTHOUSE',
    KRAKEN: 'KRAKEN',
} as const;

export type DebugStartId = (typeof DebugStartId)[keyof typeof DebugStartId];
