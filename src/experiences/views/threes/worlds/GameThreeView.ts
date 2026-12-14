import { ViewId } from '@/constants/ViewId';
import DebugManager from '@/managers/DebugManager';
import GameManager from '@/managers/GameManager';
import type ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import ThreeViewBase from '@/views/threes/bases/ThreeViewBase';
import type { Scene } from 'three';
import AtmosphereThreeActor from './actors/AtmosphereThreeActor';
import BoatThreeActor from './actors/BoatThreeActor';
import GridThreeActor from './actors/GridThreeActor';
import HitboxesThreeActor from './actors/HitboxesThreeActor';
import LighthouseThreeActor from './actors/LighthouseThreeActor';
import RocksThreeActor from './actors/RocksThreeActor';
import RoutesThreeActor from './actors/RoutesThreeActor';

export default class GameThreeView extends ThreeViewBase {
    constructor(scene: Scene) {
        super(ViewId.THREE_GAME, scene);
    }

    public override init(): void {
        this.reset();
        super.init();
        GameManager.start();
    }

    public override reset(): void {
        super.reset();
        GameManager.stop();
    }

    protected override _generateActors(): ThreeActorBase[] {
        const actors: ThreeActorBase[] = [
            new AtmosphereThreeActor(),
            new GridThreeActor(),
            new LighthouseThreeActor(),
            new RocksThreeActor(),
            new BoatThreeActor(),
        ];
        if (DebugManager.isActive) actors.push(new HitboxesThreeActor(), new RoutesThreeActor());
        for (const actor of actors) this.add(actor);
        return actors;
    }
}
