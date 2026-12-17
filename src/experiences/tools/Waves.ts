import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import { MathUtils, Vector2, Vector4 } from 'three';
import { cos, dot, float, sin, step, uniform, vec2, vec3 } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';

interface WavesParams {
    windDirection: number;
    spread: number;
    longestWavelength: number;
    shortestWavelength: number;
    heightRatio: number;
    steepness: number;
    timeScale: number;
    whirlpoolDepth: number;
    whirlpoolEye: number;
}

interface WaveUniforms {
    shape: UniformNode<'vec4', Vector4>;
    timing: UniformNode<'vec2', Vector2>;
}

export interface WaveSurface {
    displacement: Node<'vec3'>;
    normal: Node<'vec3'>;
    fold: Node<'float'>;
    crest: Node<'float'>;
}

export default class Waves {
    private static readonly _GRAVITY: number = 9.81;
    private static readonly _DIRECTION_OFFSETS: readonly number[] = [0, -0.7, 0.45, -0.3, 0.85, -0.95, 0.2, 0.6];
    private static readonly _PHASE_OFFSETS: readonly number[] = [0, 1.7, 4.1, 2.9, 0.6, 5.3, 3.7, 1.1];
    private static readonly _MAX_STEEPNESS: number = 0.95;
    private static readonly _INVERSE_ITERATIONS: number = 3;
    private static readonly _DEFAULT_PARAMS: WavesParams = {
        windDirection: 20,
        spread: 50,
        longestWavelength: 32,
        shortestWavelength: 2.5,
        heightRatio: 0.0065,
        steepness: 0.75,
        timeScale: 0.8,
        whirlpoolDepth: 5,
        whirlpoolEye: 4,
    };

    private readonly _params: WavesParams = { ...Waves._DEFAULT_PARAMS };
    private readonly _waveUniforms: WaveUniforms[] = Waves._DIRECTION_OFFSETS.map(() => ({
        shape: uniform(new Vector4()),
        timing: uniform(new Vector2()),
    }));
    private readonly _time = uniform(0);
    private readonly _swell = uniform(1);
    private readonly _windAngle = uniform(0);
    private readonly _chop = uniform(0);
    private readonly _amplitudeSum = uniform(1);
    private readonly _whirlpool: UniformNode<'vec4', Vector4> = uniform(new Vector4());
    private readonly _whirlpoolDepth = uniform(0);
    private readonly _whirlpoolEye = uniform(1);

    constructor() {
        this._applyParams();
    }

    private _applyParams(): void {
        const { windDirection, spread, longestWavelength, shortestWavelength, heightRatio, timeScale } = this._params;
        this._windAngle.value = windDirection * MathUtils.DEG2RAD;
        const count = this._waveUniforms.length;
        let amplitudeSum = 0;
        this._waveUniforms.forEach((waveUniforms, index) => {
            const angle = (windDirection + spread * (Waves._DIRECTION_OFFSETS[index] ?? 0)) * MathUtils.DEG2RAD;
            const wavelength = longestWavelength * (shortestWavelength / longestWavelength) ** (index / (count - 1));
            const wavenumber = (Math.PI * 2) / wavelength;
            const amplitude = wavelength * heightRatio;
            waveUniforms.shape.value.set(Math.sin(angle), Math.cos(angle), amplitude, wavenumber);
            waveUniforms.timing.value.set(
                Math.sqrt(Waves._GRAVITY * wavenumber) * timeScale,
                Waves._PHASE_OFFSETS[index] ?? 0
            );
            amplitudeSum += amplitude;
        });
        this._amplitudeSum.value = amplitudeSum;
        this._whirlpoolDepth.value = this._params.whirlpoolDepth;
        this._whirlpoolEye.value = this._params.whirlpoolEye;
    }

    private _getPhaseNode(waveUniforms: WaveUniforms, positionXZ: Node<'vec2'>): Node<'float'> {
        return waveUniforms.shape.w
            .mul(dot(waveUniforms.shape.xy, positionXZ))
            .sub(waveUniforms.timing.x.mul(this._time))
            .add(waveUniforms.timing.y);
    }

    private _getPhase(waveUniforms: WaveUniforms, x: number, z: number, time: number): number {
        const shape = waveUniforms.shape.value;
        const timing = waveUniforms.timing.value;
        return shape.w * (shape.x * x + shape.y * z) - timing.x * time + timing.y;
    }

