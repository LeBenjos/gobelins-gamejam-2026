export const TutorialPageId = {
    PITCH: 'PITCH',
    SETUP: 'SETUP',
    SCOUT: 'SCOUT',
    CAPTAIN: 'CAPTAIN',
    TOOLS: 'TOOLS',
} as const;

export type TutorialPageId = (typeof TutorialPageId)[keyof typeof TutorialPageId];
