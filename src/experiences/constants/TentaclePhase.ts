export const TentaclePhase = {
    IDLE: 'IDLE',
    RISE: 'RISE',
    REAR: 'REAR',
    SLAM: 'SLAM',
    DIVE: 'DIVE',
    SINK: 'SINK',
    WRAP: 'WRAP',
} as const;

export type TentaclePhase = (typeof TentaclePhase)[keyof typeof TentaclePhase];
