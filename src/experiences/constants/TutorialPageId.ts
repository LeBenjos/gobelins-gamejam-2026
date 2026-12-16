export const TutorialPageId = {
    PITCH: 'PITCH',
    SCOUT: 'SCOUT',
    CAPTAIN: 'CAPTAIN',
} as const;

export type TutorialPageId = (typeof TutorialPageId)[keyof typeof TutorialPageId];
