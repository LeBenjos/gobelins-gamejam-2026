export const VideoId = {
    JOYSTICK_LEFT_RIGHT: 'JOYSTICK_LEFT_RIGHT',
    JOYSTICK_UP_DOWN: 'JOYSTICK_UP_DOWN',
    CRANK_ROTATION: 'CRANK_ROTATION',
    CRANK_TILT: 'CRANK_TILT',
    CUTSCENE_INTRO: 'CUTSCENE_INTRO',
    CUTSCENE_OUTRO: 'CUTSCENE_OUTRO',
} as const;

export type VideoId = (typeof VideoId)[keyof typeof VideoId];
