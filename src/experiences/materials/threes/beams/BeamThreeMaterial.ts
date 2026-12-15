import { AdditiveBlending, Color, ConeGeometry, DoubleSide } from 'three';
import { float, positionGeometry, positionView, transformNormalToView, uniform, vec3 } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';

export interface BeamThreeMaterialParameters {
    color: number;
    intensity: number;
    lengthFalloff: number;
    edgeFalloff: number;
    fog: boolean;
}

export default class BeamThreeMaterial extends MeshBasicNodeMaterial {
    private readonly _beamColor: UniformNode<'color', Color>;
    private readonly _intensity: UniformNode<'float', number>;
    private readonly _lengthFalloff: UniformNode<'float', number>;
    private readonly _edgeFalloff: UniformNode<'float', number>;

    constructor(parameters: BeamThreeMaterialParameters) {
        super({
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            side: DoubleSide,
            fog: parameters.fog,
        });
        this._beamColor = uniform(new Color(parameters.color));
        this._intensity = uniform(parameters.intensity);
        this._lengthFalloff = uniform(parameters.lengthFalloff);
        this._edgeFalloff = uniform(parameters.edgeFalloff);
        this.colorNode = this._beamColor;
        this.opacityNode = this._generateOpacityNode();
    }

    public static CreateGeometry(radialSegments: number): ConeGeometry {
        const geometry = new ConeGeometry(1, 1, radialSegments, 1, true);
        geometry.translate(0, -0.5, 0);
        geometry.rotateX(-Math.PI / 2);
        return geometry;
    }

    private _generateOpacityNode(): Node<'float'> {
        const along = float(1).sub(positionGeometry.z).clamp(0, 1).pow(this._lengthFalloff);
        const coneNormal = vec3(positionGeometry.xy, positionGeometry.xy.length().negate());
        const viewNormal = transformNormalToView(coneNormal).normalize();
        const facing = viewNormal.dot(positionView.normalize().negate()).abs();
        return this._intensity.mul(along).mul(facing.pow(this._edgeFalloff));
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
}
