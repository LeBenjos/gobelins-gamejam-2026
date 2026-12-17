export const AmbienceBedId = {
    WAVES: 'WAVES',
    RAIN: 'RAIN',
} as const;

export type AmbienceBedId = (typeof AmbienceBedId)[keyof typeof AmbienceBedId];
