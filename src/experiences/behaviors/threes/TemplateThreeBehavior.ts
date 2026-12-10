import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import type { Object3D } from 'three';
import type { FolderApi } from 'tweakpane';

export interface TemplateThreeBehaviorParams {
    speed: number;
}

export default class TemplateThreeBehavior extends ThreeBehaviorBase {
    private readonly _params: TemplateThreeBehaviorParams;

    constructor(target: Object3D, params: TemplateThreeBehaviorParams) {
        super(target);
        this._params = params;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.rotation.y = 0;
    }

    public override update(dt: number): void {
        this._target.rotation.y += dt * this._params.speed;
    }

    public override setupDebug(folder: FolderApi): void {
        const templateBehaviorFolder = folder.addFolder({ title: 'Template Behavior', expanded: false });
        templateBehaviorFolder.addBinding(this, 'isEnabled');
        templateBehaviorFolder.addBinding(this._params, 'speed', { min: 0, max: 5, step: 0.01 });
    }
}
