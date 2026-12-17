export const GameOverTextId = {
    LAST_PASSAGE: 'LAST_PASSAGE',
    DARK_LIGHTHOUSE: 'DARK_LIGHTHOUSE',
    KEPT_BY_THE_SEA: 'KEPT_BY_THE_SEA',
    STORM_WON: 'STORM_WON',
} as const;

export type GameOverTextId = (typeof GameOverTextId)[keyof typeof GameOverTextId];
