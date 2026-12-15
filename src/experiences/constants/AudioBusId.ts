export const AudioBusId = {
    MUSIC: 'MUSIC',
    AMBIENCE: 'AMBIENCE',
    SFX: 'SFX',
    UI: 'UI',
} as const;

export type AudioBusId = (typeof AudioBusId)[keyof typeof AudioBusId];
