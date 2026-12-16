export const AssetId = {
    THREE_HDR_TEMPLATE: 'THREE_HDR_TEMPLATE',
    THREE_GLTF_BOAT: 'THREE_GLTF_BOAT',
    THREE_GLTF_LIGHTHOUSE: 'THREE_GLTF_LIGHTHOUSE',
    THREE_GLTF_ROCKS: 'THREE_GLTF_ROCKS',
} as const;

export type AssetId = (typeof AssetId)[keyof typeof AssetId];
