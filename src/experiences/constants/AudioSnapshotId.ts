export const AudioSnapshotId = {
    DEFAULT: 'DEFAULT',
    LAMP_OFF: 'LAMP_OFF',
    GAME_OVER: 'GAME_OVER',
    CUTSCENE: 'CUTSCENE',
    KRAKEN_WATCH: 'KRAKEN_WATCH',
} as const;

export type AudioSnapshotId = (typeof AudioSnapshotId)[keyof typeof AudioSnapshotId];
