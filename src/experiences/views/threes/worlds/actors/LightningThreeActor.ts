import { DebugSectionId } from '@/constants/DebugSectionId';
import { ThreeLayerId } from '@/constants/ThreeLayerId';
import DebugManager from '@/managers/DebugManager';
import StormModel from '@/models/StormModel';
import ViewpointModel from '@/models/ViewpointModel';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import SceneDepthThreeShader from '@/shaders/threes/SceneDepthThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import {
    AddEquation,
    Color,
    CustomBlending,
    InstancedBufferAttribute,
    InstancedMesh,
    MathUtils,
    MaxEquation,
    OneFactor,
    PlaneGeometry,
    ZeroFactor,
} from 'three';
import {
    cameraPosition,
    cross,
    float,
    instancedBufferAttribute,
    max,
    mix,
    modelWorldMatrixInverse,
    positionLocal,
    renderGroup,
    smoothstep,
    step,
    uniform,
    uv,
    vec2,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface LightningParams {
    spread: number;
    minDistance: number;
    maxDistance: number;
    topElevation: number;
    lighthouseViewElevation: number;
    lean: number;
    roughness: number;
    branches: number;
    branchLength: number;
    width: number;
    topFade: number;
}

interface SegmentNodes {
    start: Node<'vec4'>;
    end: Node<'vec4'>;
    length: Node<'float'>;
    halfWidth: Node<'float'>;
}

interface BoltPoint {
    x: number;
    y: number;
    z: number;
}

export default class LightningThreeActor extends ThreeActorBase {
    private static readonly _MAIN_SEGMENTS: number = 32;
    private static readonly _BRANCH_SEGMENTS: number = 8;
    private static readonly _MAX_BRANCHES: number = 6;
    private static readonly _MAX_SEGMENTS: number =
        LightningThreeActor._MAIN_SEGMENTS + LightningThreeActor._MAX_BRANCHES * LightningThreeActor._BRANCH_SEGMENTS;
    private static readonly _RENDER_ORDER: number = 1;
    private static readonly _FOOT_DEPTH: number = 2;
    private static readonly _VERTICAL_JITTER: number = 0.25;
    private static readonly _BRANCH_START_MIN: number = 0.15;
    private static readonly _BRANCH_START_MAX: number = 0.7;
    private static readonly _BRANCH_MIN_LENGTH_RATIO: number = 0.4;
    private static readonly _BRANCH_DROP: number = 0.7;
    private static readonly _BRANCH_MIN_ANGLE: number = Math.PI / 4;
    private static readonly _BRANCH_START_WIDTH: number = 0.8;
    private static readonly _BRANCH_END_WIDTH: number = 0.45;
    private static readonly _BRANCH_BRIGHTNESS: number = 0.55;
    private static readonly _DEFAULT_BOLT_COLOR: number = 0xe6ebff;
    private static readonly _DEFAULT_BOLT_STRENGTH: number = 3;
    private static readonly _DEFAULT_CORE_WIDTH: number = 0.2;
    private static readonly _DEFAULT_GLOW: number = 0.15;
    private static readonly _DEFAULT_GLOW_FALLOFF: number = 2;
    private static readonly _DEFAULT_FOOT_VISIBILITY: number = 0.35;
    private static readonly _DEFAULT_PARAMS: LightningParams = {
        spread: 20,
        minDistance: 300,
        maxDistance: 600,
        topElevation: 12,
        lighthouseViewElevation: 30,
        lean: 0.15,
        roughness: 0.5,
        branches: 4,
        branchLength: 0.45,
        width: 0.02,
        topFade: 0.08,
    };

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _params: LightningParams = { ...LightningThreeActor._DEFAULT_PARAMS };
    private readonly _boltColor: UniformNode<'color', Color> = uniform(
        new Color(LightningThreeActor._DEFAULT_BOLT_COLOR)
    );
    private readonly _boltStrength: UniformNode<'float', number> = uniform(LightningThreeActor._DEFAULT_BOLT_STRENGTH);
    private readonly _coreWidth: UniformNode<'float', number> = uniform(LightningThreeActor._DEFAULT_CORE_WIDTH);
    private readonly _glow: UniformNode<'float', number> = uniform(LightningThreeActor._DEFAULT_GLOW);
    private readonly _glowFalloff: UniformNode<'float', number> = uniform(LightningThreeActor._DEFAULT_GLOW_FALLOFF);
    private readonly _footVisibility: UniformNode<'float', number> = uniform(
        LightningThreeActor._DEFAULT_FOOT_VISIBILITY
    );
    private readonly _flash: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _starts = new InstancedBufferAttribute(new Float32Array(LightningThreeActor._MAX_SEGMENTS * 4), 4);
    private readonly _ends = new InstancedBufferAttribute(new Float32Array(LightningThreeActor._MAX_SEGMENTS * 4), 4);
    private readonly _brightnesses = new InstancedBufferAttribute(
        new Float32Array(LightningThreeActor._MAX_SEGMENTS * 2),
        2
    );
    private readonly _mainPoints: BoltPoint[] = LightningThreeActor._GeneratePoints(LightningThreeActor._MAIN_SEGMENTS);
    private readonly _branchPoints: BoltPoint[] = LightningThreeActor._GeneratePoints(
        LightningThreeActor._BRANCH_SEGMENTS
    );
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private _segmentCount = 0;

    constructor(noisyFog: NoisyFogThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private static _GeneratePoints(segments: number): BoltPoint[] {
        return Array.from({ length: segments + 1 }, () => ({ x: 0, y: 0, z: 0 }));
    }

    private static _GetPoint(points: readonly BoltPoint[], index: number): BoltPoint {
        const point = points[index];
        if (!point) throw new Error(`[LightningThreeActor]: no bolt point at index ${index}`);
        return point;
    }

    private _generateGeometry(): PlaneGeometry {
        return new PlaneGeometry(1, 1);
    }

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({
            transparent: true,
            depthWrite: false,
            blending: CustomBlending,
            blendEquation: MaxEquation,
            blendSrc: OneFactor,
            blendDst: OneFactor,
            blendEquationAlpha: AddEquation,
            blendSrcAlpha: ZeroFactor,
            blendDstAlpha: OneFactor,
            fog: false,
        });
        const start = instancedBufferAttribute<'vec4'>(this._starts, 'vec4');
        const end = instancedBufferAttribute<'vec4'>(this._ends, 'vec4');
        const length = end.xyz.sub(start.xyz).length();
        const segment: SegmentNodes = { start, end, length, halfWidth: max(start.w, end.w).mul(0.5) };
        material.positionNode = this._generatePositionNode(segment);
        material.colorNode = this._generateColorNode(segment);
        return material;
    }

    private _generatePositionNode({ start, end, length, halfWidth }: SegmentNodes): Node<'vec3'> {
        const direction = end.xyz.sub(start.xyz).div(length);
        const along = positionLocal.y
            .add(0.5)
            .mul(length.add(halfWidth.mul(2)))
            .sub(halfWidth);
        const center = start.xyz.add(direction.mul(along));
        const camera = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
        const side = cross(direction, camera.sub(center)).normalize();
        return center.add(side.mul(positionLocal.x).mul(halfWidth.mul(2)));
    }

    private _generateColorNode({ start, end, length, halfWidth }: SegmentNodes): Node<'vec3'> {
        const along = uv()
            .y.mul(length.add(halfWidth.mul(2)))
            .sub(halfWidth);
        const across = uv().x.sub(0.5).mul(halfWidth.mul(2));
        const ratio = along.div(length).clamp(0, 1);
        const beyond = max(along.negate(), along.sub(length)).max(0);
        const distance = vec2(across, beyond)
            .length()
            .div(mix(start.w, end.w, ratio).mul(0.5));
        const core = float(1).sub(smoothstep(0, this._coreWidth, distance));
        const glow = float(1).sub(distance).max(0).pow(this._glowFalloff).mul(this._glow);
        const brightness = instancedBufferAttribute<'vec2'>(this._brightnesses, 'vec2');
        const direction = this._noisyFog.getViewDirectionNode();
        const foot = mix(this._footVisibility, float(1), this._noisyFog.getAboveHorizonNode(direction));
        return this._boltColor
            .mul(core.add(glow))
            .mul(mix(brightness.x, brightness.y, ratio))
            .mul(foot)
            .mul(this._noisyFog.fogZoneWeightNode.oneMinus())
            .mul(step(0, SceneDepthThreeShader.getGapNode()))
            .mul(this._flash.mul(this._boltStrength));
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, LightningThreeActor._MAX_SEGMENTS);
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.layers.set(ThreeLayerId.SOFT);
        mesh.renderOrder = LightningThreeActor._RENDER_ORDER;
        this.add(mesh);
        return mesh;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._mesh.count = 0;
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        StormModel.onStrike.add(this._onStrike);
    }

    private _removeCallbacks(): void {
        StormModel.onStrike.remove(this._onStrike);
    }

    private readonly _onStrike = (): void => {
        this._segmentCount = 0;
        const { spread, minDistance, maxDistance, width } = this._params;
        const bearing = MathUtils.randFloatSpread(spread * 2) * MathUtils.DEG2RAD;
        const distance = MathUtils.randFloat(minDistance, maxDistance);
        this._anchorToViewpoint();
        this._generateMainChannel(bearing, distance);
        this._writeMainChannel(distance * width);
        this._writeBranches(distance * width, bearing);
        this._starts.needsUpdate = true;
        this._ends.needsUpdate = true;
        this._brightnesses.needsUpdate = true;
    };

    private _anchorToViewpoint(): void {
        this._mesh.position.set(ViewpointModel.x, 0, ViewpointModel.z);
        this._mesh.rotation.y = ViewpointModel.heading;
    }

    private _generateMainChannel(bearing: number, distance: number): void {
        const { topElevation, lighthouseViewElevation, lean, roughness } = this._params;
        const elevation = ViewpointModel.isOnLighthouse ? lighthouseViewElevation : topElevation;
        const height = distance * Math.tan(elevation * MathUtils.DEG2RAD);
        const points = this._mainPoints;
        const foot = LightningThreeActor._GetPoint(points, LightningThreeActor._MAIN_SEGMENTS);
        foot.x = Math.sin(bearing) * distance;
        foot.y = -LightningThreeActor._FOOT_DEPTH;
        foot.z = Math.cos(bearing) * distance;
        const top = LightningThreeActor._GetPoint(points, 0);
        top.x = foot.x + MathUtils.randFloatSpread(2) * lean * height;
        top.y = height;
        top.z = foot.z + MathUtils.randFloatSpread(2) * lean * height;
        LightningThreeActor._Displace(points, roughness);
    }

    private _writeMainChannel(width: number): void {
        const points = this._mainPoints;
        const segments = LightningThreeActor._MAIN_SEGMENTS;
        const fadeSegments = Math.max(1, Math.round(segments * this._params.topFade));
        for (let i = 0; i < segments; i++) {
            const startBrightness = Math.min(1, i / fadeSegments);
            const endBrightness = Math.min(1, (i + 1) / fadeSegments);
            this._writeSegment(
                LightningThreeActor._GetPoint(points, i),
                LightningThreeActor._GetPoint(points, i + 1),
                width,
                width,
                startBrightness,
                endBrightness
            );
        }
    }

    private _writeBranches(mainWidth: number, bearing: number): void {
        const { branches, branchLength, roughness } = this._params;
        const count = Math.min(LightningThreeActor._MAX_BRANCHES, MathUtils.randInt(1, branches));
        const mainHeight = LightningThreeActor._GetPoint(this._mainPoints, 0).y;
        for (let i = 0; i < count; i++) {
            const forkRatio = MathUtils.randFloat(
                LightningThreeActor._BRANCH_START_MIN,
                LightningThreeActor._BRANCH_START_MAX
            );
            const forkIndex = Math.round(forkRatio * LightningThreeActor._MAIN_SEGMENTS);
            const fork = LightningThreeActor._GetPoint(this._mainPoints, forkIndex);
            const length =
                mainHeight * branchLength * MathUtils.randFloat(LightningThreeActor._BRANCH_MIN_LENGTH_RATIO, 1);
            const side = Math.random() < 0.5 ? -1 : 1;
            const angle = bearing + side * MathUtils.randFloat(LightningThreeActor._BRANCH_MIN_ANGLE, Math.PI / 2);
            this._generateBranch(fork, angle, Math.min(length, fork.y), roughness);
            this._writeBranch(mainWidth);
        }
    }

    private _generateBranch(fork: BoltPoint, angle: number, length: number, roughness: number): void {
        const points = this._branchPoints;
        const reach = length * Math.sqrt(1 - LightningThreeActor._BRANCH_DROP ** 2);
        const start = LightningThreeActor._GetPoint(points, 0);
        start.x = fork.x;
        start.y = fork.y;
        start.z = fork.z;
        const tip = LightningThreeActor._GetPoint(points, LightningThreeActor._BRANCH_SEGMENTS);
        tip.x = fork.x + Math.sin(angle) * reach;
        tip.y = fork.y - length * LightningThreeActor._BRANCH_DROP;
        tip.z = fork.z + Math.cos(angle) * reach;
        LightningThreeActor._Displace(points, roughness);
    }

    private _writeBranch(mainWidth: number): void {
        const points = this._branchPoints;
        const segments = LightningThreeActor._BRANCH_SEGMENTS;
        const startWidth = mainWidth * LightningThreeActor._BRANCH_START_WIDTH;
        const endWidth = mainWidth * LightningThreeActor._BRANCH_END_WIDTH;
        const brightness = LightningThreeActor._BRANCH_BRIGHTNESS;
        for (let i = 0; i < segments; i++) {
            const from = i / segments;
            const to = (i + 1) / segments;
            this._writeSegment(
                LightningThreeActor._GetPoint(points, i),
                LightningThreeActor._GetPoint(points, i + 1),
                MathUtils.lerp(startWidth, endWidth, from),
                MathUtils.lerp(startWidth, endWidth, to),
                brightness * (1 - from),
                brightness * (1 - to)
            );
        }
    }

    private static _Displace(points: BoltPoint[], roughness: number): void {
        const segments = points.length - 1;
        for (let step = segments / 2; step >= 1; step /= 2) {
            for (let i = step; i < segments; i += step * 2) {
                const before = LightningThreeActor._GetPoint(points, i - step);
                const after = LightningThreeActor._GetPoint(points, i + step);
                const offset = Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z) * roughness;
                const point = LightningThreeActor._GetPoint(points, i);
                point.x = (before.x + after.x) / 2 + MathUtils.randFloatSpread(offset);
                point.y =
                    (before.y + after.y) / 2 + MathUtils.randFloatSpread(offset * LightningThreeActor._VERTICAL_JITTER);
                point.z = (before.z + after.z) / 2 + MathUtils.randFloatSpread(offset);
            }
        }
    }

    private _writeSegment(
        start: BoltPoint,
        end: BoltPoint,
        startWidth: number,
        endWidth: number,
        startBrightness: number,
        endBrightness: number
    ): void {
        const index = this._segmentCount;
        this._starts.setXYZW(index, start.x, start.y, start.z, startWidth);
        this._ends.setXYZW(index, end.x, end.y, end.z, endWidth);
        this._brightnesses.setXY(index, startBrightness, endBrightness);
        this._segmentCount++;
    }

    public override update(dt: number): void {
        super.update(dt);
        const flash = StormModel.flash;
        this._flash.value = flash;
        this._mesh.count = flash > 0 ? this._segmentCount : 0;
        if (ViewpointModel.isOnLighthouse) this._anchorToViewpoint();
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const lightningFolder = folder.addFolder({ title: 'Lightning', expanded: false });
        super.setupDebug(lightningFolder);
        lightningFolder.addBinding(this._mesh, 'count', { readonly: true });
        const sectionFolder = DebugManager.getSectionFolder(DebugSectionId.TYPHOON, 'Lightning');
        const boltsFolder = sectionFolder.addFolder({ title: 'Bolts', expanded: false });
        boltsFolder.addBinding(this._boltColor, 'value', { label: 'boltColor', color: { type: 'float' } });
        boltsFolder.addBinding(this._boltStrength, 'value', { label: 'boltStrength', min: 0, max: 10, step: 0.1 });
        boltsFolder.addBinding(this._coreWidth, 'value', { label: 'coreWidth', min: 0.01, max: 1, step: 0.01 });
        boltsFolder.addBinding(this._glow, 'value', { label: 'glow', min: 0, max: 2, step: 0.01 });
        boltsFolder.addBinding(this._glowFalloff, 'value', { label: 'glowFalloff', min: 0.5, max: 10, step: 0.1 });
        boltsFolder.addBinding(this._params, 'width', { min: 0.002, max: 0.1, step: 0.001 });
        boltsFolder.addBinding(this._params, 'branches', { min: 1, max: LightningThreeActor._MAX_BRANCHES, step: 1 });
        boltsFolder.addBinding(this._params, 'roughness', { min: 0, max: 1, step: 0.01 });
        const detailsFolder = boltsFolder.addFolder({ title: 'Bolts details', expanded: false });
        detailsFolder.addBinding(this._params, 'spread', { min: 0, max: 90, step: 1 });
        detailsFolder.addBinding(this._params, 'minDistance', { min: 50, max: 900, step: 10 });
        detailsFolder.addBinding(this._params, 'maxDistance', { min: 50, max: 900, step: 10 });
        detailsFolder.addBinding(this._params, 'topElevation', { min: 1, max: 45, step: 0.5 });
        detailsFolder.addBinding(this._params, 'lighthouseViewElevation', { min: 1, max: 60, step: 0.5 });
        detailsFolder.addBinding(this._params, 'lean', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'branchLength', { min: 0.05, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'topFade', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._footVisibility, 'value', {
            label: 'footVisibility',
            min: 0,
            max: 1,
            step: 0.01,
        });
    }
}
