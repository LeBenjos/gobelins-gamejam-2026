import { AssetId } from '@/constants/AssetId';
import { DebugSectionId } from '@/constants/DebugSectionId';
import { GameState } from '@/constants/GameState';
import DebugManager from '@/managers/DebugManager';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import GameModel from '@/models/GameModel';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Color, MathUtils, Mesh, PlaneGeometry, type Texture } from 'three';
import {
    cameraProjectionMatrix,
    float,
    mix,
    positionGeometry,
    screenSize,
    smoothstep,
    texture,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface LogoParams {
    revealDelay: number;
    revealDuration: number;
    vanishDuration: number;
}

interface LogoSample {
    color: Node<'vec3'>;
    alpha: Node<'float'>;
}

export default class LogoThreeActor extends ThreeActorBase {
    private static readonly _HEIGHT_RATIO: number = 1333 / 2000;
    private static readonly _FINE_NOISE_SCALE: number = 2.3;
    private static readonly _FINE_NOISE_OFFSET: number = 1.7;
    private static readonly _BROAD_NOISE_WEIGHT: number = 0.65;
    private static readonly _GATHER_END: number = 0.7;
    private static readonly _MIST_START: number = 0.3;
    private static readonly _THRESHOLD_START: number = 0.8;
    private static readonly _THRESHOLD_END: number = 0;
    private static readonly _DEFAULT_SCREEN_WIDTH: number = 1700 / 5120;
    private static readonly _DEFAULT_SCREEN_Y: number = 0;
    private static readonly _DEFAULT_DISTANCE: number = 20;
    private static readonly _DEFAULT_BRIGHTNESS: number = 0.6;
    private static readonly _DEFAULT_MIST_COLOR: number = 0x8c8c8c;
    private static readonly _DEFAULT_MIST_BRIGHTNESS: number = 0.3;
    private static readonly _DEFAULT_NOISE_SCALE: number = 3;
    private static readonly _DEFAULT_DRIFT_SPEED: number = 0.25;
    private static readonly _DEFAULT_EVOLVE_SPEED: number = 0.15;
    private static readonly _DEFAULT_SOFTNESS: number = 0.25;
    private static readonly _DEFAULT_DISTORTION: number = 0.3;
    private static readonly _DEFAULT_BLUR: number = 6;
    private static readonly _DEFAULT_MIST_DENSITY: number = 2;
    private static readonly _DEFAULT_HALO_POWER: number = 2;
    private static readonly _DEFAULT_VEIL: number = 0.45;
    private static readonly _DEFAULT_VEIL_THRESHOLD: number = 0.55;
    private static readonly _DEFAULT_FLASH_STRENGTH: number = 2;
    private static readonly _DEFAULT_PARAMS: LogoParams = {
        revealDelay: 1.1,
        revealDuration: 4.5,
        vanishDuration: 0.8,
    };

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _params: LogoParams = { ...LogoThreeActor._DEFAULT_PARAMS };
    private readonly _reveal: UniformNode<'float', number> = uniform(0);
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _screenWidth: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_SCREEN_WIDTH);
    private readonly _screenY: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_SCREEN_Y);
    private readonly _distance: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_DISTANCE);
    private readonly _brightness: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_BRIGHTNESS);
    private readonly _mistColor: UniformNode<'color', Color> = uniform(new Color(LogoThreeActor._DEFAULT_MIST_COLOR));
    private readonly _mistBrightness: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_MIST_BRIGHTNESS);
    private readonly _noiseScale: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_NOISE_SCALE);
    private readonly _driftSpeed: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_DRIFT_SPEED);
    private readonly _evolveSpeed: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_EVOLVE_SPEED);
    private readonly _softness: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_SOFTNESS);
    private readonly _distortion: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_DISTORTION);
    private readonly _blur: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_BLUR);
    private readonly _mistDensity: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_MIST_DENSITY);
    private readonly _haloPower: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_HALO_POWER);
    private readonly _veil: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_VEIL);
    private readonly _veilThreshold: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_VEIL_THRESHOLD);
    private readonly _flashStrength: UniformNode<'float', number> = uniform(LogoThreeActor._DEFAULT_FLASH_STRENGTH);
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: Mesh;
    private _progress = 0;
    private _delay = 0;
    private _wasInMenu = false;

    constructor(noisyFog: NoisyFogThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): PlaneGeometry {
        return new PlaneGeometry(1, 1);
    }

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
        const map = ThreeAssetManager.getTexture(AssetId.THREE_TEXTURE_LOGO);
        const noise = this._generateNoiseNode();
        const sample = this._sampleLogo(map, noise);
        material.vertexNode = this._generateVertexNode();
        material.colorNode = sample.color;
        material.opacityNode = sample.alpha;
        return material;
    }

    private _generateVertexNode(): Node<'vec4'> {
        const center = cameraProjectionMatrix.mul(vec4(0, 0, this._distance.negate(), 1));
        const width = this._screenWidth.mul(2);
        const height = width.mul(screenSize.x.div(screenSize.y)).mul(LogoThreeActor._HEIGHT_RATIO);
        const screen = positionGeometry.xy.mul(vec2(width, height)).add(vec2(0, this._screenY));
        return vec4(screen.mul(center.w), center.z, center.w);
    }

    private _generateNoiseNode(): Node<'vec2'> {
        const flow = vec2(this._time.mul(this._driftSpeed), 0);
        const evolve = this._time.mul(this._evolveSpeed);
        const position = vec2(uv().x, uv().y.mul(LogoThreeActor._HEIGHT_RATIO)).mul(this._noiseScale).add(flow);
        const broad = this._noisyFog.getNoiseNode(vec3(position, evolve));
        const fine = this._noisyFog.getNoiseNode(
            vec3(
                position.mul(LogoThreeActor._FINE_NOISE_SCALE),
                evolve.mul(LogoThreeActor._FINE_NOISE_SCALE).add(LogoThreeActor._FINE_NOISE_OFFSET)
            )
        );
        return vec2(broad, fine);
    }

    private _sampleLogo(map: Texture, noise: Node<'vec2'>): LogoSample {
        const density = mix(noise.y, noise.x, LogoThreeActor._BROAD_NOISE_WEIGHT);
        const gather = smoothstep(0, LogoThreeActor._GATHER_END, this._reveal);
        const mist = float(1).sub(smoothstep(LogoThreeActor._MIST_START, 1, this._reveal));
        const warp = noise.sub(0.5).mul(this._distortion).mul(mist);
        const logo = texture(map, uv().add(warp)).level(this._blur.mul(mist));
        const shape = mix(logo.a.pow(this._haloPower), logo.a.mul(this._mistDensity), mist).min(1);
        const threshold = mix(float(LogoThreeActor._THRESHOLD_START), float(LogoThreeActor._THRESHOLD_END), gather);
        const condensed = smoothstep(threshold, threshold.add(this._softness), density);
        const veiled = float(1).sub(smoothstep(this._veilThreshold, float(1), density).mul(this._veil));
        const lit = logo.rgb.mul(this._brightness).add(this._noisyFog.flashNode.mul(this._flashStrength));
        return {
            color: mix(lit, this._mistColor.mul(this._mistBrightness), mist),
            alpha: shape.mul(condensed).mul(veiled),
        };
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._progress = 0;
        this._delay = 0;
        this._wasInMenu = false;
        this._reveal.value = 0;
    }

    private _replay(): void {
        this._progress = 0;
        this._delay = this._params.revealDelay;
    }

    public override update(dt: number): void {
        super.update(dt);
        const isInMenu = GameModel.state === GameState.MENU;
        if (isInMenu && !this._wasInMenu) this._delay = this._params.revealDelay;
        this._wasInMenu = isInMenu;
        this._updateProgress(dt, isInMenu);
        this._mesh.visible = isInMenu || this._progress > 0;
        if (!this._mesh.visible) return;
        this._time.value += dt;
        this._reveal.value = MathUtils.smootherstep(this._progress, 0, 1);
    }

    private _updateProgress(dt: number, isInMenu: boolean): void {
        if (!isInMenu) {
            this._progress = Math.max(0, this._progress - dt / this._params.vanishDuration);
            return;
        }
        if (this._delay > 0) {
            this._delay -= dt;
            return;
        }
        this._progress = Math.min(1, this._progress + dt / this._params.revealDuration);
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const logoFolder = DebugManager.getSectionFolder(DebugSectionId.MENU, 'Logo');
        logoFolder.addButton({ title: 'replay' }).on('click', () => this._replay());
        logoFolder.addBinding(this._params, 'revealDelay', { min: 0, max: 5, step: 0.1 });
        logoFolder.addBinding(this._params, 'revealDuration', { min: 0.5, max: 10, step: 0.1 });
        logoFolder.addBinding(this._params, 'vanishDuration', { min: 0.2, max: 5, step: 0.1 });
        logoFolder.addBinding(this._brightness, 'value', { label: 'brightness', min: 0, max: 3, step: 0.01 });
        logoFolder.addBinding(this._mistColor, 'value', { label: 'mistColor', color: { type: 'float' } });
        logoFolder.addBinding(this._mistBrightness, 'value', { label: 'mistBrightness', min: 0, max: 2, step: 0.01 });
        logoFolder.addBinding(this._veil, 'value', { label: 'veil', min: 0, max: 1, step: 0.01 });
        logoFolder.addBinding(this._flashStrength, 'value', { label: 'flashStrength', min: 0, max: 10, step: 0.1 });
        const detailsFolder = logoFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._screenWidth, 'value', { label: 'screenWidth', min: 0.1, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._screenY, 'value', { label: 'screenY', min: -1, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._distance, 'value', { label: 'distance', min: 1, max: 80, step: 0.5 });
        detailsFolder.addBinding(this._noiseScale, 'value', { label: 'noiseScale', min: 0.5, max: 12, step: 0.1 });
        detailsFolder.addBinding(this._driftSpeed, 'value', { label: 'driftSpeed', min: 0, max: 2, step: 0.01 });
        detailsFolder.addBinding(this._evolveSpeed, 'value', { label: 'evolveSpeed', min: 0, max: 2, step: 0.01 });
        detailsFolder.addBinding(this._softness, 'value', { label: 'softness', min: 0.01, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._distortion, 'value', { label: 'distortion', min: 0, max: 0.5, step: 0.01 });
        detailsFolder.addBinding(this._blur, 'value', { label: 'blur', min: 0, max: 10, step: 0.1 });
        detailsFolder.addBinding(this._mistDensity, 'value', { label: 'mistDensity', min: 0, max: 5, step: 0.05 });
        detailsFolder.addBinding(this._haloPower, 'value', { label: 'haloPower', min: 1, max: 5, step: 0.1 });
        detailsFolder.addBinding(this._veilThreshold, 'value', {
            label: 'veilThreshold',
            min: 0,
            max: 1,
            step: 0.01,
        });
    }
}
