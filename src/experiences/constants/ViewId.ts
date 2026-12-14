const ThreeViewId = {
    THREE_LOADER: 'THREE_LOADER',
    THREE_GAME: 'THREE_GAME',
    THREE_INPUTS: 'THREE_INPUTS',
} as const;

const HTMLViewId = {
    HTML_LOADER: 'HTML_LOADER',
    HTML_INPUTS: 'HTML_INPUTS',
} as const;

export const ViewId = {
    ...ThreeViewId,
    ...HTMLViewId,
} as const;

export type ThreeViewId = (typeof ThreeViewId)[keyof typeof ThreeViewId];
export type HTMLViewId = (typeof HTMLViewId)[keyof typeof HTMLViewId];
