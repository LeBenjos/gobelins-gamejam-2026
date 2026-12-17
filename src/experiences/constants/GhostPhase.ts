export const GhostPhase = {
    IDLE: 'IDLE',
    HUNT: 'HUNT',
    VANISH: 'VANISH',
} as const;

export type GhostPhase = (typeof GhostPhase)[keyof typeof GhostPhase];
