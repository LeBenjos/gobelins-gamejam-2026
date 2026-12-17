import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import HullModel from '@/models/HullModel';
import type { Mesh } from 'three';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type { FolderApi } from 'tweakpane';

interface HullBlinkParams {
    frequency: number;
}

export default class HullBlinkThreeBehavior extends ThreeBehaviorBase<Mesh> {
    private static readonly _DEFAULT_PARAMS: HullBlinkParams = {
        frequency: 8,
    };

    private readonly _params: HullBlinkParams = { ...HullBlinkThreeBehavior._DEFAULT_PARAMS };
    private readonly _damageLevelCount: number;
    private _damageLevel = 0;
    private _isBreakHit = false;

    constructor(target: Mesh, damageLevelCount: number) {
        super(target);
        this._damageLevelCount = damageLevelCount;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._damageLevel = HullModel.getDamageLevel(this._damageLevelCount);
        this._isBreakHit = false;
        this._target.visible = true;
    }

    private _updateBreakHit(): void {
        const damageLevel = HullModel.getDamageLevel(this._damageLevelCount);
        if (damageLevel !== this._damageLevel) this._isBreakHit = true;
        if (!HullModel.isInvincible) this._isBreakHit = false;
        this._damageLevel = damageLevel;
    }

    public override update(): void {
        this._updateBreakHit();
        const phase = HullModel.invincibilityTime * this._params.frequency * Math.PI * 2;
        this._target.visible = !HullModel.isInvincible || this._isBreakHit || Math.sin(phase) >= 0;
    }

    public override setupDebug(folder: FolderApi): void {
        const hullBlinkFolder = folder.addFolder({ title: 'Hull Blink Behavior', expanded: false });
        hullBlinkFolder.addBinding(this, 'isEnabled');
        this._setupFrequencyDebug(DebugManager.getSectionFolder(DebugSectionId.ROCKS, 'Hit on a rock'));
    }

    private _setupFrequencyDebug(folder: FolderApi): void {
        const blinkFolder = folder.addFolder({ title: 'Hull blink', expanded: false });
        blinkFolder.addBinding(this._params, 'frequency', { min: 1, max: 30, step: 0.5 });
    }
}
