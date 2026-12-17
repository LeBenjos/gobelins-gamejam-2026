export const IconId = {
    BUTTON_A: 'BUTTON_A',
    BUTTON_X: 'BUTTON_X',
    CELL_EMPTY: 'CELL_EMPTY',
    CELL_FILL: 'CELL_FILL',
    CELL_FILL_DYING: 'CELL_FILL_DYING',
} as const;

export type IconId = (typeof IconId)[keyof typeof IconId];
