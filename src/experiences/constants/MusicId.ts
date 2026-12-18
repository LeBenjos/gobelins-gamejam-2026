export const MusicId = {
    MUSIC_TEMPLATE_SAILING: 'MUSIC_TEMPLATE_SAILING',
    MUSIC_TEMPLATE_REPAIR: 'MUSIC_TEMPLATE_REPAIR',
    MUSIC_STRINGS: 'MUSIC_STRINGS',
    MUSIC_SAILING: 'MUSIC_SAILING',
} as const;

export type MusicId = (typeof MusicId)[keyof typeof MusicId];
