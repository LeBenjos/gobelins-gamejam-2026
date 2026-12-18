export const ControlId = {
    CONTINUE: 'CONTINUE',
    SKIP: 'SKIP',
} as const;

export type ControlId = (typeof ControlId)[keyof typeof ControlId];
