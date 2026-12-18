export const TentacleStrike = {
    BOAT: 'BOAT',
    WRAP: 'WRAP',
} as const;

export type TentacleStrike = (typeof TentacleStrike)[keyof typeof TentacleStrike];
