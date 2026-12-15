import { AssetId } from '@/constants/AssetId';
import { ViewId } from '@/constants/ViewId';
import HTMLEngine from '@/engines/htmls/HTMLEngine';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import type ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import ThreeViewBase from '@/views/threes/bases/ThreeViewBase';
import { AssetUtils } from '@benjos/cookware';
import type { Scene } from 'three';
import CubeThreeActor from './actors/CubeThreeActor';
import EnvironmentThreeActor from './actors/EnvironmentThreeActor';
import FloorThreeActor from './actors/FloorThreeActor';
import LampThreeActor from './actors/LampThreeActor';

export default class InputsThreeView extends ThreeViewBase {
    constructor(scene: Scene) {
        super(ViewId.THREE_INPUTS, scene);
    }

    public override declareAssets(): void {
        ThreeAssetManager.addHDR(AssetId.THREE_HDR_TEMPLATE, AssetUtils.GetPath('hdrs/template.hdr'));
    }

    public override init(): void {
        this.reset();
        super.init();
        void HTMLEngine.show(ViewId.HTML_INPUTS);
    }

    public override reset(): void {
        super.reset();
        void HTMLEngine.hide(ViewId.HTML_INPUTS);
    }

    protected override _generateActors(): ThreeActorBase[] {
        const cube = new CubeThreeActor();
        const actors = [
            new EnvironmentThreeActor(this._scene),
            new FloorThreeActor(),
            cube,
            new LampThreeActor(cube.mesh),
        ];
        for (const actor of actors) this.add(actor);
        return actors;
    }
}
