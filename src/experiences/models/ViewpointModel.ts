import { GameState } from '@/constants/GameState';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import LevelModel from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface ViewpointParams {
    lighthouseDistance: number;
    lighthouseOrbitSpeed: number;
}

class ViewpointModel {
    private static readonly _LIGHTHOUSE_STATES: readonly GameState[] = [
        GameState.MENU,
        GameState.TUTORIAL,
        GameState.INTRO,
    ];
    private static readonly _DEFAULT_PARAMS: ViewpointParams = {
        lighthouseDistance: 45,
        lighthouseOrbitSpeed: 3,
    };

    private readonly _params: ViewpointParams = { ...ViewpointModel._DEFAULT_PARAMS };
    private _lighthouseAngle = 0;

    public reset(): void {
        this._lighthouseAngle = Math.atan2(
            LevelModel.startX - LighthouseModel.x,
            LevelModel.startZ - LighthouseModel.z
        );
    }

    public update(dt: number): void {
        this._lighthouseAngle += this._params.lighthouseOrbitSpeed * MathUtils.DEG2RAD * dt;
    }

    public setupDebug(folder: FolderApi): void {
        const viewpointFolder = folder.addFolder({ title: 'Viewpoint Model', expanded: false });
        viewpointFolder.addBinding(this._params, 'lighthouseDistance', { min: 10, max: 150, step: 1 });
        viewpointFolder.addBinding(this._params, 'lighthouseOrbitSpeed', { min: -20, max: 20, step: 0.5 });
    }

    public get isOnLighthouse(): boolean {
        return ViewpointModel._LIGHTHOUSE_STATES.includes(GameModel.state);
    }

    public get x(): number {
        if (!this.isOnLighthouse) return BoatModel.x;
        return LighthouseModel.x + Math.sin(this._lighthouseAngle) * this._params.lighthouseDistance;
    }

    public get z(): number {
        if (!this.isOnLighthouse) return BoatModel.z;
        return LighthouseModel.z + Math.cos(this._lighthouseAngle) * this._params.lighthouseDistance;
    }

    public get heading(): number {
        if (!this.isOnLighthouse) return BoatModel.heading;
        return this._lighthouseAngle + Math.PI;
    }
}

export default new ViewpointModel();
