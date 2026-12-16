export const GameState = {
    MENU: 'MENU',
    CALIBRATION: 'CALIBRATION',
    TUTORIAL: 'TUTORIAL',
    INTRO: 'INTRO',
    SAILING: 'SAILING',
    REPAIR: 'REPAIR',
    OUTRO: 'OUTRO',
    GAME_OVER: 'GAME_OVER',
} as const;

export type GameState = (typeof GameState)[keyof typeof GameState];
