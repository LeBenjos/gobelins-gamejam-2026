import gsap from 'gsap';
import { Color, ShaderMaterial, Uniform, type IUniform } from 'three';
import LoaderFragmentShader from './LoaderFragmentShader.glsl';
import LoaderVertexShader from './LoaderVertexShader.glsl';

interface LoaderThreeMaterialUniforms {
    [name: string]: IUniform;
    uAlpha: Uniform<number>;
    uColor: Uniform<Color>;
}

export default class LoaderThreeMaterial extends ShaderMaterial {
    private static readonly _DEFAULT_COLOR: number = 0x3f79f3;
    private static readonly _FADE_IN_DURATION: number = 0.5;
    private static readonly _FADE_IN_EASE: string = 'power2.out';
    private static readonly _FADE_OUT_DURATION: number = 1.5;
    private static readonly _FADE_OUT_EASE: string = 'power2.in';

    declare public uniforms: LoaderThreeMaterialUniforms;
    private _isFirstLoad = true;

    constructor() {
        super({
            transparent: true,
            uniforms: {
                uAlpha: new Uniform(1),
                uColor: new Uniform(new Color(LoaderThreeMaterial._DEFAULT_COLOR)),
            },
            vertexShader: LoaderVertexShader,
            fragmentShader: LoaderFragmentShader,
        });
    }

    public async show(): Promise<void> {
        gsap.killTweensOf(this.uniforms.uAlpha);
        this.uniforms.uAlpha.value = this._isFirstLoad ? 1 : 0;
        await gsap.to(this.uniforms.uAlpha, {
            value: 1,
            duration: this._isFirstLoad ? 0 : LoaderThreeMaterial._FADE_IN_DURATION,
            ease: LoaderThreeMaterial._FADE_IN_EASE,
        });
        this._isFirstLoad = false;
    }

    public async hide(): Promise<void> {
        gsap.killTweensOf(this.uniforms.uAlpha);
        this.uniforms.uAlpha.value = 1;
        await gsap.to(this.uniforms.uAlpha, {
            value: 0,
            duration: LoaderThreeMaterial._FADE_OUT_DURATION,
            ease: LoaderThreeMaterial._FADE_OUT_EASE,
        });
    }
}
