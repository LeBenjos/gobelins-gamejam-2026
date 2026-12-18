import { VideoId } from '@/constants/VideoId';
import { AssetUtils } from '@benjos/cookware';

export interface VideoData {
    path: string;
}

class VideoRegistry {
    private readonly _videos = new Map<VideoId, Readonly<VideoData>>();

    public init(): void {
        this._add(VideoId.JOYSTICK_LEFT_RIGHT, 'videos/joystick-left-right.mp4');
        this._add(VideoId.JOYSTICK_UP_DOWN, 'videos/joystick-up-down.mp4');
        this._add(VideoId.CRANK_ROTATION, 'videos/crank-rotation.mp4');
        this._add(VideoId.CRANK_TILT, 'videos/crank-tilt.mp4');
        this._add(VideoId.CUTSCENE_INTRO, 'videos/cutscene-intro.webm');
        this._add(VideoId.CUTSCENE_OUTRO, 'videos/cutscene-outro.webm');
    }

    private _add(id: VideoId, path: string): void {
        if (this._videos.has(id)) throw new Error(`[VideoRegistry]: Video '${id}' is already registered`);
        this._videos.set(id, { path: AssetUtils.GetPath(path) });
    }

    public get(id: VideoId): Readonly<VideoData> {
        const video = this._videos.get(id);
        if (!video) throw new Error(`[VideoRegistry]: Video '${id}' is not registered`);
        return video;
    }

    public has(id: string): id is VideoId {
        return this._videos.has(id as VideoId);
    }
}

export default new VideoRegistry();
