import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import type { AnimationId } from '@/constants/AnimationId';
import { AnimationMixer, type AnimationAction, type AnimationClip, type Object3D } from 'three';
import type { FolderApi } from 'tweakpane';

export default class AnimationThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_FADE_DURATION: number = 1;

    private readonly _mixer: AnimationMixer;
    private readonly _actions: Map<string, AnimationAction>;
    private _currentAction: AnimationAction | null = null;

    constructor(target: Object3D, animations: AnimationClip[]) {
        super(target);

        this._mixer = this._generateMixer();
        this._actions = this._generateActions(animations);
    }

    private _generateMixer(): AnimationMixer {
        return new AnimationMixer(this._target);
    }

    private _generateActions(animations: AnimationClip[]): Map<string, AnimationAction> {
        return new Map(animations.map((clip) => [clip.name, this._mixer.clipAction(clip)]));
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._mixer.stopAllAction();
        this._currentAction = null;
    }

    public play(animationId: AnimationId, fadeDuration: number = AnimationThreeBehavior._DEFAULT_FADE_DURATION): void {
        const newAction = this._getAction(animationId);
        if (newAction === this._currentAction) return;

        const oldAction = this._currentAction;

        newAction.reset();
        newAction.play();
        if (oldAction) newAction.crossFadeFrom(oldAction, fadeDuration);
        this._currentAction = newAction;
    }

    private _getAction(animationId: AnimationId): AnimationAction {
        const action = this._actions.get(animationId);
        if (!action) {
            throw new Error(
                `[AnimationThreeBehavior]: Animation '${animationId}' not found on '${this._target.name}'. Available animations: ${[...this._actions.keys()].join(', ')}`
            );
        }
        return action;
    }

    public override update(dt: number): void {
        this._mixer.update(dt);
    }

    public override setupDebug(folder: FolderApi): void {
        const animationFolder = folder.addFolder({ title: 'Animation', expanded: false });
        animationFolder.addBinding(this, 'isEnabled');
    }
}
