const ThreeViewId = {
    THREE_LOADER: 'THREE_LOADER',
    THREE_GAME: 'THREE_GAME',
    THREE_INPUTS: 'THREE_INPUTS',
} as const;

const HTMLViewId = {
    HTML_LOADER: 'HTML_LOADER',
    HTML_INPUTS: 'HTML_INPUTS',
    HTML_MENU: 'HTML_MENU',
    HTML_CALIBRATION: 'HTML_CALIBRATION',
    HTML_PITCH: 'HTML_PITCH',
    HTML_TUTORIAL_SETUP: 'HTML_TUTORIAL_SETUP',
    HTML_TUTORIAL_SCOUT: 'HTML_TUTORIAL_SCOUT',
    HTML_TUTORIAL_CAPTAIN: 'HTML_TUTORIAL_CAPTAIN',
    HTML_TUTORIAL_TOOLS: 'HTML_TUTORIAL_TOOLS',
    HTML_HUD: 'HTML_HUD',
    HTML_REPAIR: 'HTML_REPAIR',
    HTML_GAME_OVER: 'HTML_GAME_OVER',
    HTML_ZONE_MAP: 'HTML_ZONE_MAP',
    HTML_LED_STRIPS: 'HTML_LED_STRIPS',
} as const;

export const ViewId = {
    ...ThreeViewId,
    ...HTMLViewId,
} as const;

export type ThreeViewId = (typeof ThreeViewId)[keyof typeof ThreeViewId];
export type HTMLViewId = (typeof HTMLViewId)[keyof typeof HTMLViewId];