    private _getWhirlpoolHeightNode(positionXZ: Node<'vec2'>): Node<'float'> {
        const offset = positionXZ.sub(this._whirlpool.xy);
        const eyeSquared = this._whirlpoolEye.mul(this._whirlpoolEye);
        const edge = eyeSquared.div(this._whirlpool.z.mul(this._whirlpool.z).add(eyeSquared));
        const profile = eyeSquared.div(dot(offset, offset).add(eyeSquared)).sub(edge).max(0);
        return profile.mul(this._whirlpoolDepth).mul(this._whirlpool.w).negate();
    }

    private _getWhirlpoolSlopeNode(positionXZ: Node<'vec2'>): Node<'vec2'> {
        const offset = positionXZ.sub(this._whirlpool.xy);
        const distanceSquared = dot(offset, offset);
        const eyeSquared = this._whirlpoolEye.mul(this._whirlpoolEye);
        const spread = distanceSquared.add(eyeSquared);
        const inside = step(distanceSquared, this._whirlpool.z.mul(this._whirlpool.z));
        const strength = eyeSquared.mul(2).mul(this._whirlpoolDepth).mul(this._whirlpool.w).mul(inside);
        return offset.mul(strength.div(spread.mul(spread)));
    }

    private _getWhirlpoolHeight(x: number, z: number): number {
        const { x: centerX, y: centerZ, z: radius, w: strength } = this._whirlpool.value;
        if (strength === 0) return 0;
        const eyeSquared = this._params.whirlpoolEye ** 2;
        const distanceSquared = (x - centerX) ** 2 + (z - centerZ) ** 2;
        const edge = eyeSquared / (radius * radius + eyeSquared);
        const profile = Math.max(0, eyeSquared / (distanceSquared + eyeSquared) - edge);
        return -profile * this._params.whirlpoolDepth * strength;
    }

    public getHeightNode(positionXZ: Node<'vec2'>): Node<'float'> {
        let height: Node<'float'> = float(0);
        for (const waveUniforms of this._waveUniforms) {
            height = height.add(waveUniforms.shape.z.mul(sin(this._getPhaseNode(waveUniforms, positionXZ))));
        }
        return height.mul(this._swell).add(this._getWhirlpoolHeightNode(positionXZ));
    }

    public getSurfaceHeightNode(positionXZ: Node<'vec2'>): Node<'float'> {
        let gridXZ: Node<'vec2'> = positionXZ;
        for (let iteration = 0; iteration < Waves._INVERSE_ITERATIONS; iteration++) {
            gridXZ = positionXZ.sub(this._getOffsetNode(gridXZ));
        }
        return this.getHeightNode(gridXZ);
    }

    private _getOffsetNode(gridXZ: Node<'vec2'>): Node<'vec2'> {
        let offset: Node<'vec2'> = vec2(0);
        for (const waveUniforms of this._waveUniforms) {
            const phase = this._getPhaseNode(waveUniforms, gridXZ);
            offset = offset.add(waveUniforms.shape.xy.mul(this._chop.div(waveUniforms.shape.w).mul(cos(phase))));
        }
        return offset;
    }

    public getSurface(gridXZ: Node<'vec2'>): WaveSurface {
        let offset: Node<'vec2'> = vec2(0);
        let slopeX: Node<'float'> = float(0);
        let slopeZ: Node<'float'> = float(0);
        let height: Node<'float'> = float(0);
        let stretchX: Node<'float'> = float(0);
        let stretchZ: Node<'float'> = float(0);
        let shear: Node<'float'> = float(0);
        for (const waveUniforms of this._waveUniforms) {
            const phase = this._getPhaseNode(waveUniforms, gridXZ);
            const sine = sin(phase);
            const cosine = cos(phase);
            const directionX = waveUniforms.shape.x;
            const directionZ = waveUniforms.shape.y;
            const slope = waveUniforms.shape.z.mul(waveUniforms.shape.w).mul(this._swell).mul(cosine);
            const crest = this._chop.mul(sine);
            offset = offset.add(waveUniforms.shape.xy.mul(this._chop.div(waveUniforms.shape.w).mul(cosine)));
            slopeX = slopeX.add(directionX.mul(slope));
            slopeZ = slopeZ.add(directionZ.mul(slope));
            height = height.add(waveUniforms.shape.z.mul(sine));
            stretchX = stretchX.add(crest.mul(directionX.mul(directionX)));
            stretchZ = stretchZ.add(crest.mul(directionZ.mul(directionZ)));
            shear = shear.add(crest.mul(directionX.mul(directionZ)));
        }
        const lift = stretchX.add(stretchZ);
        const jacobian = float(1).sub(stretchX).mul(float(1).sub(stretchZ)).sub(shear.mul(shear));
        const whirlpoolSlope = this._getWhirlpoolSlopeNode(gridXZ);
        return {
            displacement: vec3(offset.x, height.mul(this._swell).add(this._getWhirlpoolHeightNode(gridXZ)), offset.y),
            normal: vec3(
                slopeX.add(whirlpoolSlope.x).negate(),
                float(1).sub(lift),
                slopeZ.add(whirlpoolSlope.y).negate()
            ).normalize(),
            fold: float(1).sub(jacobian),
            crest: height.div(this._amplitudeSum),
        };
    }

