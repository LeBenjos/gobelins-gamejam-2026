export const GameState = {
    MENU: 'MENU',
    TUTORIAL: 'TUTORIAL',
    CALIBRATION: 'CALIBRATION',
    READY: 'READY',
    INTRO: 'INTRO',
    SAILING: 'SAILING',
    REPAIR: 'REPAIR',
    OUTRO: 'OUTRO',
    GAME_OVER: 'GAME_OVER',
} as const;

export type GameState = (typeof GameState)[keyof typeof GameState];
