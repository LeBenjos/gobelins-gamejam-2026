import { ViewId } from '@/constants/ViewId';
import type ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import ThreeViewBase from '@/views/threes/bases/ThreeViewBase';
import type { Scene } from 'three';
import EnvironmentThreeActor from './actors/EnvironmentThreeActor';
import FloorThreeActor from './actors/FloorThreeActor';

export default class InputsThreeView extends ThreeViewBase {
    constructor(scene: Scene) {
        super(ViewId.THREE_INPUTS, scene);
    }

    protected override _generateActors(): ThreeActorBase[] {
        const actors = [new EnvironmentThreeActor(this._scene), new FloorThreeActor()];
        for (const actor of actors) this.add(actor);
        return actors;
    }
}
