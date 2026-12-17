export const AmbienceScatterId = {
    WHALES: 'WHALES',
} as const;

export type AmbienceScatterId = (typeof AmbienceScatterId)[keyof typeof AmbienceScatterId];
