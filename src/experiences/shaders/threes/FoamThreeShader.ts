import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import type Waves from '@/tools/Waves';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import { Color, Vector3, type CanvasTexture } from 'three';
import { positionLocal, positionWorld, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class FoamThreeShader {
    private static readonly _TEXTURE_SIZE: number = 128;
    private static readonly _TEXTURE_NOISE_SCALE: number = 8;
    private static readonly _TEXTURE_SEED: number = 11;
    private static readonly _LIFT: number = 0.05;
    private static readonly _BREAKUP_TILES_PER_METER: number = 0.45;
    private static readonly _BREAKUP_DRIFT: number = 0.12;
    private static readonly _BREAKUP_START: number = 0.35;
    private static readonly _BREAKUP_END: number = 0.6;
    private static readonly _AMBIENT_LIGHT: number = 0.02;
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);
    private static readonly _DEFAULT_COLOR: number = 0xd0d0d0;
    private static readonly _DEFAULT_OPACITY: number = 0.8;

    private readonly _waves: Waves;
    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(FoamThreeShader._DEFAULT_COLOR));
    private readonly _opacity: UniformNode<'float', number> = uniform(FoamThreeShader._DEFAULT_OPACITY);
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
        const height = this._waves.getSurfaceHeightNode(positionLocal.xz).add(FoamThreeShader._LIFT);
        return vec3(positionLocal.x, height, positionLocal.z);
    }

    public getColorNode(): Node<'vec3'> {
        const light = this._lantern
            .getLightNode(positionWorld, vec3(FoamThreeShader._UP))
            .add(this._lampBeam.getLightNode(positionWorld))
            .add(FoamThreeShader._AMBIENT_LIGHT);
        return light.mul(this._color).mul(this._noisyFog.getVisibilityNode());
    }

    public getOpacityNode(mask: Node<'float'>): Node<'float'> {
        const drift = vec2(this._waves.timeNode.mul(FoamThreeShader._BREAKUP_DRIFT), 0);
        const coordinates = positionLocal.xz.mul(FoamThreeShader._BREAKUP_TILES_PER_METER).add(drift);
        const breakup = texture(this._texture, coordinates).r;
        return smoothstep(FoamThreeShader._BREAKUP_START, FoamThreeShader._BREAKUP_END, breakup.mul(mask)).mul(
            this._opacity
        );
    }

    public dispose(): void {
        this._texture.dispose();
    }

    public setupDebug(folder: FolderApi): void {
        const foamFolder = folder.addFolder({ title: 'Foam', expanded: false });
        foamFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        foamFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
    }
}
