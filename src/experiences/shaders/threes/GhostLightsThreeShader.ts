import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import { GhostPhase } from '@/constants/GhostPhase';
import GhostsModel, { type Ghost } from '@/models/GhostsModel';
import { Vector3 } from 'three';
import { float, Fn, If, renderGroup, smoothstep, uniform } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';

interface GhostLightsParams {
    radius: number;
    intensity: number;
    falloffPower: number;
}

export default class GhostLightsThreeShader {
    private static readonly _DEFAULT_PARAMS: GhostLightsParams = {
        radius: 5,
        intensity: 1,
        falloffPower: 2,
    };

    private readonly _params: GhostLightsParams = { ...GhostLightsThreeShader._DEFAULT_PARAMS };
    private readonly _lights: UniformNode<'vec3', Vector3>[] = GhostsModel.ghosts.map(() =>
        uniform(new Vector3()).setGroup(renderGroup)
    );
    private readonly _radius: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _falloffPower: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _litCount: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _falloffNodes = new Map<Node<'vec3'>, Node<'float'>>();

    constructor() {
        this._applyParams();
    }

    private _applyParams(): void {
        this._radius.value = this._params.radius;
        this._falloffPower.value = this._params.falloffPower;
    }

    public getFalloffNode(position: Node<'vec3'>): Node<'float'> {
        let falloff = this._falloffNodes.get(position);
        if (!falloff) {
            falloff = this._generateFalloffNode(position);
            this._falloffNodes.set(position, falloff);
        }
        return falloff;
    }

    private _generateFalloffNode(position: Node<'vec3'>): Node<'float'> {
        return Fn(() => {
            const falloff = float(0).toVar();
            If(this._litCount.greaterThan(0), () => {
                for (const light of this._lights) {
                    const distance = position.xz.distance(light.xy);
                    const shape = float(1)
                        .sub(smoothstep(0, this._radius, distance))
                        .pow(this._falloffPower);
                    falloff.addAssign(shape.mul(light.z));
                }
            });
            return falloff;
        })();
    }

    public update(): void {
        let litCount = 0;
        for (let index = 0; index < this._lights.length; index++) {
            const light = this._lights[index];
            const ghost = GhostsModel.ghosts[index];
            if (!light || !ghost) continue;
            this._updateLight(light.value, ghost);
            if (light.value.z > 0) litCount++;
        }
        this._litCount.value = litCount;
    }

    private _updateLight(light: Vector3, ghost: Readonly<Ghost>): void {
        const strength = ghost.phase === GhostPhase.IDLE ? 0 : ghost.presence * this._params.intensity;
        light.set(ghost.x, ghost.z, strength);
    }

    private readonly _onParamChange = (): void => {
        this._applyParams();
    };

    public setupDebug(): void {
        const glowFolder = DebugManager.getSectionFolder(DebugSectionId.GHOSTS, 'Glow on the water');
        glowFolder
            .addBinding(this._params, 'intensity', { min: 0, max: 3, step: 0.01 })
            .on('change', this._onParamChange);
        glowFolder
            .addBinding(this._params, 'radius', { min: 0.5, max: 20, step: 0.5 })
            .on('change', this._onParamChange);
        const detailsFolder = glowFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'falloffPower', { min: 0.5, max: 6, step: 0.05 });
        detailsFolder.on('change', this._onParamChange);
    }
}
