import { Color, Vector3 } from 'three';
import { cameraPosition, float, renderGroup, smoothstep, step, uniform } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface LighthouseLightParams {
    intensity: number;
    radius: number;
    rimIntensity: number;
    rimThreshold: number;
    rimHeight: number;
    revealNear: number;
    revealFar: number;
    falloffPower: number;
}

export default class LighthouseLightThreeShader {
    private static readonly _DEFAULT_PARAMS: LighthouseLightParams = {
        intensity: 40,
        radius: 8,
        rimIntensity: 0.15,
        rimThreshold: 0.55,
        rimHeight: 12,
        revealNear: 40,
        revealFar: 160,
        falloffPower: 2,
    };

    private readonly _params: LighthouseLightParams = { ...LighthouseLightThreeShader._DEFAULT_PARAMS };
    private readonly _color: UniformNode<'color', Color>;
    private readonly _position: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _intensity: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _radius: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _rimIntensity: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _rimThreshold: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _rimHeight: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _revealNear: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _revealFar: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _falloffPower: UniformNode<'float', number> = uniform(2).setGroup(renderGroup);

    constructor(color: number) {
        this._color = uniform(new Color(color)).setGroup(renderGroup);
        this._applyParams();
    }

    private _applyParams(): void {
        this._intensity.value = this._params.intensity;
        this._radius.value = this._params.radius;
        this._rimIntensity.value = this._params.rimIntensity;
        this._rimThreshold.value = this._params.rimThreshold;
        this._rimHeight.value = this._params.rimHeight;
        this._revealNear.value = this._params.revealNear;
        this._revealFar.value = this._params.revealFar;
        this._falloffPower.value = this._params.falloffPower;
    }

    public getLightNode(position: Node<'vec3'>, normal: Node<'vec3'>): Node<'vec3'> {
        const toLight = this._position.sub(position);
        const facing = normal.dot(toLight.normalize()).max(0);
        const falloff = float(1)
            .sub(smoothstep(0, this._radius, toLight.length()))
            .pow(this._falloffPower);
        return this._color.mul(facing).mul(falloff);
    }

    public getRimNode(position: Node<'vec3'>, normal: Node<'vec3'>): Node<'vec3'> {
        const facingCamera = normal.dot(cameraPosition.sub(position).normalize()).max(0);
        const edge = step(this._rimThreshold, float(1).sub(facingCamera));
        const height = smoothstep(this._position.y.sub(this._rimHeight), this._position.y, position.y);
        return this._color.mul(this._rimIntensity).mul(edge).mul(height);
    }

    public getRevealNode(): Node<'float'> {
        return float(1).sub(smoothstep(this._revealNear, this._revealFar, cameraPosition.distance(this._position)));
    }

    public setPosition(position: Vector3): void {
        this._position.value.copy(position);
    }

    public setupDebug(folder: FolderApi): void {
        const lightFolder = folder.addFolder({ title: 'Light on tower', expanded: false });
        lightFolder.addBinding(this._params, 'intensity', { min: 0, max: 200, step: 1 });
        lightFolder.addBinding(this._params, 'radius', { min: 1, max: 30, step: 0.5 });
        lightFolder.addBinding(this._params, 'rimIntensity', { min: 0, max: 2, step: 0.01 });
        lightFolder.addBinding(this._params, 'revealNear', { min: 0, max: 300, step: 5 });
        lightFolder.addBinding(this._params, 'revealFar', { min: 0, max: 600, step: 5 });
        const detailsFolder = lightFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'rimThreshold', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'rimHeight', { min: 0, max: 30, step: 0.5 });
        detailsFolder.addBinding(this._params, 'falloffPower', { min: 0.5, max: 6, step: 0.1 });
        lightFolder.on('change', () => this._applyParams());
    }

    public get color(): Color {
        return this._color.value;
    }

    public get intensity(): UniformNode<'float', number> {
        return this._intensity;
    }
}
