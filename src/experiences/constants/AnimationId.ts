export const AnimationId = {
    NONE: 'None',
} as const;

export type AnimationId = (typeof AnimationId)[keyof typeof AnimationId];
