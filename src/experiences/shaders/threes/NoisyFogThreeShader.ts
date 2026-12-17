import { ZoneId } from '@/constants/ZoneId';
import GameModel from '@/models/GameModel';
import StormModel from '@/models/StormModel';
import ViewpointModel from '@/models/ViewpointModel';
import ZoneModel from '@/models/ZoneModel';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type GhostLightsThreeShader from '@/shaders/threes/GhostLightsThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import { Color, MathUtils, Vector3, type Data3DTexture, type DataTexture } from 'three';
import {
    atan,
    cameraPosition,
    dot,
    exp,
    float,
    fog,
    Fn,
    If,
    mix,
    positionView,
    positionWorld,
    renderGroup,
    smoothstep,
    texture,
    texture3D,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface GlowColors {
    storm: Color;
    stormCore: Color;
    lit: Color;
    litCore: Color;
}

interface FogColors {
    base: Color;
    fogZone: Color;
}

interface NoisyFogParams {
    density: number;
    noiseScale: number;
    verticalScale: number;
    driftX: number;
    driftY: number;
    driftZ: number;
    noiseStrength: number;
    colorVariation: number;
    haze: number;
    hazeFalloff: number;
    beamClear: number;
    fogZoneDensity: number;
    fogZoneBeamClear: number;
    scatter: number;
    fogZoneScatter: number;
    glowStrength: number;
    glowSharpness: number;
    glowCoreStrength: number;
    glowCoreSharpness: number;
    glowRise: number;
    glowSky: number;
    glowHorizonFade: number;
    fogZoneGlowStrength: number;
    fogZoneGlowSharpness: number;
    cloudErosion: number;
    cloudThickness: number;
    cloudRelief: number;
    cloudAmbient: number;
    cloudGlow: number;
    cloudSilver: number;
    cloudFlash: number;
    cloudLitSharpness: number;
    bankTop: number;
    bankCover: number;
    bankDrift: number;
    puffHeight: number;
    puffCover: number;
    puffDrift: number;
    lighthouseViewClouds: number;
    glowNear: number;
    glowFar: number;
    fogZoneGlowNear: number;
    fogZoneGlowFar: number;
    lanternClear: number;
    lanternGlow: number;
}

interface CloudRing {
    tiles: number;
    height: Node<'float'>;
    cover: Node<'float'>;
    drift: Node<'float'>;
}

export default class NoisyFogThreeShader {
    private static readonly _DEFAULT_COLOR: number = 0x050505;
    private static readonly _DEFAULT_FOG_ZONE_COLOR: number = 0x1a1a1a;
    private static readonly _DEFAULT_GLOW_COLOR: number = 0xff1408;
    private static readonly _DEFAULT_GLOW_CORE_COLOR: number = 0xff3a1e;
    private static readonly _DEFAULT_LIT_GLOW_COLOR: number = 0xa0a0a0;
    private static readonly _DEFAULT_LIT_GLOW_CORE_COLOR: number = 0xc8c8c8;
    private static readonly _DEFAULT_FLASH_COLOR: number = 0x2a2e36;
    private static readonly _DEFAULT_CLOUD_COLOR: number = 0x808080;
    private static readonly _LOST_FADE_START: number = 0.7;
    private static readonly _WATERLINE_LANTERN_GLOW: number = 0.2;
    private static readonly _WATERLINE_GLOW_BOTTOM: number = 0.4;
    private static readonly _WATERLINE_GLOW_TOP: number = 3;
    private static readonly _CLOUD_TEXTURE_SIZE: number = 256;
    private static readonly _CLOUD_SEED: number = 7;
    private static readonly _CLOUD_RELIEF_MIN: number = 0.15;
    private static readonly _CLOUD_RELIEF_MAX: number = 2;
    private static readonly _CLOUD_BELLY_SHADE: number = 0.4;
    private static readonly _CLOUD_BILLOW_SHADE: number = 0.8;
    private static readonly _CLOUD_DENSITY: number = 3;
    private static readonly _CLOUD_BACKLIGHT_SCATTER: number = 0.6;
    private static readonly _CLOUD_GAP_SKY: number = 0.3;
    private static readonly _CLOUD_DETAIL_SCALE: number = 4;
    private static readonly _CLOUD_BASE: number = 0.015;
    private static readonly _CLOUD_OPACITY: number = 0.85;
    private static readonly _CLOUD_RELIEF_STEP: number = 0.04;
    private static readonly _CLOUD_BASE_LIGHT: number = 1.4;
    private static readonly _CLOUD_TOP_LIGHT: number = 0.5;
    private static readonly _CLOUD_LIGHT_ELEVATION: number = 0.8;
    private static readonly _BANK_TILES: number = 3;
    private static readonly _PUFF_TILES: number = 8;
    private static readonly _HORIZON_EDGE_BELOW: number = -0.01;
    private static readonly _HORIZON_EDGE_ABOVE: number = 0.04;
    private static readonly _NOISE_TEXTURE_SIZE: number = 32;
    private static readonly _NOISE_PERIOD: number = 4;
    private static readonly _NOISE_OCTAVES: number = 3;
    private static readonly _NOISE_SEED: number = 3;
    private static readonly _DEFAULT_PARAMS: NoisyFogParams = {
        density: 0.09,
        noiseScale: 0.1,
        verticalScale: 2.4,
        driftX: 0.06,
        driftY: -0.02,
        driftZ: 0.035,
        noiseStrength: 0.9,
        colorVariation: 0.3,
        haze: 0.22,
        hazeFalloff: 0.1,
        beamClear: 0.6,
        fogZoneDensity: 1.8,
        fogZoneBeamClear: 0.35,
        scatter: 0.1,
        fogZoneScatter: 0.22,
        glowStrength: 0.25,
        glowSharpness: 50,
        glowCoreStrength: 0.8,
        glowCoreSharpness: 2500,
        glowRise: 0.06,
        glowSky: 0.12,
        glowHorizonFade: 0.08,
        fogZoneGlowStrength: 0.25,
        fogZoneGlowSharpness: 40000,
        cloudErosion: 0.4,
        cloudThickness: 8,
        cloudRelief: 8,
        cloudAmbient: 0.6,
        cloudGlow: 2.5,
        cloudSilver: 2,
        cloudFlash: 2,
        cloudLitSharpness: 40,
        bankTop: 0.8,
        bankCover: 0.97,
        bankDrift: 0.002,
        puffHeight: 0.25,
        puffCover: 1,
        puffDrift: 0.012,
        lighthouseViewClouds: 0,
        glowNear: 15,
        glowFar: 90,
        fogZoneGlowNear: 5,
        fogZoneGlowFar: 25,
        lanternClear: 0.4,
        lanternGlow: 0.8,
    };

    private readonly _params: NoisyFogParams = { ...NoisyFogThreeShader._DEFAULT_PARAMS };
    private readonly _colors: FogColors = {
        base: new Color(NoisyFogThreeShader._DEFAULT_COLOR),
        fogZone: new Color(NoisyFogThreeShader._DEFAULT_FOG_ZONE_COLOR),
    };
    private readonly _glowColors: GlowColors = {
        storm: new Color(NoisyFogThreeShader._DEFAULT_GLOW_COLOR),
        stormCore: new Color(NoisyFogThreeShader._DEFAULT_GLOW_CORE_COLOR),
        lit: new Color(NoisyFogThreeShader._DEFAULT_LIT_GLOW_COLOR),
        litCore: new Color(NoisyFogThreeShader._DEFAULT_LIT_GLOW_CORE_COLOR),
    };
    private readonly _color: UniformNode<'color', Color> = uniform(
        new Color(NoisyFogThreeShader._DEFAULT_COLOR)
    ).setGroup(renderGroup);
    private readonly _density: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _fogZoneWeight: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _time: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _noiseScale: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _drift: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _noiseStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _colorVariation: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _haze: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _hazeFalloff: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _beamClear: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _scatter: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _glowColor: UniformNode<'color', Color> = uniform(
        new Color(NoisyFogThreeShader._DEFAULT_GLOW_COLOR)
    ).setGroup(renderGroup);
    private readonly _glowStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _flashColor: UniformNode<'color', Color> = uniform(
        new Color(NoisyFogThreeShader._DEFAULT_FLASH_COLOR)
    ).setGroup(renderGroup);
    private readonly _flash: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _glowSharpness: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _glowCoreColor: UniformNode<'color', Color> = uniform(
        new Color(NoisyFogThreeShader._DEFAULT_GLOW_CORE_COLOR)
    ).setGroup(renderGroup);
    private readonly _glowCoreStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _glowCoreSharpness: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _glowRise: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _glowSky: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _glowHorizonFade: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _cloudErosion: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _cloudThickness: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _cloudRelief: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _cloudAmbient: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _cloudGlow: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _cloudSilver: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _cloudFlash: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _cloudColor: UniformNode<'color', Color> = uniform(
        new Color(NoisyFogThreeShader._DEFAULT_CLOUD_COLOR)
    ).setGroup(renderGroup);
    private readonly _cloudLitSharpness: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _bankTop: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _bankCover: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _bankDrift: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _puffHeight: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _puffCover: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _puffDrift: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _cloudVisibility: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _glowNear: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _glowFar: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _fogZoneGlowStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _fogZoneGlowSharpness: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _glowCenter: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _lanternClear: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _lanternGlow: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _ghostLights: GhostLightsThreeShader;
    private readonly _noiseTexture: Data3DTexture;
    private readonly _cloudTexture: DataTexture;
    private readonly _node: Node;

    constructor(lampBeam: LampBeamThreeShader, lantern: LanternThreeShader, ghostLights: GhostLightsThreeShader) {
        this._lampBeam = lampBeam;
        this._lantern = lantern;
        this._ghostLights = ghostLights;
        this._applyParams();
        this._noiseTexture = this._generateNoiseTexture();
        this._cloudTexture = this._generateCloudTexture();
        this._node = this._generateNode();
    }

    private _applyParams(): void {
        const params = this._params;
        this._noiseScale.value.set(params.noiseScale, params.noiseScale * params.verticalScale, params.noiseScale);
        this._drift.value.set(params.driftX, params.driftY, params.driftZ);
        this._noiseStrength.value = params.noiseStrength;
        this._colorVariation.value = params.colorVariation;
        this._haze.value = params.haze;
        this._hazeFalloff.value = params.hazeFalloff;
        this._glowStrength.value = params.glowStrength;
        this._glowSharpness.value = params.glowSharpness;
        this._glowCoreStrength.value = params.glowCoreStrength;
        this._glowCoreSharpness.value = params.glowCoreSharpness;
        this._glowRise.value = params.glowRise;
        this._glowSky.value = params.glowSky;
        this._glowHorizonFade.value = params.glowHorizonFade;
        this._fogZoneGlowStrength.value = params.fogZoneGlowStrength;
        this._fogZoneGlowSharpness.value = params.fogZoneGlowSharpness;
        this._cloudErosion.value = params.cloudErosion;
        this._cloudThickness.value = params.cloudThickness;
        this._cloudRelief.value = params.cloudRelief;
        this._cloudAmbient.value = params.cloudAmbient;
        this._cloudGlow.value = params.cloudGlow;
        this._cloudSilver.value = params.cloudSilver;
        this._cloudFlash.value = params.cloudFlash;
        this._cloudLitSharpness.value = params.cloudLitSharpness;
        this._bankTop.value = params.bankTop;
        this._bankCover.value = params.bankCover;
        this._bankDrift.value = params.bankDrift;
        this._puffHeight.value = params.puffHeight;
        this._puffCover.value = params.puffCover;
        this._puffDrift.value = params.puffDrift;
        this._lanternClear.value = params.lanternClear;
        this._lanternGlow.value = params.lanternGlow;
    }

    private _generateNoiseTexture(): Data3DTexture {
        return NoiseTextureUtils.CreateFractal3D(
            NoisyFogThreeShader._NOISE_TEXTURE_SIZE,
            NoisyFogThreeShader._NOISE_PERIOD,
            NoisyFogThreeShader._NOISE_OCTAVES,
            NoisyFogThreeShader._NOISE_SEED
        );
    }

    private _generateCloudTexture(): DataTexture {
        return NoiseTextureUtils.CreateClouds(NoisyFogThreeShader._CLOUD_TEXTURE_SIZE, NoisyFogThreeShader._CLOUD_SEED);
    }

    public getNoiseNode(position: Node<'vec3'>): Node<'float'> {
        return texture3D(this._noiseTexture, position.div(NoisyFogThreeShader._NOISE_PERIOD)).level(float(0)).r;
    }

    public getViewDirectionNode(): Node<'vec3'> {
        return positionWorld.sub(cameraPosition).normalize();
    }

    public getAboveHorizonNode(direction: Node<'vec3'>): Node<'float'> {
        return smoothstep(
            NoisyFogThreeShader._HORIZON_EDGE_BELOW,
            NoisyFogThreeShader._HORIZON_EDGE_ABOVE,
            direction.y
        );
    }

    public getGlowNode(direction: Node<'vec3'>): Node<'vec3'> {
        return this._getSkyGlowNode(direction)
            .mul(this._fogZoneWeight.oneMinus())
            .add(this._getFogZoneGlowNode(direction));
    }

    private _getFogZoneGlowNode(direction: Node<'vec3'>): Node<'vec3'> {
        const lightDirection = this._glowCenter.sub(cameraPosition).normalize();
        const halo = dot(direction, lightDirection).max(0).pow(this._fogZoneGlowSharpness);
        return this._glowColor.mul(halo.mul(this._fogZoneGlowStrength).mul(this._fogZoneWeight));
    }

    private _getSkyGlowNode(direction: Node<'vec3'>): Node<'vec3'> {
        const lightDirection = this._glowCenter.sub(cameraPosition).normalize();
        const skyDirection = lightDirection.add(vec3(0, this._glowRise, 0)).normalize();
        const facing = dot(direction, skyDirection).max(0);
        const halo = facing.pow(this._glowSharpness).mul(this._glowStrength);
        const ambientColor = mix(this._cloudColor, this._glowColor, facing.pow(this._cloudLitSharpness));
        const core = this._glowCoreColor
            .mul(this._glowCoreStrength)
            .mul(dot(direction, lightDirection).max(0).pow(this._glowCoreSharpness))
            .mul(this.getAboveHorizonNode(direction));
        return this._getCloudsNode(direction, halo, ambientColor)
            .mul(smoothstep(NoisyFogThreeShader._HORIZON_EDGE_BELOW, this._glowHorizonFade, direction.y))
            .add(core);
    }

    private _getCloudsNode(
        direction: Node<'vec3'>,
        backlight: Node<'float'>,
        ambientColor: Node<'vec3'>
    ): Node<'vec3'> {
        const bank = this._getRingNode(direction, backlight, ambientColor, {
            tiles: NoisyFogThreeShader._BANK_TILES,
            height: this._bankTop,
            cover: this._bankCover,
            drift: this._bankDrift,
        });
        const puffs = this._getRingNode(direction, backlight, ambientColor, {
            tiles: NoisyFogThreeShader._PUFF_TILES,
            height: this._puffHeight,
            cover: this._puffCover,
            drift: this._puffDrift,
        });
        const gap = ambientColor
            .mul(this._glowSky.mul(NoisyFogThreeShader._CLOUD_GAP_SKY))
            .add(this._glowColor.mul(backlight));
        const bankCover = bank.a.mul(this._cloudVisibility);
        const overcastFlash = this._flashColor
            .mul(this._flash.mul(this._cloudFlash))
            .mul(float(1).sub(this._cloudVisibility));
        return mix(mix(gap, bank.rgb, bankCover), puffs.rgb, puffs.a.mul(this._cloudVisibility)).add(overcastFlash);
    }

    private _getRingNode(
        direction: Node<'vec3'>,
        backlight: Node<'float'>,
        ambientColor: Node<'vec3'>,
        ring: CloudRing
    ): Node<'vec4'> {
        const turn = ring.tiles / (Math.PI * 2);
        const drift = vec2(this._time.mul(ring.drift), 0);
        const uv = vec2(atan(direction.x, direction.z), direction.y).mul(turn).add(drift);
        const shape = this._getRingShapeNode(this._sampleCloudsNode(uv, float(0)).r, direction.y, ring);
        const detailUv = uv.mul(NoisyFogThreeShader._CLOUD_DETAIL_SCALE).add(drift);
        const detail = this._sampleCloudsNode(detailUv, float(0)).g;
        const base = smoothstep(0, NoisyFogThreeShader._CLOUD_BASE, direction.y);
        const density = this._getErodedNode(shape, detail).mul(base);
        const step = ring.height.mul(NoisyFogThreeShader._CLOUD_RELIEF_STEP);
        const below = this._sampleCloudsNode(uv.sub(vec2(0, step.mul(turn))), float(0)).r;
        const relief = shape
            .sub(this._getRingShapeNode(below, direction.y.sub(step), ring))
            .mul(this._cloudRelief)
            .add(1)
            .clamp(NoisyFogThreeShader._CLOUD_RELIEF_MIN, NoisyFogThreeShader._CLOUD_RELIEF_MAX);
        const height = mix(
            float(NoisyFogThreeShader._CLOUD_BASE_LIGHT),
            float(NoisyFogThreeShader._CLOUD_TOP_LIGHT),
            direction.y.div(NoisyFogThreeShader._CLOUD_LIGHT_ELEVATION).clamp(0, 1)
        );
        const shade = relief.mul(this._getBillowShadeNode(detail)).mul(height);
        const layer = this._getCloudLayerNode(density, backlight, ambientColor, shade);
        return vec4(layer.rgb, layer.a.mul(NoisyFogThreeShader._CLOUD_OPACITY));
    }

    private _getRingShapeNode(shape: Node<'float'>, elevation: Node<'float'>, ring: CloudRing): Node<'float'> {
        return this._getCoverageNode(shape.sub(elevation.div(ring.height)), ring.cover);
    }

    private _getCloudLayerNode(
        density: Node<'float'>,
        backlight: Node<'float'>,
        ambientColor: Node<'vec3'>,
        shade: Node<'float'>
    ): Node<'vec4'> {
        const transmittance = exp(density.mul(this._cloudThickness).negate());
        const belly = float(1).sub(density.mul(NoisyFogThreeShader._CLOUD_BELLY_SHADE));
        const ambient = this._glowSky.mul(this._cloudAmbient).mul(belly).add(this._glowSky.mul(this._cloudGlow));
        const silver = backlight.mul(
            this._cloudSilver.mul(transmittance).add(NoisyFogThreeShader._CLOUD_BACKLIGHT_SCATTER)
        );
        const color = ambientColor
            .mul(ambient)
            .add(this._glowColor.mul(silver))
            .mul(shade)
            .add(this._flashColor.mul(this._flash.mul(this._cloudFlash)));
        return vec4(color, float(1).sub(transmittance));
    }

    private _getBillowShadeNode(detail: Node<'float'>): Node<'float'> {
        return mix(float(1).sub(NoisyFogThreeShader._CLOUD_BILLOW_SHADE), float(1), detail);
    }

    private _getCoverageNode(shape: Node<'float'>, cover: Node<'float'>): Node<'float'> {
        return shape.sub(float(1).sub(cover)).div(cover).clamp(0, 1);
    }

    private _getErodedNode(shape: Node<'float'>, detail: Node<'float'>): Node<'float'> {
        const erosion = float(1).sub(detail).mul(this._cloudErosion);
        return shape.sub(erosion).div(float(1).sub(erosion)).max(0).mul(NoisyFogThreeShader._CLOUD_DENSITY);
    }

    private _sampleCloudsNode(uv: Node<'vec2'>, lod: Node<'float'>): Node<'vec4'> {
        return texture(this._cloudTexture, uv).level(lod);
    }

    public getVisibilityNode(): Node<'float'> {
        const noise = this.getDriftingNoiseNode(positionWorld.mul(this._noiseScale));
        const light = this._lampBeam.getLightNode(positionWorld);
        const lantern = this._lantern.getFalloffNode(positionWorld);
        return float(1).sub(this._getFactorNode(noise, light, lantern));
    }

    public getLostInFogNode(): Node<'float'> {
        const fadeStart = this._glowFar.mul(NoisyFogThreeShader._LOST_FADE_START);
        return smoothstep(fadeStart, this._glowFar, positionView.z.negate());
    }

    public getDriftingNoiseNode(position: Node<'vec3'>): Node<'float'> {
        return this.getNoiseNode(position.add(this._drift.mul(this._time)));
    }

    private _generateNode(): Node {
        const noise = this.getDriftingNoiseNode(positionWorld.mul(this._noiseScale));
        const light = this._lampBeam.getLightNode(positionWorld);
        const lantern = this._lantern.getFalloffNode(positionWorld);
        const factor = this._getFactorNode(noise, light, lantern);
        const tint = float(1).add(this._colorVariation.mul(noise.sub(0.5)).mul(float(1).sub(factor)));
        const viewDirection = this.getViewDirectionNode();
        const glowBuildUp = smoothstep(this._glowNear, this._glowFar, positionView.z.negate());
        const glow = this._getHorizonGlowNode(viewDirection, glowBuildUp);
        const lanternGlow = lantern
            .add(this._ghostLights.getFalloffNode(positionWorld))
            .mul(this._lanternGlow)
            .mul(
                mix(
                    float(NoisyFogThreeShader._WATERLINE_LANTERN_GLOW),
                    float(1),
                    smoothstep(
                        NoisyFogThreeShader._WATERLINE_GLOW_BOTTOM,
                        NoisyFogThreeShader._WATERLINE_GLOW_TOP,
                        positionWorld.y
                    )
                )
            );
        const scatter = light.max(lanternGlow).mul(this._scatter).mul(noise.mul(2));
        return fog(this._color.mul(tint).add(glow).add(scatter).add(this.flashNode), factor);
    }

    private _getHorizonGlowNode(direction: Node<'vec3'>, buildUp: Node<'float'>): Node<'vec3'> {
        return Fn(() => {
            const glow = this._getFogZoneGlowNode(direction).toVar();
            If(direction.y.greaterThan(NoisyFogThreeShader._HORIZON_EDGE_BELOW), () => {
                glow.addAssign(this._getSkyGlowNode(direction).mul(this._fogZoneWeight.oneMinus()));
            });
            return glow.mul(buildUp);
        })();
    }

    private _getFactorNode(noise: Node<'float'>, light: Node<'float'>, lantern: Node<'float'>): Node<'float'> {
        const depth = positionView.z.negate().mul(float(1).add(this._noiseStrength.mul(noise.sub(0.5))));
        const distanceFactor = mix(
            this._getDistanceFactorNode(depth),
            this._getDistanceFactorNode(depth.mul(float(1).sub(this._beamClear))),
            light
        );
        const haze = exp(positionWorld.y.max(0).negate().mul(this._hazeFalloff));
        return distanceFactor
            .add(haze.mul(noise).mul(this._haze))
            .clamp(0, 1)
            .mul(float(1).sub(lantern.mul(this._lanternClear)));
    }

    private _getDistanceFactorNode(depth: Node<'float'>): Node<'float'> {
        const densityDepth = this._density.mul(depth);
        return float(1).sub(exp(densityDepth.mul(densityDepth).negate()));
    }

    public setGlowCenter(position: Vector3): void {
        this._glowCenter.value.copy(position);
    }

    private _applyGlowColors(): void {
        const isLit = GameModel.isLighthouseLit;
        this._glowColor.value.copy(isLit ? this._glowColors.lit : this._glowColors.storm);
        this._glowCoreColor.value.copy(isLit ? this._glowColors.litCore : this._glowColors.stormCore);
    }

    private _applyFogZone(fogWeight: number): void {
        const params = this._params;
        this._fogZoneWeight.value = fogWeight;
        this._color.value.lerpColors(this._colors.base, this._colors.fogZone, fogWeight);
        this._density.value = params.density * MathUtils.lerp(1, params.fogZoneDensity, fogWeight);
        this._beamClear.value = MathUtils.lerp(params.beamClear, params.fogZoneBeamClear, fogWeight);
        this._scatter.value = MathUtils.lerp(params.scatter, params.fogZoneScatter, fogWeight);
        this._glowNear.value = MathUtils.lerp(params.glowNear, params.fogZoneGlowNear, fogWeight);
        this._glowFar.value = MathUtils.lerp(params.glowFar, params.fogZoneGlowFar, fogWeight);
    }

    public update(time: number): void {
        const fogWeight = ZoneModel.getBoatWeight(ZoneId.FOG);
        this._time.value = time;
        this._applyFogZone(fogWeight);
        this._flash.value = StormModel.flash;
        this._cloudVisibility.value = ViewpointModel.isOnLighthouse ? this._params.lighthouseViewClouds : 1;
        this._applyGlowColors();
    }

    public dispose(): void {
        this._noiseTexture.dispose();
        this._cloudTexture.dispose();
    }

    public setupDebug(folder: FolderApi): void {
        const fogFolder = folder.addFolder({ title: 'Noisy Fog', expanded: false });
        fogFolder.addBinding(this._colors, 'base', { label: 'color', color: { type: 'float' } });
        fogFolder.addBinding(this._colors, 'fogZone', { label: 'fogZoneColor', color: { type: 'float' } });
        fogFolder.addBinding(this._params, 'density', { min: 0, max: 0.2, step: 0.001 });
        fogFolder.addBinding(this._params, 'noiseScale', { min: 0.01, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'verticalScale', { min: 0.1, max: 10, step: 0.1 });
        fogFolder.addBinding(this._params, 'noiseStrength', { min: 0, max: 2, step: 0.01 });
        fogFolder.addBinding(this._params, 'colorVariation', { min: 0, max: 2, step: 0.01 });
        fogFolder.addBinding(this._params, 'haze', { min: 0, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'hazeFalloff', { min: 0, max: 2, step: 0.01 });
        fogFolder.addBinding(this._params, 'beamClear', { min: 0, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'fogZoneDensity', { min: 1, max: 5, step: 0.05 });
        fogFolder.addBinding(this._params, 'fogZoneBeamClear', { min: 0, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'scatter', { min: 0, max: 0.5, step: 0.005 });
        fogFolder.addBinding(this._params, 'fogZoneScatter', { min: 0, max: 0.5, step: 0.005 });
        fogFolder.addBinding(this._glowColors, 'storm', { label: 'glowColor', color: { type: 'float' } });
        fogFolder.addBinding(this._glowColors, 'lit', { label: 'litGlowColor', color: { type: 'float' } });
        fogFolder.addBinding(this._flashColor, 'value', { label: 'flashColor', color: { type: 'float' } });
        fogFolder.addBinding(this._params, 'glowStrength', { min: 0, max: 2, step: 0.01 });
        fogFolder.addBinding(this._params, 'glowSharpness', { min: 1, max: 200, step: 1 });
        fogFolder.addBinding(this._glowColors, 'stormCore', { label: 'glowCoreColor', color: { type: 'float' } });
        fogFolder.addBinding(this._glowColors, 'litCore', { label: 'litGlowCoreColor', color: { type: 'float' } });
        fogFolder.addBinding(this._params, 'glowCoreStrength', { min: 0, max: 4, step: 0.01 });
        fogFolder.addBinding(this._params, 'glowCoreSharpness', { min: 10, max: 5000, step: 10 });
        fogFolder.addBinding(this._params, 'glowRise', { min: 0, max: 0.5, step: 0.005 });
        fogFolder.addBinding(this._params, 'glowSky', { min: 0, max: 1, step: 0.005 });
        fogFolder.addBinding(this._params, 'glowHorizonFade', { min: 0.01, max: 0.5, step: 0.005 });
        fogFolder.addBinding(this._params, 'fogZoneGlowStrength', { min: 0, max: 2, step: 0.005 });
        fogFolder.addBinding(this._params, 'fogZoneGlowSharpness', { min: 1, max: 100000, step: 100 });
        fogFolder.addBinding(this._params, 'cloudErosion', { min: 0, max: 0.9, step: 0.01 });
        fogFolder.addBinding(this._params, 'cloudThickness', { min: 0, max: 10, step: 0.1 });
        fogFolder.addBinding(this._params, 'cloudRelief', { min: 0, max: 10, step: 0.1 });
        fogFolder.addBinding(this._params, 'cloudAmbient', { min: 0, max: 3, step: 0.01 });
        fogFolder.addBinding(this._params, 'cloudGlow', { min: 0, max: 10, step: 0.05 });
        fogFolder.addBinding(this._params, 'cloudSilver', { min: 0, max: 5, step: 0.05 });
        fogFolder.addBinding(this._params, 'cloudFlash', { min: 0, max: 10, step: 0.1 });
        fogFolder.addBinding(this._cloudColor, 'value', { label: 'cloudColor', color: { type: 'float' } });
        fogFolder.addBinding(this._params, 'cloudLitSharpness', { min: 1, max: 200, step: 1 });
        fogFolder.addBinding(this._params, 'bankTop', { min: 0.01, max: 2, step: 0.005 });
        fogFolder.addBinding(this._params, 'bankCover', { min: 0.05, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'bankDrift', { min: 0, max: 0.02, step: 0.0005 });
        fogFolder.addBinding(this._params, 'puffHeight', { min: 0.01, max: 0.3, step: 0.005 });
        fogFolder.addBinding(this._params, 'puffCover', { min: 0.05, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'puffDrift', { min: 0, max: 0.05, step: 0.0005 });
        fogFolder.addBinding(this._params, 'lighthouseViewClouds', { min: 0, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'glowNear', { min: 0, max: 200, step: 1 });
        fogFolder.addBinding(this._params, 'glowFar', { min: 1, max: 400, step: 1 });
        fogFolder.addBinding(this._params, 'fogZoneGlowNear', { min: 0, max: 200, step: 1 });
        fogFolder.addBinding(this._params, 'fogZoneGlowFar', { min: 1, max: 400, step: 1 });
        fogFolder.addBinding(this._params, 'lanternClear', { min: 0, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'lanternGlow', { min: 0, max: 1, step: 0.01 });
        fogFolder.on('change', () => this._applyParams());
    }

    public get node(): Node {
        return this._node;
    }

    public get color(): Color {
        return this._color.value;
    }

    public get colorNode(): UniformNode<'color', Color> {
        return this._color;
    }

    public get flashNode(): Node<'vec3'> {
        return this._flashColor.mul(this._flash);
    }

    public get densityNode(): UniformNode<'float', number> {
        return this._density;
    }

    public get fogZoneWeightNode(): UniformNode<'float', number> {
        return this._fogZoneWeight;
    }

    public get glowCenterNode(): UniformNode<'vec3', Vector3> {
        return this._glowCenter;
    }

    public get glowColorNode(): UniformNode<'color', Color> {
        return this._glowColor;
    }
}
