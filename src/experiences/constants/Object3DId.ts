export const Object3DId = {
    NONE: 'None',
    BOAT: 'Bateau',
    BOAT_DAMAGED: 'BateauAbime',
    BOAT_BROKEN: 'BateauCasse',
    BOAT_DAMAGED_DEBRIS: 'EclatsAbime',
    BOAT_BROKEN_DEBRIS: 'EclatsCasse',
    BOAT_LAMP: 'Lampe',
    BOAT_LAMP_GLASS: 'Verre',
    BOAT_WATER_MASK: 'WaterMask',
    LIGHTHOUSE_TOWER: 'Phare',
    LIGHTHOUSE_ROCK: 'Rocher',
    LIGHTHOUSE_PROJECTOR: 'Projecteur',
} as const;

export type Object3DId = (typeof Object3DId)[keyof typeof Object3DId];
