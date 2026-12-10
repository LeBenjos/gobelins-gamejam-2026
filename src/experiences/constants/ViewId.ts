const ThreeViewId = {
    THREE_LOADER: 'THREE_LOADER',
    THREE_WORLD_1: 'THREE_WORLD_1',
    THREE_WORLD_2: 'THREE_WORLD_2',
} as const;

const HTMLViewId = {
    HTML_LOADER: 'HTML_LOADER',
    HTML_WORLD_MENU: 'HTML_WORLD_MENU',
    HTML_WORLD_1: 'HTML_WORLD_1',
    HTML_WORLD_2: 'HTML_WORLD_2',
} as const;

export const ViewId = {
    ...ThreeViewId,
    ...HTMLViewId,
} as const;

export type ThreeViewId = (typeof ThreeViewId)[keyof typeof ThreeViewId];
export type HTMLViewId = (typeof HTMLViewId)[keyof typeof HTMLViewId];
