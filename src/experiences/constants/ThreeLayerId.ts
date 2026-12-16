export const ThreeLayerId = {
    SOFT: 1,
} as const;

export type ThreeLayerId = (typeof ThreeLayerId)[keyof typeof ThreeLayerId];
