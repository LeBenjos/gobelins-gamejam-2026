import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import HullModel from '@/models/HullModel';
import type { BufferGeometry, Mesh } from 'three';

export default class HullDamageThreeBehavior extends ThreeBehaviorBase<Mesh> {
    private readonly _geometries: readonly BufferGeometry[];

    constructor(target: Mesh, geometries: readonly BufferGeometry[]) {
        super(target);
        this._geometries = geometries;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._showDamage(0);
    }

    private _showDamage(level: number): void {
        const geometry = this._geometries[Math.min(level, this._geometries.length - 1)];
        if (!geometry) throw new Error('[HullDamageThreeBehavior]: no geometry to show');
        this._target.geometry = geometry;
    }

    public override update(): void {
        const lostPoints = HullModel.maxPoints - HullModel.points;
        this._showDamage(Math.floor((lostPoints * this._geometries.length) / HullModel.maxPoints));
    }
}
