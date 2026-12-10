export const AssetType = {
    TEXTURE: 'TEXTURE',
    HDR: 'HDR',
    GLTF: 'GLTF',
    FONT: 'FONT',
} as const;

export type AssetType = (typeof AssetType)[keyof typeof AssetType];
