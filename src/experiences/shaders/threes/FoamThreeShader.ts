import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import type Waves from '@/tools/Waves';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import { Color, Vector3, type CanvasTexture } from 'three';
import { float, positionLocal, positionWorld, renderGroup, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class FoamThreeShader {
    private static readonly _TEXTURE_SIZE: number = 128;
    private static readonly _TEXTURE_NOISE_SCALE: number = 8;
    private static readonly _TEXTURE_SEED: number = 11;
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);
    private static readonly _DEFAULT_COLOR: number = 0xd0d0d0;
    private static readonly _DEFAULT_OPACITY: number = 0.8;
    private static readonly _DEFAULT_LIFT: number = 0.05;
    private static readonly _DEFAULT_BREAKUP_TILES_PER_METER: number = 0.45;
    private static readonly _DEFAULT_BREAKUP_DRIFT: number = 0.12;
    private static readonly _DEFAULT_BREAKUP_START: number = 0.35;
    private static readonly _DEFAULT_BREAKUP_END: number = 0.6;
    private static readonly _DEFAULT_AMBIENT_LIGHT: number = 0.02;

    private readonly _waves: Waves;
    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(FoamThreeShader._DEFAULT_COLOR)).setGroup(
        renderGroup
    );
    private readonly _opacity: UniformNode<'float', number> = uniform(FoamThreeShader._DEFAULT_OPACITY).setGroup(
        renderGroup
    );
    private readonly _lift: UniformNode<'float', number> = uniform(FoamThreeShader._DEFAULT_LIFT).setGroup(renderGroup);
    private readonly _breakupTilesPerMeter: UniformNode<'float', number> = uniform(
        FoamThreeShader._DEFAULT_BREAKUP_TILES_PER_METER
    ).setGroup(renderGroup);
    private readonly _breakupDrift: UniformNode<'float', number> = uniform(
        FoamThreeShader._DEFAULT_BREAKUP_DRIFT
    ).setGroup(renderGroup);
    private readonly _breakupStart: UniformNode<'float', number> = uniform(
        FoamThreeShader._DEFAULT_BREAKUP_START
    ).setGroup(renderGroup);
    private readonly _breakupEnd: UniformNode<'float', number> = uniform(FoamThreeShader._DEFAULT_BREAKUP_END).setGroup(
        renderGroup
    );
    private readonly _ambientLight: UniformNode<'float', number> = uniform(
        FoamThreeShader._DEFAULT_AMBIENT_LIGHT
    ).setGroup(renderGroup);
    private readonly _texture: CanvasTexture;

    constructor(
        waves: Waves,
        noisyFog: NoisyFogThreeShader,
        lampBeam: LampBeamThreeShader,
        lantern: LanternThreeShader
    ) {
        this._waves = waves;
        this._noisyFog = noisyFog;
        this._lampBeam = lampBeam;
        this._lantern = lantern;
        this._texture = this._generateTexture();
    }

    private _generateTexture(): CanvasTexture {
        return NoiseTextureUtils.CreateNoise(
            FoamThreeShader._TEXTURE_SIZE,
            FoamThreeShader._TEXTURE_NOISE_SCALE,
            FoamThreeShader._TEXTURE_SEED
        );
    }

    public getPositionNode(): Node<'vec3'> {
        const height = this._waves.getSurfaceHeightNode(positionLocal.xz).add(this._lift);
        return vec3(positionLocal.x, height, positionLocal.z);
    }

    public getColorNode(glow: Node<'float'> = float(0)): Node<'vec3'> {
        const light = this._lantern
            .getLightNode(positionWorld, vec3(FoamThreeShader._UP))
            .add(this._lampBeam.getLightNode(positionWorld))
            .add(this._ambientLight)
            .add(glow);
        return light.mul(this._color).mul(this._noisyFog.getVisibilityNode());
    }

    public getOpacityNode(mask: Node<'float'>): Node<'float'> {
        const drift = vec2(this._waves.timeNode.mul(this._breakupDrift), 0);
        const coordinates = positionLocal.xz.mul(this._breakupTilesPerMeter).add(drift);
        const breakup = this.getNoiseNode(coordinates);
        return smoothstep(this._breakupStart, this._breakupEnd, breakup.mul(mask)).mul(this._opacity);
    }

    public getNoiseNode(coordinates: Node<'vec2'>): Node<'float'> {
        return texture(this._texture, coordinates).r;
    }

    public dispose(): void {
        this._texture.dispose();
    }

    public setupDebug(folder: FolderApi): void {
        const foamFolder = folder.addFolder({ title: 'Floating foam (rocks, wake, wreck)', expanded: false });
        foamFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        foamFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
        foamFolder.addBinding(this._lift, 'value', { label: 'lift', min: 0, max: 0.5, step: 0.005 });
        foamFolder.addBinding(this._ambientLight, 'value', { label: 'ambientLight', min: 0, max: 0.5, step: 0.005 });
        const detailsFolder = foamFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._breakupTilesPerMeter, 'value', {
            label: 'breakupTilesPerMeter',
            min: 0.05,
            max: 3,
            step: 0.01,
        });
        detailsFolder.addBinding(this._breakupDrift, 'value', { label: 'breakupDrift', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._breakupStart, 'value', { label: 'breakupStart', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._breakupEnd, 'value', { label: 'breakupEnd', min: 0, max: 1, step: 0.01 });
    }
}
