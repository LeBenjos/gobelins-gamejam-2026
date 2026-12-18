import { DebugSectionId } from '@/constants/DebugSectionId';
import { TentaclePhase } from '@/constants/TentaclePhase';
import DebugManager from '@/managers/DebugManager';
import TickerManager from '@/managers/TickerManager';
import SprayThreeMaterial, { type SprayThreeMaterialParameters } from '@/materials/threes/sprays/SprayThreeMaterial';
import StormModel from '@/models/StormModel';
import TentaclesModel, { type Tentacle } from '@/models/TentaclesModel';
import type FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import type Waves from '@/tools/Waves';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { MathUtils, Sprite, Vector3 } from 'three';
import { uniform } from 'three/tsl';
import type { UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface TentacleSprayParams {
    emergeCount: number;
    emergeUpSpeed: number;
    emergeSpreadSpeed: number;
    streamRate: number;
    streamSpeed: number;
    slamCount: number;
    slamAlongStart: number;
    slamUpSpeed: number;
    slamSpreadSpeed: number;
    diveRate: number;
    diveUpSpeed: number;
    diveSpreadSpeed: number;
    halfWidth: number;
    jitter: number;
    minSize: number;
    maxSize: number;
    glow: number;
    flashGlow: number;
}

export default class TentacleSprayThreeActor extends ThreeActorBase {
    private static readonly _COUNT: number = 2048;
    private static readonly _TIP_WIDTH_SHARE: number = 0.3;
    private static readonly _DEFAULT_MATERIAL_PARAMETERS: SprayThreeMaterialParameters = {
        opacity: 0.8,
        lifetime: 1.5,
        drag: 1,
        gravity: 9.8,
    };
    private static readonly _DEFAULT_PARAMS: TentacleSprayParams = {
        emergeCount: 260,
        emergeUpSpeed: 6,
        emergeSpreadSpeed: 2.5,
        streamRate: 90,
        streamSpeed: 0.8,
        slamCount: 700,
        slamAlongStart: 0.65,
        slamUpSpeed: 7,
        slamSpreadSpeed: 3,
        diveRate: 140,
        diveUpSpeed: 3,
        diveSpreadSpeed: 1.5,
        halfWidth: 1.2,
        jitter: 0.6,
        minSize: 0.03,
        maxSize: 0.09,
        glow: 0.3,
        flashGlow: 0.6,
    };

    private readonly _waves: Waves;
    private readonly _params: TentacleSprayParams = { ...TentacleSprayThreeActor._DEFAULT_PARAMS };
    private readonly _glow: UniformNode<'float', number> = uniform(TentacleSprayThreeActor._DEFAULT_PARAMS.glow);
    private readonly _material: SprayThreeMaterial;
    private readonly _sprite: Sprite;
    private readonly _wasEmerged: boolean[] = Array.from({ length: TentaclesModel.poolSize }, () => false);
    private readonly _pendings: number[] = Array.from({ length: TentaclesModel.poolSize }, () => 0);
    private readonly _point = new Vector3();
    private readonly _origin = new Vector3();
    private readonly _velocity = new Vector3();

    constructor(waves: Waves, foam: FoamThreeShader) {
        super();
        this._waves = waves;
        this._material = this._generateMaterial(foam);
        this._sprite = this._generateSprite();
    }

    private _generateMaterial(foam: FoamThreeShader): SprayThreeMaterial {
        return new SprayThreeMaterial(
            TentacleSprayThreeActor._COUNT,
            TentacleSprayThreeActor._DEFAULT_MATERIAL_PARAMETERS,
            foam.getColorNode(this._glow)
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
        TentaclesModel.onSlam.add(this._onSlam);
    }

    private _removeCallbacks(): void {
        TentaclesModel.onSlam.remove(this._onSlam);
    }

    private readonly _onSlam = (tentacle: Readonly<Tentacle>): void => {
        const { slamCount, slamAlongStart, slamUpSpeed, slamSpreadSpeed, halfWidth } = this._params;
        const sideX = Math.cos(tentacle.heading);
        const sideZ = -Math.sin(tentacle.heading);
        for (let index = 0; index < slamCount; index++) {
            const along = MathUtils.randFloat(slamAlongStart, 1);
            TentaclesModel.getPoint(tentacle, along, this._point);
            const across = MathUtils.randFloatSpread(2);
            const offset = across * halfWidth * this._getWidth(along);
            const spread = across * slamSpreadSpeed * this._getJitter();
            this._emitAtSurface(
                this._point.x + sideX * offset,
                this._point.z + sideZ * offset,
                sideX * spread,
                slamUpSpeed * this._getJitter() * Math.random(),
                sideZ * spread
            );
        }
    };

    private _clear(): void {
        this._material.clear();
        this._wasEmerged.fill(false);
        this._pendings.fill(0);
        this._sprite.count = 0;
    }

    private _updateTentacles(dt: number): void {
        const tentacles = TentaclesModel.tentacles;
        for (let slot = 0; slot < tentacles.length; slot++) {
            const tentacle = tentacles[slot];
            if (!tentacle) continue;
            const surfaceAlong = tentacle.phase === TentaclePhase.IDLE ? -1 : TentaclesModel.getSurfaceAlong(tentacle);
            const isEmerged = surfaceAlong >= 0;
            if (isEmerged && !this._wasEmerged[slot]) this._burstAt(tentacle, surfaceAlong);
            this._wasEmerged[slot] = isEmerged;
            if (isEmerged) this._drip(tentacle, slot, surfaceAlong, dt);
        }
    }

    private _burstAt(tentacle: Readonly<Tentacle>, surfaceAlong: number): void {
        const { emergeCount, emergeUpSpeed, emergeSpreadSpeed, halfWidth } = this._params;
        TentaclesModel.getPoint(tentacle, surfaceAlong, this._point);
        const radius = halfWidth * this._getWidth(surfaceAlong);
        for (let index = 0; index < emergeCount; index++) {
            const angle = Math.random() * Math.PI * 2;
            const directionX = Math.sin(angle);
            const directionZ = Math.cos(angle);
            const spread = emergeSpreadSpeed * this._getJitter();
            this._emitAtSurface(
                this._point.x + directionX * radius,
                this._point.z + directionZ * radius,
                directionX * spread,
                emergeUpSpeed * this._getJitter() * Math.random(),
                directionZ * spread
            );
        }
    }

    private _drip(tentacle: Readonly<Tentacle>, slot: number, surfaceAlong: number, dt: number): void {
        const isDiving = tentacle.phase === TentaclePhase.DIVE;
        const rate = isDiving ? this._params.diveRate : this._params.streamRate;
        let pending = (this._pendings[slot] ?? 0) + rate * dt;
        while (pending >= 1) {
            pending -= 1;
            if (isDiving) this._emitDiveDrop(tentacle, surfaceAlong);
            else this._emitStreamDrop(tentacle, surfaceAlong);
        }
        this._pendings[slot] = pending;
    }

    private _emitStreamDrop(tentacle: Readonly<Tentacle>, surfaceAlong: number): void {
        const { streamSpeed, halfWidth } = this._params;
        const along = MathUtils.randFloat(surfaceAlong, 1);
        TentaclesModel.getPoint(tentacle, along, this._point);
        const angle = Math.random() * Math.PI * 2;
        const directionX = Math.sin(angle);
        const directionZ = Math.cos(angle);
        const radius = halfWidth * this._getWidth(along);
        const speed = streamSpeed * this._getJitter();
        this._origin.set(this._point.x + directionX * radius, this._point.y, this._point.z + directionZ * radius);
        this._velocity.set(directionX * speed, 0, directionZ * speed);
        this._material.emit(this._origin, this._velocity, this._getDropSize());
    }

    private _emitDiveDrop(tentacle: Readonly<Tentacle>, surfaceAlong: number): void {
        const { diveUpSpeed, diveSpreadSpeed, halfWidth } = this._params;
        TentaclesModel.getPoint(tentacle, surfaceAlong, this._point);
        const angle = Math.random() * Math.PI * 2;
        const directionX = Math.sin(angle);
        const directionZ = Math.cos(angle);
        const radius = halfWidth * this._getWidth(surfaceAlong);
        const spread = diveSpreadSpeed * this._getJitter();
        this._emitAtSurface(
            this._point.x + directionX * radius,
            this._point.z + directionZ * radius,
            directionX * spread,
            diveUpSpeed * this._getJitter() * Math.random(),
            directionZ * spread
        );
    }

    private _emitAtSurface(x: number, z: number, velocityX: number, velocityY: number, velocityZ: number): void {
        this._origin.set(x, this._waves.getHeightAt(x, z, TickerManager.elapsedTime), z);
        this._velocity.set(velocityX, velocityY, velocityZ);
        this._material.emit(this._origin, this._velocity, this._getDropSize());
    }

    private _getWidth(along: number): number {
        return MathUtils.lerp(1, TentacleSprayThreeActor._TIP_WIDTH_SHARE, along);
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
        this._glow.value = this._params.glow + StormModel.flash * this._params.flashGlow;
        this._updateTentacles(dt);
        this._sprite.count = this._material.isActive ? TentacleSprayThreeActor._COUNT : 0;
    }

    public override dispose(): void {
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const sprayFolder = DebugManager.getSectionFolder(DebugSectionId.KRAKEN, 'Tentacle spray');
        this._material.setupDebug(sprayFolder, 'Spray material');
        sprayFolder.addBinding(this._params, 'glow', { min: 0, max: 1, step: 0.01 });
        sprayFolder.addBinding(this._params, 'flashGlow', { min: 0, max: 2, step: 0.01 });
        sprayFolder.addBinding(this._params, 'minSize', { min: 0.005, max: 0.5, step: 0.005 });
        sprayFolder.addBinding(this._params, 'maxSize', { min: 0.005, max: 0.5, step: 0.005 });
        sprayFolder.addBinding(this._params, 'halfWidth', { min: 0, max: 4, step: 0.05 });
        const emergeFolder = sprayFolder.addFolder({ title: 'Emerging', expanded: false });
        emergeFolder.addBinding(this._params, 'emergeCount', { label: 'count', min: 0, max: 600, step: 1 });
        emergeFolder.addBinding(this._params, 'emergeUpSpeed', { label: 'upSpeed', min: 0, max: 20, step: 0.1 });
        emergeFolder.addBinding(this._params, 'emergeSpreadSpeed', {
            label: 'spreadSpeed',
            min: 0,
            max: 10,
            step: 0.1,
        });
        emergeFolder.addBinding(this._params, 'streamRate', { min: 0, max: 600, step: 1 });
        emergeFolder.addBinding(this._params, 'streamSpeed', { min: 0, max: 5, step: 0.05 });
        const slamFolder = sprayFolder.addFolder({ title: 'Slam and dive', expanded: false });
        slamFolder.addBinding(this._params, 'slamCount', { label: 'count', min: 0, max: 1500, step: 1 });
        slamFolder.addBinding(this._params, 'slamAlongStart', { label: 'alongStart', min: 0, max: 1, step: 0.01 });
        slamFolder.addBinding(this._params, 'slamUpSpeed', { label: 'upSpeed', min: 0, max: 20, step: 0.1 });
        slamFolder.addBinding(this._params, 'slamSpreadSpeed', { label: 'spreadSpeed', min: 0, max: 10, step: 0.1 });
        slamFolder.addBinding(this._params, 'diveRate', { min: 0, max: 600, step: 1 });
        slamFolder.addBinding(this._params, 'diveUpSpeed', { min: 0, max: 10, step: 0.1 });
        slamFolder.addBinding(this._params, 'diveSpreadSpeed', { min: 0, max: 10, step: 0.1 });
        const detailsFolder = sprayFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'jitter', { min: 0, max: 1, step: 0.01 });
    }
}
