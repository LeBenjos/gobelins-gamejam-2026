import { ViewId } from '@/constants/ViewId';
import MainHTMLEngine from '@/engines/htmls/MainHTMLEngine';
import type ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import ThreeViewBase from '@/views/threes/bases/ThreeViewBase';
import type { Scene } from 'three';
import EnvironmentThreeActor from './actors/EnvironmentThreeActor';
import TemplateFontThreeActor from './actors/TemplateFontThreeActor';
import TemplateMesh2ThreeActor from './actors/TemplateMesh2ThreeActor';
import TemplateThreeGltfActor from './actors/TemplateThreeGltfActor';

export default class World2ThreeView extends ThreeViewBase {
    constructor(scene: Scene) {
        super(ViewId.THREE_WORLD_2, scene);
    }

    public override init(): void {
        this.reset();
        super.init();
        void MainHTMLEngine.show(ViewId.HTML_WORLD_2);
    }

    public override reset(): void {
        super.reset();
        void MainHTMLEngine.hide(ViewId.HTML_WORLD_2);
    }

    protected override _generateActors(): ThreeActorBase[] {
        const actors = [
            new EnvironmentThreeActor(this._scene),
            new TemplateMesh2ThreeActor(),
            new TemplateThreeGltfActor(),
            new TemplateFontThreeActor(),
        ];
        for (const actor of actors) this.add(actor);
        return actors;
    }
}
