import type Waves from '@/tools/Waves';
import { modelWorldMatrix, positionGeometry, positionWorld, transformNormalToView, vec3, vec4 } from 'three/tsl';
import { MeshStandardNodeMaterial, type MeshStandardNodeMaterialParameters, type Node } from 'three/webgpu';

export default class WaterThreeMaterial extends MeshStandardNodeMaterial {
    private static readonly _DEFAULT_PARAMETERS: MeshStandardNodeMaterialParameters = {
        color: 0x0a1420,
        roughness: 0.25,
        metalness: 0,
    };

    constructor(waves: Waves) {
        super(WaterThreeMaterial._DEFAULT_PARAMETERS);
        this.positionNode = this._generatePositionNode(waves);
        this.normalNode = this._generateNormalNode(waves);
    }

    private _generatePositionNode(waves: Waves): Node<'vec3'> {
        const worldPositionXZ = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz;
        return positionGeometry.add(vec3(0, waves.getHeightNode(worldPositionXZ), 0));
    }

    private _generateNormalNode(waves: Waves): Node<'vec3'> {
        const slope = waves.getSlopeNode(positionWorld.xz);
        return transformNormalToView(vec3(slope.x.negate(), 1, slope.y.negate()).normalize());
    }
}
