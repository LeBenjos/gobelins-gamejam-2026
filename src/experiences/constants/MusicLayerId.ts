export const MusicLayerId = {
    MUSIC_LAYER_TEMPLATE_SAILING_PULSE: 'MUSIC_LAYER_TEMPLATE_SAILING_PULSE',
    MUSIC_LAYER_TEMPLATE_SAILING_TENSION: 'MUSIC_LAYER_TEMPLATE_SAILING_TENSION',
} as const;

export type MusicLayerId = (typeof MusicLayerId)[keyof typeof MusicLayerId];
