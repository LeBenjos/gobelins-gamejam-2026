export const SoundId = {
    TEMPLATE: 'TEMPLATE',
    AMBIENCE_SEA: 'AMBIENCE_SEA',
    AMBIENCE_WIND: 'AMBIENCE_WIND',
    AMBIENCE_WATER_RUSH: 'AMBIENCE_WATER_RUSH',
    CREAK_1: 'CREAK_1',
    CREAK_2: 'CREAK_2',
    BUOY_BELL: 'BUOY_BELL',
    LIGHTHOUSE_BEACON: 'LIGHTHOUSE_BEACON',
} as const;

export type SoundId = (typeof SoundId)[keyof typeof SoundId];
