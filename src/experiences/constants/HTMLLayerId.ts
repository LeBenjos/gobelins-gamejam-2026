export const HTMLLayerId = {
    UI_1: 'UI_1',
    UI_2: 'UI_2',
    UI_3: 'UI_3',
    UI_4: 'UI_4',
    UI_5: 'UI_5',
    UI_6: 'UI_6',
    UI_7: 'UI_7',
    UI_8: 'UI_8',
    UI_9: 'UI_9',
    UI_10: 'UI_10',
    LOADER: 'LOADER',
} as const;

export type HTMLLayerId = (typeof HTMLLayerId)[keyof typeof HTMLLayerId];
