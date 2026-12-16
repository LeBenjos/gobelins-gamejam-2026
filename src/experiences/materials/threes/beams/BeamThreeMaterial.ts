import SceneDepthThreeShader from '@/shaders/threes/SceneDepthThreeShader';
import { Color, ConeGeometry, CustomBlending, DoubleSide, OneFactor, SrcAlphaFactor, ZeroFactor } from 'three';
import {
    cameraFar,
    float,
    mix,
    positionGeometry,
    positionView,
    smoothstep,
    transformNormalToView,
    uniform,
    vec3,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';

export interface BeamThreeMaterialParameters {
    color: number;
    intensity: number;
    lengthFalloff: number;
    edgeFalloff: number;
    coreFalloff: number;
    coreStrength: number;
    mist: number;
    softDistance: number;
    fog: boolean;
}

export default class BeamThreeMaterial extends MeshBasicNodeMaterial {
    private static readonly _MIST_LOW: number = 0.35;
    private static readonly _MIST_HIGH: number = 0.65;
    private static readonly _MIST_GAIN: number = 2;
    private static readonly _END_FADE_START: number = 0.75;
    private static readonly _FAR_FADE_START: number = 0.7;
    private static readonly _FAR_FADE_END: number = 0.95;

    private readonly _beamColor: UniformNode<'color', Color>;
    private readonly _intensity: UniformNode<'float', number>;
    private readonly _lengthFalloff: UniformNode<'float', number>;
    private readonly _edgeFalloff: UniformNode<'float', number>;
    private readonly _coreFalloff: UniformNode<'float', number>;
    private readonly _coreStrength: UniformNode<'float', number>;
    private readonly _mist: UniformNode<'float', number>;
    private readonly _softDistance: UniformNode<'float', number>;

    constructor(parameters: BeamThreeMaterialParameters, mistNoiseNode: Node<'float'> | null = null) {
        super({
            transparent: true,
            depthWrite: false,
            blending: CustomBlending,
            blendSrc: SrcAlphaFactor,
            blendDst: OneFactor,
            blendSrcAlpha: ZeroFactor,
            blendDstAlpha: OneFactor,
            side: DoubleSide,
            forceSinglePass: true,
            fog: parameters.fog,
        });
        this._beamColor = uniform(new Color(parameters.color));
        this._intensity = uniform(parameters.intensity);
        this._lengthFalloff = uniform(parameters.lengthFalloff);
        this._edgeFalloff = uniform(parameters.edgeFalloff);
        this._coreFalloff = uniform(parameters.coreFalloff);
        this._coreStrength = uniform(parameters.coreStrength);
        this._mist = uniform(parameters.mist);
        this._softDistance = uniform(parameters.softDistance);
        this.colorNode = this._beamColor;
        const opacity = this._generateOpacityNode();
        const misty = mistNoiseNode ? opacity.mul(this._generateMistNode(mistNoiseNode)) : opacity;
        this.opacityNode = parameters.softDistance > 0 ? misty.mul(this._generateSoftNode()) : misty;
    }

    public static CreateGeometry(radialSegments: number): ConeGeometry {
        const geometry = new ConeGeometry(1, 1, radialSegments, 1, true);
        geometry.translate(0, -0.5, 0);
        geometry.rotateX(-Math.PI / 2);
        return geometry;
    }

    private _generateOpacityNode(): Node<'float'> {
        const nearness = float(1).sub(positionGeometry.z).clamp(0, 1);
        const endFade = float(1).sub(smoothstep(BeamThreeMaterial._END_FADE_START, 1, positionGeometry.z));
        const along = nearness.pow(this._lengthFalloff).mul(endFade);
        const coneNormal = vec3(positionGeometry.xy, positionGeometry.xy.length().negate());
        const viewNormal = transformNormalToView(coneNormal).normalize();
        const facing = viewNormal.dot(positionView.normalize().negate()).abs();
        const core = facing.pow(this._coreFalloff).mul(this._coreStrength).mul(nearness);
        const farFade = float(1).sub(
            smoothstep(
                cameraFar.mul(BeamThreeMaterial._FAR_FADE_START),
                cameraFar.mul(BeamThreeMaterial._FAR_FADE_END),
                positionView.z.negate()
            )
        );
        return this._intensity.mul(along).mul(farFade).mul(facing.pow(this._edgeFalloff).add(core));
    }

    private _generateSoftNode(): Node<'float'> {
        return smoothstep(0, this._softDistance, SceneDepthThreeShader.getGapNode());
    }

    private _generateMistNode(mistNoiseNode: Node<'float'>): Node<'float'> {
        const patches = smoothstep(BeamThreeMaterial._MIST_LOW, BeamThreeMaterial._MIST_HIGH, mistNoiseNode);
        const distance = positionGeometry.z.clamp(0, 1);
        return mix(float(1), patches.mul(BeamThreeMaterial._MIST_GAIN), this._mist.mul(distance));
    }

    public get beamColor(): Color {
        return this._beamColor.value;
    }

    public get intensity(): UniformNode<'float', number> {
        return this._intensity;
    }

    public get lengthFalloff(): UniformNode<'float', number> {
        return this._lengthFalloff;
    }

    public get edgeFalloff(): UniformNode<'float', number> {
        return this._edgeFalloff;
    }

    public get coreFalloff(): UniformNode<'float', number> {
        return this._coreFalloff;
    }

    public get coreStrength(): UniformNode<'float', number> {
        return this._coreStrength;
    }

    public get mist(): UniformNode<'float', number> {
        return this._mist;
    }

    public get softDistance(): UniformNode<'float', number> {
        return this._softDistance;
    }
}
