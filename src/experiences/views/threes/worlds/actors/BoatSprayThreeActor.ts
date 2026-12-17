import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import TickerManager from '@/managers/TickerManager';
import SprayThreeMaterial, { type SprayThreeMaterialParameters } from '@/materials/threes/sprays/SprayThreeMaterial';
import BoatModel from '@/models/BoatModel';
import type FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import type Waves from '@/tools/Waves';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { MathUtils, Sprite, Vector3 } from 'three';
import type { FolderApi } from 'tweakpane';

interface BoatSprayParams {
    fullSpeed: number;
    lift: number;
    jitter: number;
    minSize: number;
    maxSize: number;
    bowRate: number;
    bowOffset: number;
    bowSideOffset: number;
    bowVelocityShare: number;
    bowOutwardSpeed: number;
    bowOutwardRatio: number;
    bowUpSpeed: number;
    sternRate: number;
    sternOffset: number;
    sternHalfWidth: number;
    sternVelocityShare: number;
    sternSpreadSpeed: number;
    sternUpSpeed: number;
    splashCount: number;
    splashHalfWidth: number;
    splashSpreadSpeed: number;
    splashUpSpeed: number;
    splashMinSize: number;
    splashMaxSize: number;
}

export default class BoatSprayThreeActor extends ThreeActorBase {
    private static readonly _COUNT: number = 1024;
    private static readonly _DEFAULT_MATERIAL_PARAMETERS: SprayThreeMaterialParameters = {
        opacity: 0.85,
        lifetime: 0.7,
        drag: 2,
        gravity: 9.8,
    };
    private static readonly _DEFAULT_PARAMS: BoatSprayParams = {
        fullSpeed: 6.5,
        lift: 0.05,
        jitter: 0.6,
        minSize: 0.012,
        maxSize: 0.04,
        bowRate: 640,
        bowOffset: 1.1,
        bowSideOffset: 0.36,
        bowVelocityShare: 0.25,
        bowOutwardSpeed: 0.6,
        bowOutwardRatio: 0.25,
        bowUpSpeed: 1.6,
        sternRate: 240,
        sternOffset: 1.45,
        sternHalfWidth: 0.35,
        sternVelocityShare: 0.4,
        sternSpreadSpeed: 0.8,
        sternUpSpeed: 1.4,
        splashCount: 260,
        splashHalfWidth: 0.6,
        splashSpreadSpeed: 1.6,
        splashUpSpeed: 3,
        splashMinSize: 0.03,
        splashMaxSize: 0.07,
    };

    private readonly _waves: Waves;
    private readonly _params: BoatSprayParams = { ...BoatSprayThreeActor._DEFAULT_PARAMS };
    private readonly _material: SprayThreeMaterial;
    private readonly _sprite: Sprite;
    private readonly _origin = new Vector3();
    private readonly _velocity = new Vector3();
    private _bowPending = 0;
    private _sternPending = 0;
    private _bowSide = 1;
    private _forwardX = 0;
    private _forwardZ = 1;

    constructor(waves: Waves, foam: FoamThreeShader) {
        super();
        this._waves = waves;
        this._material = this._generateMaterial(foam);
        this._sprite = this._generateSprite();
    }

    private _generateMaterial(foam: FoamThreeShader): SprayThreeMaterial {
        return new SprayThreeMaterial(
            BoatSprayThreeActor._COUNT,
            BoatSprayThreeActor._DEFAULT_MATERIAL_PARAMETERS,
            foam.getColorNode()
        );
    }

    private _generateSprite(): Sprite {
        const sprite = new Sprite(this._material);
        sprite.count = 0;
        sprite.frustumCulled = false;
        this.add(sprite);
        return sprite;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._clear();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        BoatModel.onReset.add(this._onBoatReset);
        BoatModel.onSnap.add(this._onBoatSnap);
    }

    private _removeCallbacks(): void {
        BoatModel.onReset.remove(this._onBoatReset);
        BoatModel.onSnap.remove(this._onBoatSnap);
    }

    private readonly _onBoatReset = (): void => {
        this._clear();
    };

    private readonly _onBoatSnap = (): void => {
        this._splash();
    };

