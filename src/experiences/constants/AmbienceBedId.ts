export const AmbienceBedId = {
    SEA: 'SEA',
    WIND: 'WIND',
    WATER_RUSH: 'WATER_RUSH',
} as const;

export type AmbienceBedId = (typeof AmbienceBedId)[keyof typeof AmbienceBedId];
