export const TornadoPhase = {
    IDLE: 'IDLE',
    ROAM: 'ROAM',
    VANISH: 'VANISH',
} as const;

export type TornadoPhase = (typeof TornadoPhase)[keyof typeof TornadoPhase];
