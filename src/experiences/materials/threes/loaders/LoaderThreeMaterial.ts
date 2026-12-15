import gsap from 'gsap';
import { Color } from 'three';
import { positionGeometry, uniform, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial, type UniformNode } from 'three/webgpu';

export default class LoaderThreeMaterial extends MeshBasicNodeMaterial {
    private static readonly _DEFAULT_COLOR: number = 0x3f79f3;
    private static readonly _FADE_IN_DURATION: number = 0.5;
    private static readonly _FADE_IN_EASE: string = 'power2.out';
    private static readonly _FADE_OUT_DURATION: number = 1.5;
    private static readonly _FADE_OUT_EASE: string = 'power2.in';

    private readonly _alpha: UniformNode<'float', number>;
    private _isFirstLoad = true;

    constructor() {
        super({ transparent: true });
        this._alpha = uniform(1);
        this.vertexNode = vec4(positionGeometry, 1);
        this.colorNode = uniform(new Color(LoaderThreeMaterial._DEFAULT_COLOR));
        this.opacityNode = this._alpha;
    }

    public async show(): Promise<void> {
        gsap.killTweensOf(this._alpha);
        this._alpha.value = this._isFirstLoad ? 1 : 0;
        await gsap.to(this._alpha, {
            value: 1,
            duration: this._isFirstLoad ? 0 : LoaderThreeMaterial._FADE_IN_DURATION,
            ease: LoaderThreeMaterial._FADE_IN_EASE,
        });
        this._isFirstLoad = false;
    }

    public async hide(): Promise<void> {
        gsap.killTweensOf(this._alpha);
        this._alpha.value = 1;
        await gsap.to(this._alpha, {
            value: 0,
            duration: LoaderThreeMaterial._FADE_OUT_DURATION,
            ease: LoaderThreeMaterial._FADE_OUT_EASE,
        });
    }
}