    public getHeightAt(x: number, z: number, time: number): number {
        let gridX = x;
        let gridZ = z;
        for (let iteration = 0; iteration < Waves._INVERSE_ITERATIONS; iteration++) {
            let offsetX = 0;
            let offsetZ = 0;
            for (const waveUniforms of this._waveUniforms) {
                const shape = waveUniforms.shape.value;
                const horizontal =
                    (this._chop.value / shape.w) * Math.cos(this._getPhase(waveUniforms, gridX, gridZ, time));
                offsetX += shape.x * horizontal;
                offsetZ += shape.y * horizontal;
            }
            gridX = x - offsetX;
            gridZ = z - offsetZ;
        }
        let height = 0;
        for (const waveUniforms of this._waveUniforms) {
            height += waveUniforms.shape.value.z * Math.sin(this._getPhase(waveUniforms, gridX, gridZ, time));
        }
        return height * this._swell.value + this._getWhirlpoolHeight(gridX, gridZ);
    }

    public setWindAngle(angle: number): void {
        this._params.windDirection = angle * MathUtils.RAD2DEG;
        this._applyParams();
    }

    public setWhirlpool(x: number, z: number, radius: number, strength: number): void {
        this._whirlpool.value.set(x, z, radius, strength);
    }

    public update(time: number, swell: number): void {
        this._time.value = time;
        this._swell.value = swell;
        this._chop.value = Math.min(this._params.steepness * swell, Waves._MAX_STEEPNESS) / this._waveUniforms.length;
    }

    private readonly _onParamChange = (): void => {
        this._applyParams();
    };

    public setupDebug(): void {
        const swellFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Swell');
        swellFolder
            .addBinding(this._params, 'heightRatio', { min: 0, max: 0.03, step: 0.0005 })
            .on('change', this._onParamChange);
        swellFolder
            .addBinding(this._params, 'steepness', { min: 0, max: 1, step: 0.01 })
            .on('change', this._onParamChange);
        swellFolder
            .addBinding(this._params, 'timeScale', { min: 0, max: 3, step: 0.05 })
            .on('change', this._onParamChange);
        swellFolder
            .addBinding(this._params, 'windDirection', { min: -180, max: 180, step: 1 })
            .on('change', this._onParamChange);
        const detailsFolder = swellFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'spread', { min: 0, max: 90, step: 1 });
        detailsFolder.addBinding(this._params, 'longestWavelength', { min: 4, max: 80, step: 0.5 });
        detailsFolder.addBinding(this._params, 'shortestWavelength', { min: 1, max: 20, step: 0.5 });
        detailsFolder.on('change', this._onParamChange);
        const whirlpoolsFolder = DebugManager.getSectionFolder(DebugSectionId.TYPHOON, 'Whirlpools');
        whirlpoolsFolder
            .addBinding(this._params, 'whirlpoolDepth', { min: 0, max: 15, step: 0.1 })
            .on('change', this._onParamChange);
        whirlpoolsFolder
            .addBinding(this._params, 'whirlpoolEye', { min: 0.5, max: 15, step: 0.1 })
            .on('change', this._onParamChange);
    }

    public get timeNode(): UniformNode<'float', number> {
        return this._time;
    }

    public get swellNode(): UniformNode<'float', number> {
        return this._swell;
    }

    public get windAngleNode(): UniformNode<'float', number> {
        return this._windAngle;
    }

    public get whirlpoolNode(): UniformNode<'vec4', Vector4> {
        return this._whirlpool;
    }

    public get whirlpoolEyeNode(): UniformNode<'float', number> {
        return this._whirlpoolEye;
    }
}
