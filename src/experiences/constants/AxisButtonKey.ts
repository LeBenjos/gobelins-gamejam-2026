export const AxisButtonKey = {
    A: 'a',
    X: 'x',
    I: 'i',
    S: 's',
    W: 'w',
} as const;

export type AxisButtonKey = (typeof AxisButtonKey)[keyof typeof AxisButtonKey];
