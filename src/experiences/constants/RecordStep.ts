export const RecordStep = {
    ASKING: 'ASKING',
    NAMING: 'NAMING',
    SAVING: 'SAVING',
    SAVED: 'SAVED',
    FAILED: 'FAILED',
    SKIPPED: 'SKIPPED',
} as const;

export type RecordStep = (typeof RecordStep)[keyof typeof RecordStep];
