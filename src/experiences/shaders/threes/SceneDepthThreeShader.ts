import type { Texture } from 'three';
import { cameraFar, cameraNear, perspectiveDepthToViewZ, positionView, screenUV, texture } from 'three/tsl';
import type { Node, TextureNode } from 'three/webgpu';

class SceneDepthThreeShader {
    private _depthNode: TextureNode | null = null;

    public setDepthTexture(depthTexture: Texture): void {
        this._depthNode = texture(depthTexture, screenUV);
    }

    public getGapNode(): Node<'float'> {
        if (!this._depthNode) {
            throw new Error(
                '[SceneDepthThreeShader]: the scene depth comes from the render pipeline, generate it first'
            );
        }
        return positionView.z.sub(perspectiveDepthToViewZ(this._depthNode, cameraNear, cameraFar));
    }
}

export default new SceneDepthThreeShader();
