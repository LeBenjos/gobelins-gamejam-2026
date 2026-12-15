export const MusicId = {
    MUSIC_TEMPLATE_SAILING: 'MUSIC_TEMPLATE_SAILING',
    MUSIC_TEMPLATE_REPAIR: 'MUSIC_TEMPLATE_REPAIR',
} as const;

export type MusicId = (typeof MusicId)[keyof typeof MusicId];
