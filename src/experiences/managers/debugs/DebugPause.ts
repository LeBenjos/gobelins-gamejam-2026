import TickerManager from '@/managers/TickerManager';
import { AnimationPlayState } from '@benjos/spices';

export default class DebugPause {
    private readonly _pausedAnimations: Animation[] = [];

    public toggle(): void {
        if (TickerManager.isRunning) {
            this._pause();
        } else {
            this._play();
        }
    }

    private _pause(): void {
        TickerManager.pause();
        const runningAnimations = document
            .getAnimations()
            .filter((animation) => animation.playState === AnimationPlayState.RUNNING);
        for (const animation of runningAnimations) animation.pause();
        this._pausedAnimations.push(...runningAnimations);
    }

    private _play(): void {
        TickerManager.play();
        for (const animation of this._pausedAnimations) {
            if (animation.playState === AnimationPlayState.PAUSED) animation.play();
        }
        this._pausedAnimations.length = 0;
    }
}
