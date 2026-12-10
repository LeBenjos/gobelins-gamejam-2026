import type { AssetId } from '@/constants/AssetId';
import { AssetType } from '@/constants/AssetType';
import { Action } from '@benjos/cookware';
import {
    EquirectangularReflectionMapping,
    FileLoader,
    LinearSRGBColorSpace,
    RepeatWrapping,
    TextureLoader,
    type ColorSpace,
    type DataTexture,
    type Texture,
    type Wrapping,
} from 'three';
import { DRACO_GLTF_CONFIG, DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FontLoader, type Font, type FontData } from 'three/addons/loaders/FontLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export interface ThreeTextureOptions {
    colorSpace: ColorSpace;
    wrapping?: Wrapping;
}

type ThreeAssetRequest =
    | { type: typeof AssetType.TEXTURE; options: ThreeTextureOptions }
    | { type: typeof AssetType.HDR }
    | { type: typeof AssetType.GLTF }
    | { type: typeof AssetType.FONT };

type ThreeAssetToLoad = ThreeAssetRequest & {
    id: AssetId;
    path: string;
    progress: number;
    isStarted: boolean;
};

export type GltfData = Pick<GLTF, 'scene' | 'animations' | 'cameras' | 'userData'>;

type LoadedThreeAsset =
    | { type: typeof AssetType.TEXTURE; data: Texture }
    | { type: typeof AssetType.HDR; data: DataTexture }
    | { type: typeof AssetType.GLTF; data: GltfData }
    | { type: typeof AssetType.FONT; data: Font };

class ThreeAssetManager {
    private static readonly _DEFAULT_TEXTURE_WRAPPING: Wrapping = RepeatWrapping;
    private static readonly _MAX_PROGRESS_BEFORE_LOAD: number = 0.99;

    private readonly _assets = new Map<AssetId, LoadedThreeAsset>();
    private readonly _declaredPaths = new Map<AssetId, string>();
    private readonly _assetsToLoad: ThreeAssetToLoad[] = [];
    private _expectedAssetsCount = 0;

    private readonly _textureLoader = new TextureLoader();
    private readonly _hdrLoader = new HDRLoader();
    private readonly _gltfLoader = new GLTFLoader();
    private readonly _dracoLoader = new DRACOLoader();
    private readonly _fontFileLoader = new FileLoader<string>();
    private readonly _fontLoader = new FontLoader();

    public readonly onLoad = new Action();
    public readonly onProgress = new Action();
    public readonly onError = new Action<[Error]>();

    public init(): void {
        this._dracoLoader.setDecoderPath(DRACO_GLTF_CONFIG);
        this._gltfLoader.setDRACOLoader(this._dracoLoader);
        this._gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    }

    public addTexture(id: AssetId, path: string, options: ThreeTextureOptions): void {
        this._addAssetToLoad(id, path, { type: AssetType.TEXTURE, options });
    }

    public addHDR(id: AssetId, path: string): void {
        this._addAssetToLoad(id, path, { type: AssetType.HDR });
    }

    public addGltf(id: AssetId, path: string): void {
        this._addAssetToLoad(id, path, { type: AssetType.GLTF });
    }

    public addFont(id: AssetId, path: string): void {
        this._addAssetToLoad(id, path, { type: AssetType.FONT });
    }

    private _addAssetToLoad(id: AssetId, path: string, request: ThreeAssetRequest): void {
        if (this._isAlreadyDeclared(id, path)) return;
        this._declaredPaths.set(id, path);
        this._assetsToLoad.push({
            ...request,
            id,
            path,
            progress: 0,
            isStarted: false,
        });
        this._expectedAssetsCount++;
    }

    private _isAlreadyDeclared(id: AssetId, path: string): boolean {
        const declaredPath = this._declaredPaths.get(id);
        if (declaredPath !== undefined && declaredPath !== path) {
            throw new Error(`[ThreeAssetManager]: Asset '${id}' is already declared with path '${declaredPath}'`);
        }
        return declaredPath !== undefined;
    }

    public beginLoad(): void {
        for (const asset of this._assetsToLoad) {
            if (asset.isStarted) continue;
            asset.isStarted = true;
            switch (asset.type) {
                case AssetType.TEXTURE:
                    this._loadTexture(asset);
                    break;
                case AssetType.HDR:
                    this._loadHDR(asset);
                    break;
                case AssetType.GLTF:
                    this._loadGltf(asset);
                    break;
                case AssetType.FONT:
                    this._loadFont(asset);
                    break;
                default: {
                    const unhandledAsset: never = asset;
                    throw new Error(`[ThreeAssetManager]: Unhandled asset ${JSON.stringify(unhandledAsset)}`);
                }
            }
        }
    }

    public finishLoad(): void {
        this._assetsToLoad.length = 0;
    }

