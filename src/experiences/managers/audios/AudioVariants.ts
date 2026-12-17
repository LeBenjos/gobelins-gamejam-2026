import type { SoundId } from '@/constants/SoundId';

export default class AudioVariants {
    private readonly _ids: readonly SoundId[];
    private _lastIndex = -1;

    constructor(ids: readonly SoundId[]) {
        if (ids.length === 0) throw new Error('[AudioVariants]: no sound to pick from');
        this._ids = ids;
    }

    public next(): SoundId {
        const index = this._pickIndex();
        const id = this._ids[index];
        if (!id) throw new Error(`[AudioVariants]: no sound at index ${index}`);
        this._lastIndex = index;
        return id;
    }

    private _pickIndex(): number {
        const count = this._ids.length;
        if (count <= 1) return 0;
        const index = Math.floor(Math.random() * (count - 1));
        return index >= this._lastIndex && this._lastIndex >= 0 ? index + 1 : index;
    }
}