    private _clear(): void {
        this._material.clear();
        this._bowPending = 0;
        this._sternPending = 0;
        this._sprite.count = 0;
    }

    private _emitDrops(dt: number): void {
        const { fullSpeed, bowRate, sternRate } = this._params;
        const strength = MathUtils.clamp(BoatModel.speed / fullSpeed, 0, 1);
        this._forwardX = Math.sin(BoatModel.heading);
        this._forwardZ = Math.cos(BoatModel.heading);
        this._bowPending += bowRate * strength * dt;
        this._sternPending += sternRate * strength * dt;
        while (this._bowPending >= 1) {
            this._bowPending -= 1;
            this._emitBowDrop();
        }
        while (this._sternPending >= 1) {
            this._sternPending -= 1;
            this._emitSternDrop();
        }
    }

    private _emitBowDrop(): void {
        const { bowOffset, bowSideOffset, bowVelocityShare, bowOutwardSpeed, bowOutwardRatio, bowUpSpeed } =
            this._params;
        this._bowSide = -this._bowSide;
        const outward = (bowOutwardSpeed + BoatModel.speed * bowOutwardRatio) * this._getJitter();
        this._emitDrop(
            bowOffset,
            bowSideOffset * this._bowSide,
            BoatModel.speed * bowVelocityShare,
            outward * this._bowSide,
            bowUpSpeed * this._getJitter(),
            this._getDropSize()
        );
    }

    private _emitSternDrop(): void {
        const { sternOffset, sternHalfWidth, sternVelocityShare, sternSpreadSpeed, sternUpSpeed } = this._params;
        const across = Math.random() * 2 - 1;
        this._emitDrop(
            -sternOffset,
            across * sternHalfWidth,
            BoatModel.speed * sternVelocityShare,
            across * sternSpreadSpeed * this._getJitter(),
            sternUpSpeed * this._getJitter(),
            this._getDropSize()
        );
    }

    private _splash(): void {
        const { splashCount, splashHalfWidth, splashSpreadSpeed, splashUpSpeed, splashMinSize, splashMaxSize } =
            this._params;
        this._forwardX = Math.sin(BoatModel.heading);
        this._forwardZ = Math.cos(BoatModel.heading);
        for (let index = 0; index < splashCount; index++) {
            const across = Math.random() * 2 - 1;
            this._emitDrop(
                BoatModel.breakOffset,
                across * splashHalfWidth,
                MathUtils.randFloatSpread(splashSpreadSpeed),
                across * splashSpreadSpeed * this._getJitter(),
                splashUpSpeed * this._getJitter(),
                MathUtils.randFloat(splashMinSize, splashMaxSize)
            );
        }
        this._sprite.count = BoatSprayThreeActor._COUNT;
    }

    private _emitDrop(
        along: number,
        across: number,
        forwardSpeed: number,
        sideSpeed: number,
        upSpeed: number,
        size: number
    ): void {
        const { lift } = this._params;
        const x = BoatModel.x + this._forwardX * along + this._forwardZ * across;
        const z = BoatModel.z + this._forwardZ * along - this._forwardX * across;
        this._origin.set(x, this._waves.getHeightAt(x, z, TickerManager.elapsedTime) + lift, z);
        this._velocity.set(
            this._forwardX * forwardSpeed + this._forwardZ * sideSpeed,
            upSpeed,
            this._forwardZ * forwardSpeed - this._forwardX * sideSpeed
        );
        this._material.emit(this._origin, this._velocity, size);
    }

    private _getJitter(): number {
        return 1 + this._params.jitter * Math.random();
    }

    private _getDropSize(): number {
        return MathUtils.randFloat(this._params.minSize, this._params.maxSize);
    }

    public override update(dt: number): void {
        super.update(dt);
        this._material.update(dt);
        this._emitDrops(dt);
        this._sprite.count = this._material.isActive ? BoatSprayThreeActor._COUNT : 0;
    }

    public override dispose(): void {
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const sprayFolder = folder.addFolder({ title: 'Boat Spray', expanded: false });
        super.setupDebug(sprayFolder);
        this._setupSprayDebug(DebugManager.getSectionFolder(DebugSectionId.SEA, 'Spray'));
        this._setupSplashDebug(DebugManager.getSectionFolder(DebugSectionId.SHIPWRECK, 'Debris and dust'));
    }

