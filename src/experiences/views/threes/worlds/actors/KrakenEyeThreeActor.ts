import { DebugSectionId } from '@/constants/DebugSectionId';
import { ThreeLayerId } from '@/constants/ThreeLayerId';
import DebugManager from '@/managers/DebugManager';
import KrakenModel from '@/models/KrakenModel';
import type FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import SceneDepthThreeShader from '@/shaders/threes/SceneDepthThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import {
    AddEquation,
    Color,
    CustomBlending,
    InstancedMesh,
    Matrix4,
    MaxEquation,
    OneFactor,
    PlaneGeometry,
    Vector3,
    ZeroFactor,
} from 'three';
import { atan, cos, exp, float, length, max, sin, smoothstep, step, uniform, uv, vec2, vec3 } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class KrakenEyeThreeActor extends ThreeActorBase {
    private static readonly _RENDER_ORDER: number = 1;
    private static readonly _SEGMENTS: number = 64;
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);
    private static readonly _MIN_GLOW: number = 0.001;
    private static readonly _DEFAULT_COLOR: number = 0xdc171f;
    private static readonly _DEFAULT_HALF_WIDTH: number = 10;
    private static readonly _DEFAULT_QUAD_SCALE: number = 1.8;
    private static readonly _DEFAULT_ASPECT: number = 0.45;
    private static readonly _DEFAULT_LID_CURVE: number = 0.8;
    private static readonly _DEFAULT_EDGE_SOFTNESS: number = 0.12;
    private static readonly _DEFAULT_IRIS_RADIUS: number = 0.42;
    private static readonly _DEFAULT_PUPIL_WIDTH: number = 0.07;
    private static readonly _DEFAULT_PUPIL_HEIGHT: number = 0.38;
    private static readonly _DEFAULT_SCLERA: number = 0.1;
    private static readonly _DEFAULT_STRIATION_COUNT: number = 26;
    private static readonly _DEFAULT_STRIATION: number = 0.35;
    private static readonly _DEFAULT_INTENSITY: number = 0.9;
    private static readonly _DEFAULT_HALO: number = 0.6;
    private static readonly _DEFAULT_HALO_FALLOFF: number = 2.2;
    private static readonly _DEFAULT_GAZE_DRIFT: number = 0.05;
    private static readonly _GAZE_SPEED: number = 0.6;
    private static readonly _DEFAULT_LIFT: number = 0.15;
    private static readonly _DEFAULT_DEPTH_TINT: number = 0.7;
    private static readonly _DEFAULT_RIPPLE_AMOUNT: number = 0.03;
    private static readonly _DEFAULT_RIPPLE_FREQUENCY: number = 7;
    private static readonly _DEFAULT_RIPPLE_SPEED: number = 1.3;

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _foam: FoamThreeShader;
    private readonly _matrix = new Matrix4();
    private readonly _xAxis = new Vector3();
    private readonly _zAxis = new Vector3();
    private readonly _openness: UniformNode<'float', number> = uniform(0);
    private readonly _pulse: UniformNode<'float', number> = uniform(0);
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(KrakenEyeThreeActor._DEFAULT_COLOR));
    private readonly _halfWidth: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_HALF_WIDTH);
    private readonly _quadScale: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_QUAD_SCALE);
    private readonly _aspect: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_ASPECT);
    private readonly _lidCurve: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_LID_CURVE);
    private readonly _edgeSoftness: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_EDGE_SOFTNESS);
    private readonly _irisRadius: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_IRIS_RADIUS);
    private readonly _pupilWidth: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_PUPIL_WIDTH);
    private readonly _pupilHeight: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_PUPIL_HEIGHT);
    private readonly _sclera: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_SCLERA);
    private readonly _striationCount: UniformNode<'float', number> = uniform(
        KrakenEyeThreeActor._DEFAULT_STRIATION_COUNT
    );
    private readonly _striation: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_STRIATION);
    private readonly _intensity: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_INTENSITY);
    private readonly _halo: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_HALO);
    private readonly _haloFalloff: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_HALO_FALLOFF);
    private readonly _gazeDrift: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_GAZE_DRIFT);
    private readonly _lift: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_LIFT);
    private readonly _depthTint: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_DEPTH_TINT);
    private readonly _rippleAmount: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_RIPPLE_AMOUNT);
    private readonly _rippleFrequency: UniformNode<'float', number> = uniform(
        KrakenEyeThreeActor._DEFAULT_RIPPLE_FREQUENCY
    );
    private readonly _rippleSpeed: UniformNode<'float', number> = uniform(KrakenEyeThreeActor._DEFAULT_RIPPLE_SPEED);
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;

    constructor(noisyFog: NoisyFogThreeShader, foam: FoamThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._foam = foam;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): PlaneGeometry {
        const segments = KrakenEyeThreeActor._SEGMENTS;
        const geometry = new PlaneGeometry(2, 2, segments, segments);
        geometry.rotateX(-Math.PI / 2);
        return geometry;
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
        material.positionNode = this._generatePositionNode();
        material.colorNode = this._generateColorNode();
        return material;
    }

    private _generatePositionNode(): Node<'vec3'> {
        return this._foam.getPositionNode().add(vec3(0, this._lift, 0));
    }

    private _generateColorNode(): Node<'vec3'> {
        const flat = uv().mul(2).sub(1).mul(this._quadScale);
        const ripplePhase = this._time.mul(this._rippleSpeed);
        const ripple = vec2(
            sin(flat.y.mul(this._rippleFrequency).add(ripplePhase)),
            sin(flat.x.mul(this._rippleFrequency.mul(0.8)).sub(ripplePhase.mul(1.2)))
        ).mul(this._rippleAmount);
        const point = flat.add(ripple);
        const lid = this._openness.mul(this._aspect).mul(float(1).sub(point.x.mul(point.x)).max(0).pow(this._lidCurve));
        const inside = smoothstep(0, this._edgeSoftness, lid.sub(point.y.abs()));
        const gaze = vec2(
            sin(this._time.mul(KrakenEyeThreeActor._GAZE_SPEED)),
            cos(this._time.mul(KrakenEyeThreeActor._GAZE_SPEED * 0.7))
        ).mul(this._gazeDrift);
        const fromIris = point.sub(gaze);
        const irisDistance = length(fromIris);
        const iris = float(1).sub(smoothstep(this._irisRadius.mul(0.85), this._irisRadius, irisDistance));
        const angle = atan(fromIris.y, fromIris.x);
        const grain = this._noisyFog.getNoiseNode(vec3(fromIris.mul(6), this._time.mul(0.1)));
        const striation = sin(angle.mul(this._striationCount).add(grain.mul(6)))
            .mul(0.5)
            .add(0.5)
            .mul(this._striation)
            .oneMinus();
        const irisShade = iris.mul(striation).mul(float(1).sub(irisDistance.div(this._irisRadius).mul(0.4)));
        const pupilWidth = this._pupilWidth.mul(float(1.5).sub(this._openness.mul(0.5)));
        const pupil = float(1).sub(
            smoothstep(0.8, 1, length(vec2(fromIris.x.div(pupilWidth), fromIris.y.div(this._pupilHeight))))
        );
        const eye = inside.mul(max(this._sclera, irisShade)).mul(pupil.oneMinus());
        const glow = max(this._openness, this._pulse.mul(0.4));
        const halo = exp(
            length(vec2(point.x, point.y.div(this._aspect)))
                .mul(this._haloFalloff)
                .negate()
        )
            .mul(this._halo)
            .mul(glow);
        const visible = step(0, SceneDepthThreeShader.getGapNode());
        return this._color.mul(eye.mul(this._intensity).add(halo)).mul(this._depthTint).mul(visible);
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, 1);
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.layers.set(ThreeLayerId.SOFT);
        mesh.renderOrder = KrakenEyeThreeActor._RENDER_ORDER;
        this.add(mesh);
        return mesh;
    }

    public override update(dt: number): void {
        super.update(dt);
        const openness = KrakenModel.eyeOpenness;
        const pulse = KrakenModel.eyePulse;
        const isShown = openness > KrakenEyeThreeActor._MIN_GLOW || pulse > KrakenEyeThreeActor._MIN_GLOW;
        this._mesh.count = isShown ? 1 : 0;
        if (!isShown) return;
        this._time.value += dt;
        this._openness.value = openness;
        this._pulse.value = pulse;
        this._place();
    }

    private _place(): void {
        const size = this._halfWidth.value * this._quadScale.value;
        const forwardX = Math.sin(KrakenModel.eyeHeading);
        const forwardZ = Math.cos(KrakenModel.eyeHeading);
        this._xAxis.set(forwardZ * size, 0, -forwardX * size);
        this._zAxis.set(forwardX * size, 0, forwardZ * size);
        this._matrix
            .makeBasis(this._xAxis, KrakenEyeThreeActor._UP, this._zAxis)
            .setPosition(KrakenModel.eyeX, 0, KrakenModel.eyeZ);
        this._mesh.setMatrixAt(0, this._matrix);
        this._mesh.instanceMatrix.needsUpdate = true;
    }

    public override dispose(): void {
        this._material.dispose();
        this._geometry.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const eyeFolder = DebugManager.getSectionFolder(DebugSectionId.KRAKEN, 'Kraken eye');
        eyeFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        eyeFolder.addBinding(this._intensity, 'value', { label: 'intensity', min: 0, max: 5, step: 0.01 });
        eyeFolder.addBinding(this._halo, 'value', { label: 'halo', min: 0, max: 3, step: 0.01 });
        eyeFolder.addBinding(this._depthTint, 'value', { label: 'depthTint', min: 0, max: 2, step: 0.01 });
        eyeFolder.addBinding(this._halfWidth, 'value', { label: 'halfWidth', min: 1, max: 40, step: 0.1 });
        const detailsFolder = eyeFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._aspect, 'value', { label: 'aspect', min: 0.1, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._lidCurve, 'value', { label: 'lidCurve', min: 0.1, max: 3, step: 0.01 });
        detailsFolder.addBinding(this._edgeSoftness, 'value', {
            label: 'edgeSoftness',
            min: 0.001,
            max: 0.3,
            step: 0.001,
        });
        detailsFolder.addBinding(this._irisRadius, 'value', { label: 'irisRadius', min: 0.05, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._pupilWidth, 'value', { label: 'pupilWidth', min: 0, max: 0.5, step: 0.005 });
        detailsFolder.addBinding(this._pupilHeight, 'value', { label: 'pupilHeight', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._sclera, 'value', { label: 'sclera', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._striationCount, 'value', {
            label: 'striationCount',
            min: 0,
            max: 80,
            step: 1,
        });
        detailsFolder.addBinding(this._striation, 'value', { label: 'striation', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._haloFalloff, 'value', { label: 'haloFalloff', min: 0.1, max: 10, step: 0.1 });
        detailsFolder.addBinding(this._gazeDrift, 'value', { label: 'gazeDrift', min: 0, max: 0.3, step: 0.005 });
        detailsFolder.addBinding(this._quadScale, 'value', { label: 'quadScale', min: 1, max: 4, step: 0.01 });
        detailsFolder.addBinding(this._lift, 'value', { label: 'lift', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._rippleAmount, 'value', { label: 'rippleAmount', min: 0, max: 0.2, step: 0.001 });
        detailsFolder.addBinding(this._rippleFrequency, 'value', {
            label: 'rippleFrequency',
            min: 0,
            max: 30,
            step: 0.1,
        });
        detailsFolder.addBinding(this._rippleSpeed, 'value', { label: 'rippleSpeed', min: 0, max: 10, step: 0.05 });
    }
}
