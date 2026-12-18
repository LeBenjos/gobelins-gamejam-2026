export const GameState = {
    MENU: 'MENU',
    TUTORIAL: 'TUTORIAL',
    CALIBRATION: 'CALIBRATION',
    INTRO: 'INTRO',
    SAILING: 'SAILING',
    ARRIVAL: 'ARRIVAL',
    REPAIR: 'REPAIR',
    OUTRO: 'OUTRO',
    GAME_OVER: 'GAME_OVER',
} as const;

export type GameState = (typeof GameState)[keyof typeof GameState];
