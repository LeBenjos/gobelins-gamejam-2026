export const ThreeCameraType = {
    PERSPECTIVE: 'PERSPECTIVE',
    ORTHOGRAPHIC: 'ORTHOGRAPHIC',
} as const;

export type ThreeCameraType = (typeof ThreeCameraType)[keyof typeof ThreeCameraType];
