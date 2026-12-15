import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type Waves from '@/tools/Waves';
import { Color, type Texture } from 'three';
import {
    diffuseColor,
    modelWorldMatrix,
    positionGeometry,
    positionWorld,
    texture,
    transformNormalToView,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import {
    MeshStandardNodeMaterial,
    type MeshStandardNodeMaterialParameters,
    type Node,
    type UniformNode,
} from 'three/webgpu';

export default class WaterThreeMaterial extends MeshStandardNodeMaterial {
    private static readonly _DEFAULT_COLOR: number = 0x4a4a4a;
    private static readonly _TEXTURE_TILES_PER_METER: number = 0.08;
    private static readonly _TEXTURE_DRIFT_SPEED: number = 0.05;
    private static readonly _DEFAULT_PARAMETERS: MeshStandardNodeMaterialParameters = {
        roughness: 0.24,
        metalness: 0,
    };

    private readonly _waterColor: UniformNode<'color', Color> = uniform(new Color(WaterThreeMaterial._DEFAULT_COLOR));
    private readonly _surfaceNormal: Node<'vec3'>;

    constructor(waves: Waves, map: Texture, lantern: LanternThreeShader) {
        super(WaterThreeMaterial._DEFAULT_PARAMETERS);
        this._surfaceNormal = this._generateSurfaceNormalNode(waves);
        this.colorNode = this._generateColorNode(waves, map);
        this.positionNode = this._generatePositionNode(waves);
        this.normalNode = transformNormalToView(this._surfaceNormal);
        this.emissiveNode = diffuseColor.rgb.mul(lantern.getLightNode(positionWorld, this._surfaceNormal));
    }

    private _generateColorNode(waves: Waves, map: Texture): Node<'vec3'> {
        const drift = vec2(waves.timeNode.mul(WaterThreeMaterial._TEXTURE_DRIFT_SPEED), 0);
        const textureCoordinates = vec2(positionWorld.x, positionWorld.z.negate())
            .add(drift)
            .mul(WaterThreeMaterial._TEXTURE_TILES_PER_METER);
        return texture(map, textureCoordinates).rgb.mul(this._waterColor);
    }

    private _generatePositionNode(waves: Waves): Node<'vec3'> {
        const worldPositionXZ = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz;
        return positionGeometry.add(vec3(0, waves.getHeightNode(worldPositionXZ), 0));
    }

    private _generateSurfaceNormalNode(waves: Waves): Node<'vec3'> {
        const slope = waves.getSlopeNode(positionWorld.xz);
        return vec3(slope.x.negate(), 1, slope.y.negate()).normalize();
    }

    public get waterColor(): Color {
        return this._waterColor.value;
    }
}