    private _loadTexture(asset: ThreeAssetToLoad & { type: typeof AssetType.TEXTURE }): void {
        const options = asset.options;
        this._textureLoader.load(
            asset.path,
            (texture) => {
                texture.colorSpace = options.colorSpace;
                texture.wrapS = texture.wrapT = options.wrapping ?? ThreeAssetManager._DEFAULT_TEXTURE_WRAPPING;
                this._onLoad(asset, { type: AssetType.TEXTURE, data: texture });
            },
            (event: ProgressEvent) => this._onProgress(asset, event),
            (error: unknown) => this._onError(AssetType.TEXTURE, asset.id, asset.path, error)
        );
    }

    private _loadHDR(asset: ThreeAssetToLoad & { type: typeof AssetType.HDR }): void {
        this._hdrLoader.load(
            asset.path,
            (dataTexture) => {
                dataTexture.mapping = EquirectangularReflectionMapping;
                dataTexture.colorSpace = LinearSRGBColorSpace;
                this._onLoad(asset, { type: AssetType.HDR, data: dataTexture });
            },
            (event: ProgressEvent) => this._onProgress(asset, event),
            (error: unknown) => this._onError(AssetType.HDR, asset.id, asset.path, error)
        );
    }

    private _loadGltf(asset: ThreeAssetToLoad & { type: typeof AssetType.GLTF }): void {
        this._gltfLoader.load(
            asset.path,
            (gltf) =>
                this._onLoad(asset, {
                    type: AssetType.GLTF,
                    data: {
                        scene: gltf.scene,
                        animations: gltf.animations,
                        cameras: gltf.cameras,
                        userData: gltf.userData,
                    },
                }),
            (event: ProgressEvent) => this._onProgress(asset, event),
            (error: unknown) => this._onError(AssetType.GLTF, asset.id, asset.path, error)
        );
    }

    private _loadFont(asset: ThreeAssetToLoad & { type: typeof AssetType.FONT }): void {
        this._fontFileLoader.load(
            asset.path,
            (text) => {
                let font: Font;
                try {
                    font = this._parseFont(text);
                } catch (error) {
                    this._onError(AssetType.FONT, asset.id, asset.path, error);
                    return;
                }
                this._onLoad(asset, { type: AssetType.FONT, data: font });
            },
            (event: ProgressEvent) => this._onProgress(asset, event),
            (error: unknown) => this._onError(AssetType.FONT, asset.id, asset.path, error)
        );
    }

    private _parseFont(text: string): Font {
        const data: unknown = JSON.parse(text);
        if (!ThreeAssetManager._IsFontData(data)) throw new Error('The file is not a typeface.json font');
        return this._fontLoader.parse(data);
    }

    private static _IsFontData(value: unknown): value is FontData {
        return typeof value === 'object' && value !== null && 'glyphs' in value && 'resolution' in value;
    }

    private _onLoad(asset: ThreeAssetToLoad, loadedAsset: LoadedThreeAsset): void {
        asset.progress = 1;
        this._assets.set(asset.id, loadedAsset);
        this.onLoad.execute();
    }

    private _onProgress(asset: ThreeAssetToLoad, event: ProgressEvent): void {
        if (event.lengthComputable && event.total > 0) {
            asset.progress = Math.min(event.loaded / event.total, ThreeAssetManager._MAX_PROGRESS_BEFORE_LOAD);
        }
        this.onProgress.execute();
    }

    private _onError(type: AssetType, id: AssetId, path: string, cause: unknown): void {
        this.onError.execute(
            new Error(`[ThreeAssetManager]: Failed to load ${type} with id '${id}' from path '${path}'`, { cause })
        );
    }

    public getTexture(id: AssetId): Texture {
        const asset = this._assets.get(id);
        if (asset?.type !== AssetType.TEXTURE) throw this._createMissingAssetError('Texture', id);
        return asset.data;
    }

    public getHDR(id: AssetId): DataTexture {
        const asset = this._assets.get(id);
        if (asset?.type !== AssetType.HDR) throw this._createMissingAssetError('HDR', id);
        return asset.data;
    }

    public getGltf(id: AssetId): GltfData {
        const asset = this._assets.get(id);
        if (asset?.type !== AssetType.GLTF) throw this._createMissingAssetError('glTF', id);
        return asset.data;
    }

    public getFont(id: AssetId): Font {
        const asset = this._assets.get(id);
        if (asset?.type !== AssetType.FONT) throw this._createMissingAssetError('Font', id);
        return asset.data;
    }

    private _createMissingAssetError(label: string, id: AssetId): Error {
        if (this._declaredPaths.has(id) && !this._assets.has(id)) {
            return new Error(
                `[ThreeAssetManager]: Asset '${id}' is declared but not loaded yet. Read it in the actors' generation, not in the view constructor.`
            );
        }
        return new Error(`[ThreeAssetManager]: ${label} with id '${id}' not found!`);
    }

    public get isLoaded(): boolean {
        return this._assets.size === this._expectedAssetsCount;
    }

    public get progress(): number {
        if (this._assetsToLoad.length === 0) return 1;
        const progressSum = this._assetsToLoad.reduce((sum, asset) => sum + asset.progress, 0);
        return progressSum / this._assetsToLoad.length;
    }
}

export default new ThreeAssetManager();
