export const AssetId = {
    THREE_HDR_TEMPLATE: 'THREE_HDR_TEMPLATE',
} as const;

export type AssetId = (typeof AssetId)[keyof typeof AssetId];