    private _setupSprayDebug(folder: FolderApi): void {
        this._material.setupDebug(folder, 'Spray material');
        const sizeFolder = folder.addFolder({ title: 'Drops', expanded: false });
        sizeFolder.addBinding(this._params, 'minSize', { min: 0.005, max: 0.2, step: 0.001 });
        sizeFolder.addBinding(this._params, 'maxSize', { min: 0.005, max: 0.2, step: 0.001 });
        const detailsFolder = sizeFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'fullSpeed', { min: 0.5, max: 20, step: 0.1 });
        detailsFolder.addBinding(this._params, 'lift', { min: -0.5, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'jitter', { min: 0, max: 1, step: 0.01 });
        const bowFolder = folder.addFolder({ title: 'Bow spray', expanded: false });
        bowFolder.addBinding(this._params, 'bowRate', { label: 'rate', min: 0, max: 1000, step: 1 });
        bowFolder.addBinding(this._params, 'bowOutwardSpeed', { label: 'outwardSpeed', min: 0, max: 6, step: 0.05 });
        bowFolder.addBinding(this._params, 'bowUpSpeed', { label: 'upSpeed', min: 0, max: 6, step: 0.05 });
        const bowDetailsFolder = bowFolder.addFolder({ title: 'Details', expanded: false });
        bowDetailsFolder.addBinding(this._params, 'bowOffset', { label: 'offset', min: 0, max: 2, step: 0.01 });
        bowDetailsFolder.addBinding(this._params, 'bowSideOffset', { label: 'sideOffset', min: 0, max: 1, step: 0.01 });
        bowDetailsFolder.addBinding(this._params, 'bowVelocityShare', {
            label: 'velocityShare',
            min: 0,
            max: 1.2,
            step: 0.01,
        });
        bowDetailsFolder.addBinding(this._params, 'bowOutwardRatio', {
            label: 'outwardRatio',
            min: 0,
            max: 1,
            step: 0.01,
        });
        const sternFolder = folder.addFolder({ title: 'Stern spray', expanded: false });
        sternFolder.addBinding(this._params, 'sternRate', { label: 'rate', min: 0, max: 1000, step: 1 });
        sternFolder.addBinding(this._params, 'sternSpreadSpeed', {
            label: 'spreadSpeed',
            min: 0,
            max: 4,
            step: 0.05,
        });
        sternFolder.addBinding(this._params, 'sternUpSpeed', { label: 'upSpeed', min: 0, max: 6, step: 0.05 });
        const sternDetailsFolder = sternFolder.addFolder({ title: 'Details', expanded: false });
        sternDetailsFolder.addBinding(this._params, 'sternOffset', { label: 'offset', min: 0, max: 3, step: 0.01 });
        sternDetailsFolder.addBinding(this._params, 'sternHalfWidth', {
            label: 'halfWidth',
            min: 0,
            max: 1,
            step: 0.01,
        });
        sternDetailsFolder.addBinding(this._params, 'sternVelocityShare', {
            label: 'velocityShare',
            min: 0,
            max: 1.2,
            step: 0.01,
        });
    }

    private _setupSplashDebug(folder: FolderApi): void {
        const splashFolder = folder.addFolder({ title: 'Splash when the hull snaps', expanded: false });
        splashFolder.addBinding(this._params, 'splashCount', { label: 'count', min: 0, max: 800, step: 1 });
        splashFolder.addBinding(this._params, 'splashHalfWidth', { label: 'halfWidth', min: 0, max: 2, step: 0.01 });
        splashFolder.addBinding(this._params, 'splashSpreadSpeed', {
            label: 'spreadSpeed',
            min: 0,
            max: 6,
            step: 0.05,
        });
        splashFolder.addBinding(this._params, 'splashUpSpeed', { label: 'upSpeed', min: 0, max: 10, step: 0.05 });
        splashFolder.addBinding(this._params, 'splashMinSize', { label: 'minSize', min: 0.005, max: 0.3, step: 0.001 });
        splashFolder.addBinding(this._params, 'splashMaxSize', { label: 'maxSize', min: 0.005, max: 0.3, step: 0.001 });
    }
}
