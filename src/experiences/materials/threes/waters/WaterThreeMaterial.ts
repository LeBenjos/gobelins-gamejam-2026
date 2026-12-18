import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type GhostLightsThreeShader from '@/shaders/threes/GhostLightsThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import type RainRipplesThreeShader from '@/shaders/threes/RainRipplesThreeShader';
import type Waves from '@/tools/Waves';
import type { WaveSurface } from '@/tools/Waves';
import type { OceanBand } from '@/utils/OceanSpectrumUtils';
import { Color, type Texture } from 'three';
import {
    atan,
    cameraPosition,
    cos,
    dFdx,
    dFdy,
    float,
    Fn,
    If,
    log,
    materialRoughness,
    max,
    mix,
    modelWorldMatrix,
    output,
    positionGeometry,
    positionWorld,
    sin,
    smoothstep,
    texture,
    transformNormalToView,
    uniform,
    vec2,
    vec3,
    vec4,
    vertexStage,
} from 'three/tsl';
import {
    MeshStandardNodeMaterial,
    type MeshStandardNodeMaterialParameters,
    type Node,
    type UniformNode,
} from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface Lobe {
    position: Node<'vec3'>;
    radius: Node<'float'>;
    strength: Node<'float'>;
}

interface WaterLook {
    mistSourceRatio: number;
    streakHeight: number;
    streakSourceRadius: number;
    lanternSourceRadius: number;
    lanternRingRatio: number;
    fresnelBase: number;
    fresnelPower: number;
    thicknessBase: number;
    rippleFadeStart: number;
    rippleFadeEnd: number;
    stormRippleBoost: number;
    stormSwellStart: number;
    stormSwellEnd: number;
    roughnessFadeStart: number;
    roughnessFadeEnd: number;
    foamSoftness: number;
    foamTilesPerMeter: number;
    foamDriftSpeed: number;
    foamBreakup: number;
    crestStart: number;
    crestEnd: number;
    hornEdgeFade: number;
    streakCount: number;
    streakLow: number;
    streakHigh: number;
    eyeStart: number;
    eyeEnd: number;
    outerStart: number;
    outerEnd: number;
    collarStart: number;
    collarEnd: number;
    minBreakup: number;
    flowTiles: number;
    flowSpeed: number;
}

type WaterLookUniforms = Record<keyof WaterLook, UniformNode<'float', number>>;

export default class WaterThreeMaterial extends MeshStandardNodeMaterial {
    private static readonly _DEFAULT_DEEP_COLOR: number = 0x040506;
    private static readonly _DEFAULT_SCATTER_COLOR: number = 0x5d6a6c;
    private static readonly _DEFAULT_FOAM_COLOR: number = 0xd0d0d0;
    private static readonly _DEFAULT_FOAM_THRESHOLD: number = 0.55;
    private static readonly _DEFAULT_RIPPLE_STRENGTH: number = 1;
    private static readonly _DEFAULT_RIPPLE_SPEED: number = 0.35;
    private static readonly _DEFAULT_FAR_ROUGHNESS: number = 0.3;
    private static readonly _DEFAULT_SCATTER: number = 0.3;
    private static readonly _DEFAULT_LANTERN_SCATTER: number = 0.08;
    private static readonly _DEFAULT_MIST_LOBE: number = 0.8;
    private static readonly _DEFAULT_STREAK_LOBE: number = 1.5;
    private static readonly _DEFAULT_LANTERN_LOBE: number = 0.05;
    private static readonly _DEFAULT_LAMP_COLOR: number = 0xf4f4f4;
    private static readonly _MIN_LIGHT_DISTANCE: number = 0.5;
    private static readonly _MIN_LIT: number = 0.001;
    private static readonly _MIN_VIEW_HALF_SQUARED: number = 0.05;
    private static readonly _VISIBILITY_FACTOR: number = 0.25;
    private static readonly _WHIRLPOOL_MIN_DISTANCE_SQUARED: number = 0.0001;
    private static readonly _TURN: number = Math.PI * 2;
    private static readonly _DEFAULT_LOOK: WaterLook = {
        mistSourceRatio: 0.8,
        streakHeight: 3,
        streakSourceRadius: 0.5,
        lanternSourceRadius: 1.2,
        lanternRingRatio: 0.3,
        fresnelBase: 0.02,
        fresnelPower: 5,
        thicknessBase: 0.6,
        rippleFadeStart: 30,
        rippleFadeEnd: 90,
        stormRippleBoost: 0.6,
        stormSwellStart: 1.3,
        stormSwellEnd: 2.6,
        roughnessFadeStart: 10,
        roughnessFadeEnd: 60,
        foamSoftness: 0.25,
        foamTilesPerMeter: 0.3,
        foamDriftSpeed: 0.15,
        foamBreakup: 0.5,
        crestStart: -0.2,
        crestEnd: 0.8,
        hornEdgeFade: 8,
        streakCount: 7,
        streakLow: 0.4,
        streakHigh: 0.85,
        eyeStart: 0.4,
        eyeEnd: 1,
        outerStart: 0.45,
        outerEnd: 0.95,
        collarStart: 1.2,
        collarEnd: 2.8,
        minBreakup: 0.4,
        flowTiles: 9,
        flowSpeed: 0.3,
    };
    private static readonly _DEFAULT_WHIRLPOOL_SPIN: number = 1.5;
    private static readonly _DEFAULT_WHIRLPOOL_TWIST: number = 25;
    private static readonly _DEFAULT_WHIRLPOOL_FOAM: number = 1.6;
    private static readonly _DEFAULT_WHIRLPOOL_COLLAR: number = 1;
    private static readonly _DEFAULT_WHIRLPOOL_GLINT: number = 3;
    private static readonly _DEFAULT_PARAMETERS: MeshStandardNodeMaterialParameters = {
        roughness: 0.06,
        metalness: 0,
    };

    private readonly _deepColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_DEEP_COLOR)
    );
    private readonly _scatterColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_SCATTER_COLOR)
    );
    private readonly _foamColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_FOAM_COLOR)
    );
    private readonly _foamThreshold: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_FOAM_THRESHOLD);
    private readonly _rippleStrength: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_RIPPLE_STRENGTH
    );
    private readonly _rippleSpeed: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_RIPPLE_SPEED);
    private readonly _farRoughness: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_FAR_ROUGHNESS);
    private readonly _scatter: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_SCATTER);
    private readonly _lanternScatter: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_LANTERN_SCATTER
    );
    private readonly _mistLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_MIST_LOBE);
    private readonly _streakLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_STREAK_LOBE);
    private readonly _lanternLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_LANTERN_LOBE);
    private readonly _whirlpoolSpin: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_WHIRLPOOL_SPIN);
    private readonly _whirlpoolTwist: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_WHIRLPOOL_TWIST
    );
    private readonly _whirlpoolFoam: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_WHIRLPOOL_FOAM);
    private readonly _whirlpoolCollar: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_WHIRLPOOL_COLLAR
    );
    private readonly _whirlpoolGlint: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_WHIRLPOOL_GLINT
    );
    private readonly _lampColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_LAMP_COLOR)
    );
    private readonly _look: WaterLookUniforms = this._generateLook();
    private readonly _waves: Waves;
    private readonly _waveSurface: WaveSurface;
    private readonly _gridXZ: Node<'vec2'>;
    private readonly _viewDirection: Node<'vec3'>;
    private readonly _cameraDistance: Node<'float'>;
    private readonly _storm: Node<'float'>;
    private readonly _crest: Node<'float'>;
    private readonly _whirlpoolArea: Node<'float'>;
    private readonly _foam: Node<'float'>;
    private readonly _surfaceNormal: Node<'vec3'>;
    private readonly _alpha: Node<'float'>;

    constructor(
        waves: Waves,
        foamMap: Texture,
        bands: OceanBand[],
        lantern: LanternThreeShader,
        ghostLights: GhostLightsThreeShader,
        lampBeam: LampBeamThreeShader,
        horn: HornThreeShader,
        noisyFog: NoisyFogThreeShader,
        rainRipples: RainRipplesThreeShader,
        size: number
    ) {
        super(WaterThreeMaterial._DEFAULT_PARAMETERS);
        this._waves = waves;
        this._waveSurface = waves.getSurface(this._generateGridNode());
        this._gridXZ = vertexStage(this._generateGridNode());
        this._viewDirection = cameraPosition.sub(positionWorld).normalize();
        this._cameraDistance = positionWorld.distance(cameraPosition);
        this._storm = smoothstep(this._look.stormSwellStart, this._look.stormSwellEnd, waves.swellNode);
        this._crest = this._generateCrestNode();
        this._whirlpoolArea = this._generateWhirlpoolAreaNode();
        this._foam = this._generateFoamNode(foamMap);
        this._surfaceNormal = this._generateSurfaceNormalNode(bands);
        this._alpha = this._generateAlphaNode();
        this.positionNode = positionGeometry.add(this._waveSurface.displacement);
        this.colorNode = mix(this._deepColor, this._foamColor, this._foam);
        this.normalNode = transformNormalToView(this._surfaceNormal);
        this.roughnessNode = this._alpha.sqrt();
        this.emissiveNode = this._generateEmissiveNode(lantern, ghostLights, lampBeam, rainRipples);
        this.outputNode = vec4(output.rgb.add(this._generateUnfoggedLightNode(horn, noisyFog, size)), output.a);
    }

    private _generateLook(): WaterLookUniforms {
        const look = {} as WaterLookUniforms;
        for (const key of Object.keys(WaterThreeMaterial._DEFAULT_LOOK) as (keyof WaterLook)[]) {
            look[key] = uniform(WaterThreeMaterial._DEFAULT_LOOK[key]);
        }
        return look;
    }

    private _generateUnfoggedLightNode(
        horn: HornThreeShader,
        noisyFog: NoisyFogThreeShader,
        size: number
    ): Node<'vec3'> {
        const border = positionGeometry.xz.abs();
        const edgeDistance = float(size / 2).sub(max(border.x, border.y));
        const inPlane = smoothstep(0, this._look.hornEdgeFade, edgeDistance);
        const whirlpoolLight = noisyFog.flashNode.add(horn.getRevealNode(positionWorld).min(1));
        const whirlpoolFoam = this._foamColor.mul(this._foam).mul(this._whirlpoolArea).mul(whirlpoolLight);
        return horn.getWaveLightNode(positionWorld).add(whirlpoolFoam).mul(inPlane);
    }

    private _generateGridNode(): Node<'vec2'> {
        return modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz;
    }

    private _generateCrestNode(): Node<'float'> {
        return smoothstep(this._look.crestStart, this._look.crestEnd, vertexStage(this._waveSurface.crest));
    }

    private _generateFoamNode(foamMap: Texture): Node<'float'> {
        return Fn(() => {
            const drift = vec2(0, this._waves.timeNode.mul(this._look.foamDriftSpeed));
            const breakup = texture(foamMap, this._gridXZ.mul(this._look.foamTilesPerMeter).add(drift)).r.toVar();
            const whirlpoolFoam = float(0).toVar();
            If(this._waves.whirlpoolNode.w.greaterThan(0), () => {
                const band = this._generateWhirlpoolBandNode();
                breakup.assign(mix(breakup, this._generateWhirlpoolBreakupNode(foamMap, band), this._whirlpoolArea));
                whirlpoolFoam.assign(this._generateWhirlpoolFoamNode(band, breakup));
            });
            const fold = vertexStage(this._waveSurface.fold)
                .add(breakup.sub(0.5).mul(this._look.foamBreakup))
                .add(whirlpoolFoam);
            return smoothstep(this._foamThreshold, this._foamThreshold.add(this._look.foamSoftness), fold);
        })();
    }

    private _generateWhirlpoolAreaNode(): Node<'float'> {
        const whirlpool = this._waves.whirlpoolNode;
        const eye = this._waves.whirlpoolEyeNode;
        const distance = this._gridXZ.sub(whirlpool.xy).length();
        const inner = smoothstep(eye.mul(this._look.eyeStart), eye.mul(this._look.eyeEnd), distance);
        const outer = float(1).sub(
            smoothstep(whirlpool.z.mul(this._look.outerStart), whirlpool.z.mul(this._look.outerEnd), distance)
        );
        return inner.mul(outer).mul(whirlpool.w);
    }

    private _getWhirlpoolOffsetNode(): Node<'vec2'> {
        return this._gridXZ.sub(this._waves.whirlpoolNode.xy);
    }

    private _getWhirlpoolDistanceSquaredNode(offset: Node<'vec2'>): Node<'float'> {
        return offset.dot(offset).max(WaterThreeMaterial._WHIRLPOOL_MIN_DISTANCE_SQUARED);
    }

    private _generateWhirlpoolBandNode(): Node<'float'> {
        const offset = this._getWhirlpoolOffsetNode();
        const logDistance = log(this._getWhirlpoolDistanceSquaredNode(offset)).mul(0.5);
        return atan(offset.y, offset.x)
            .mul(this._look.streakCount)
            .sub(logDistance.mul(this._whirlpoolTwist))
            .sub(this._waves.timeNode.mul(this._whirlpoolSpin))
            .div(WaterThreeMaterial._TURN);
    }

    private _generateWhirlpoolBreakupNode(foamMap: Texture, band: Node<'float'>): Node<'float'> {
        const offset = this._getWhirlpoolOffsetNode();
        const distanceSquared = this._getWhirlpoolDistanceSquaredNode(offset);
        const along = log(distanceSquared)
            .mul(0.5)
            .mul(this._look.flowTiles)
            .add(this._waves.timeNode.mul(this._look.flowSpeed));
        const radial = offset.div(distanceSquared);
        const alongSlope = radial.mul(this._look.flowTiles);
        const bandSlope = vec2(radial.y.negate(), radial.x)
            .mul(this._look.streakCount)
            .sub(radial.mul(this._whirlpoolTwist))
            .div(WaterThreeMaterial._TURN);
        const stepX = dFdx(this._gridXZ);
        const stepY = dFdy(this._gridXZ);
        return texture(foamMap, vec2(along, band)).grad(
            vec2(alongSlope.dot(stepX), bandSlope.dot(stepX)),
            vec2(alongSlope.dot(stepY), bandSlope.dot(stepY))
        ).r;
    }

    private _generateWhirlpoolFoamNode(band: Node<'float'>, breakup: Node<'float'>): Node<'float'> {
        const distance = this._getWhirlpoolOffsetNode().length();
        const streaks = sin(band.mul(WaterThreeMaterial._TURN)).mul(0.5).add(0.5);
        const collar = float(1)
            .sub(
                smoothstep(
                    this._waves.whirlpoolEyeNode.mul(this._look.collarStart),
                    this._waves.whirlpoolEyeNode.mul(this._look.collarEnd),
                    distance
                )
            )
            .mul(this._whirlpoolCollar);
        const swirl = smoothstep(this._look.streakLow, this._look.streakHigh, streaks)
            .max(collar)
            .mul(mix(this._look.minBreakup, float(1), breakup));
        return swirl.mul(this._whirlpoolArea).mul(this._whirlpoolFoam);
    }

    private _getRippleSlopeNode(band: OceanBand): Node<'vec2'> {
        const angle = this._waves.windAngleNode.add(band.rotation);
        const rotationCosine = cos(angle);
        const rotationSine = sin(angle);
        const local = vec2(
            this._gridXZ.x.mul(rotationCosine).sub(this._gridXZ.y.mul(rotationSine)),
            this._gridXZ.x.mul(rotationSine).add(this._gridXZ.y.mul(rotationCosine))
        ).div(band.worldSize);
        const sample = texture(band.texture, local);
        const phase = this._waves.timeNode.mul(this._rippleSpeed).mul(band.angularFrequency);
        const slope = sample.rg
            .mul(2)
            .sub(1)
            .mul(cos(phase))
            .add(sample.ba.mul(2).sub(1).mul(sin(phase)))
            .mul(band.slopeScale);
        return vec2(
            slope.x.mul(rotationCosine).add(slope.y.mul(rotationSine)),
            slope.y.mul(rotationCosine).sub(slope.x.mul(rotationSine))
        );
    }

    private _generateSurfaceNormalNode(bands: OceanBand[]): Node<'vec3'> {
        let slope: Node<'vec2'> = vec2(0, 0);
        for (const band of bands) slope = slope.add(this._getRippleSlopeNode(band));
        const fade = float(1).sub(
            smoothstep(this._look.rippleFadeStart, this._look.rippleFadeEnd, this._cameraDistance)
        );
        const strength = this._rippleStrength
            .mul(this._storm.mul(this._look.stormRippleBoost).add(1))
            .mul(fade)
            .mul(float(1).sub(this._foam));
        const ripple = slope.mul(strength);
        return vertexStage(this._waveSurface.normal)
            .normalize()
            .add(vec3(ripple.x.negate(), 0, ripple.y.negate()))
            .normalize();
    }

    private _generateAlphaNode(): Node<'float'> {
        const distance = smoothstep(this._look.roughnessFadeStart, this._look.roughnessFadeEnd, this._cameraDistance);
        const roughness = mix(materialRoughness, this._farRoughness, distance);
        return mix(roughness.mul(roughness), float(1), this._foam);
    }

    private _getFresnelNode(cosine: Node<'float'>): Node<'float'> {
        const base = this._look.fresnelBase;
        return base.add(float(1).sub(base).mul(float(1).sub(cosine).pow(this._look.fresnelPower)));
    }

    private _getLobeNode(lobe: Lobe, normal: Node<'vec3'>, alpha: Node<'float'>): Node<'float'> {
        const toLight = lobe.position.sub(positionWorld);
        const distance = toLight.length().max(WaterThreeMaterial._MIN_LIGHT_DISTANCE);
        const lightDirection = toLight.div(distance);
        const half = lightDirection.add(this._viewDirection).normalize();
        const normalHalf = normal.dot(half).clamp(0, 1);
        const viewHalf = this._viewDirection.dot(half).max(0);
        const normalLight = normal.dot(lightDirection).max(0);
        const areaAlpha = alpha.add(lobe.radius.div(distance.mul(2))).min(1);
        const alphaSquared = areaAlpha.mul(areaAlpha);
        const denominator = normalHalf.mul(normalHalf).mul(alphaSquared.sub(1)).add(1);
        const distribution = alphaSquared.div(denominator.mul(denominator).mul(Math.PI));
        const energy = alpha.div(areaAlpha).pow(2);
        const visibility = float(WaterThreeMaterial._VISIBILITY_FACTOR).div(
            viewHalf.mul(viewHalf).max(WaterThreeMaterial._MIN_VIEW_HALF_SQUARED)
        );
        return distribution
            .mul(energy)
            .mul(this._getFresnelNode(viewHalf))
            .mul(visibility)
            .mul(normalLight)
            .mul(lobe.strength);
    }

    private _generateReflectionNode(
        lantern: LanternThreeShader,
        lampBeam: LampBeamThreeShader,
        rainRipples: RainRipplesThreeShader,
        beamLit: Node<'float'>,
        lanternFalloff: Node<'float'>,
        ghostFalloff: Node<'float'>
    ): Node<'float'> {
        return Fn(() => {
            const normal = this._surfaceNormal.toVar();
            const alpha = this._alpha.toVar();
            const lit = beamLit.max(lanternFalloff).max(ghostFalloff).toVar();
            const reflection = float(0).toVar();
            If(lit.greaterThan(WaterThreeMaterial._MIN_LIT), () => {
                const mist = this._getLobeNode(
                    {
                        position: lampBeam.glowCenter,
                        radius: lampBeam.glowCenter
                            .sub(lampBeam.pivot)
                            .length()
                            .mul(lampBeam.coneTan)
                            .mul(this._look.mistSourceRatio),
                        strength: lampBeam.power.mul(beamLit).mul(this._mistLobe),
                    },
                    normal,
                    alpha
                );
                const streak = this._getLobeNode(
                    {
                        position: lampBeam.glowCenter.add(vec3(0, this._look.streakHeight, 0)),
                        radius: this._look.streakSourceRadius,
                        strength: lampBeam.power.mul(beamLit.sqrt()).mul(this._streakLobe),
                    },
                    normal,
                    alpha
                );
                const lanternSpecular = this._getLobeNode(
                    {
                        position: lantern.position,
                        radius: this._look.lanternSourceRadius,
                        strength: lanternFalloff.mul(this._lanternLobe),
                    },
                    normal,
                    alpha
                );
                const ringLight = lampBeam.power
                    .mul(beamLit)
                    .add(lanternFalloff.add(ghostFalloff).mul(this._look.lanternRingRatio));
                const rings = rainRipples.getRingNode(this._gridXZ, this._cameraDistance).mul(ringLight);
                reflection.assign(mist.add(streak).add(lanternSpecular).add(rings));
            });
            return reflection;
        })();
    }

    private _generateEmissiveNode(
        lantern: LanternThreeShader,
        ghostLights: GhostLightsThreeShader,
        lampBeam: LampBeamThreeShader,
        rainRipples: RainRipplesThreeShader
    ): Node<'vec3'> {
        const notFoam = float(1).sub(this._foam);
        const beamLit = lampBeam.getShapeNode(positionWorld);
        const lanternFalloff = lantern.getFalloffNode(positionWorld);
        const ghostFalloff = ghostLights.getFalloffNode(positionWorld);
        const thickness = this._crest.mul(float(1).sub(this._look.thicknessBase)).add(this._look.thicknessBase);
        const volume = this._scatterColor
            .mul(
                lampBeam.power
                    .mul(beamLit)
                    .mul(this._scatter)
                    .add(lanternFalloff.add(ghostFalloff).mul(this._lanternScatter))
            )
            .mul(thickness);
        const reflection = this._generateReflectionNode(
            lantern,
            lampBeam,
            rainRipples,
            beamLit,
            lanternFalloff,
            ghostFalloff
        );
        const foamLight = lantern
            .getLightNode(positionWorld, this._surfaceNormal)
            .add(lampBeam.power.mul(beamLit).mul(this._whirlpoolArea).mul(this._whirlpoolGlint));
        const foamLit = this._foamColor.mul(this._foam).mul(foamLight);
        return this._lampColor.mul(reflection).add(volume).mul(notFoam).add(foamLit);
    }

    public setupDebug(): void {
        this._setupFoamShapeDebug();
        this._setupStormDebug();
        this._setupDistanceDebug();
        this._setupSpecularDebug();
        this._setupWhirlpoolShapeDebug();
        this._setupHornEdgeDebug();
    }

    private _addLookBinding(folder: FolderApi, key: keyof WaterLook, min: number, max: number, step: number): void {
        folder.addBinding(this._look[key], 'value', { label: key, min, max, step });
    }

    private _setupFoamShapeDebug(): void {
        const seaFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Sea');
        const foamFolder = seaFolder.addFolder({ title: 'Foam shape', expanded: false });
        this._addLookBinding(foamFolder, 'foamSoftness', 0.01, 1, 0.01);
        this._addLookBinding(foamFolder, 'foamBreakup', 0, 2, 0.01);
        const detailsFolder = foamFolder.addFolder({ title: 'Details', expanded: false });
        this._addLookBinding(detailsFolder, 'foamTilesPerMeter', 0.02, 2, 0.01);
        this._addLookBinding(detailsFolder, 'foamDriftSpeed', 0, 1, 0.01);
        this._addLookBinding(detailsFolder, 'crestStart', -1, 1, 0.01);
        this._addLookBinding(detailsFolder, 'crestEnd', -1, 2, 0.01);
    }

    private _setupStormDebug(): void {
        const stormFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Storm');
        this._addLookBinding(stormFolder, 'stormRippleBoost', 0, 3, 0.05);
        const swellFolder = stormFolder.addFolder({ title: 'Swell response', expanded: false });
        this._addLookBinding(swellFolder, 'stormSwellStart', 0, 4, 0.05);
        this._addLookBinding(swellFolder, 'stormSwellEnd', 0, 5, 0.05);
    }

    private _setupDistanceDebug(): void {
        const seaFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Sea');
        const distanceFolder = seaFolder.addFolder({ title: 'Distance fade', expanded: false });
        this._addLookBinding(distanceFolder, 'rippleFadeStart', 0, 150, 1);
        this._addLookBinding(distanceFolder, 'rippleFadeEnd', 0, 200, 1);
        this._addLookBinding(distanceFolder, 'roughnessFadeStart', 0, 150, 1);
        this._addLookBinding(distanceFolder, 'roughnessFadeEnd', 0, 200, 1);
    }

    private _setupHornEdgeDebug(): void {
        const waveFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Horn wave');
        const edgeFolder = waveFolder.addFolder({ title: 'Water edge fade', expanded: false });
        this._addLookBinding(edgeFolder, 'hornEdgeFade', 0.1, 30, 0.1);
    }

    private _setupSpecularDebug(): void {
        const seaFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Sea');
        const specularFolder = seaFolder.addFolder({ title: 'Specular', expanded: false });
        specularFolder.addBinding(this._lampColor, 'value', { label: 'lampColor', color: { type: 'float' } });
        this._addLookBinding(specularFolder, 'streakHeight', 0, 15, 0.1);
        specularFolder.addBinding(this._mistLobe, 'value', { label: 'mistLobe', min: 0, max: 10, step: 0.05 });
        specularFolder.addBinding(this._streakLobe, 'value', { label: 'streakLobe', min: 0, max: 10, step: 0.05 });
        specularFolder.addBinding(this._lanternLobe, 'value', { label: 'lanternLobe', min: 0, max: 2, step: 0.01 });
        const detailsFolder = specularFolder.addFolder({ title: 'Details', expanded: false });
        this._addLookBinding(detailsFolder, 'mistSourceRatio', 0, 3, 0.01);
        this._addLookBinding(detailsFolder, 'streakSourceRadius', 0, 5, 0.05);
        this._addLookBinding(detailsFolder, 'lanternSourceRadius', 0, 5, 0.05);
        this._addLookBinding(detailsFolder, 'lanternRingRatio', 0, 2, 0.01);
        this._addLookBinding(detailsFolder, 'fresnelBase', 0, 1, 0.005);
        this._addLookBinding(detailsFolder, 'fresnelPower', 0.5, 10, 0.1);
        this._addLookBinding(detailsFolder, 'thicknessBase', 0, 1, 0.01);
    }

    private _setupWhirlpoolShapeDebug(): void {
        const whirlpoolsFolder = DebugManager.getSectionFolder(DebugSectionId.TYPHOON, 'Whirlpools');
        const shapeFolder = whirlpoolsFolder.addFolder({ title: 'Whirlpool shape', expanded: false });
        this._addLookBinding(shapeFolder, 'streakCount', 1, 20, 1);
        this._addLookBinding(shapeFolder, 'streakLow', 0, 1, 0.01);
        this._addLookBinding(shapeFolder, 'streakHigh', 0, 1, 0.01);
        this._addLookBinding(shapeFolder, 'minBreakup', 0, 1, 0.01);
        this._addLookBinding(shapeFolder, 'eyeStart', 0, 3, 0.01);
        this._addLookBinding(shapeFolder, 'eyeEnd', 0, 3, 0.01);
        this._addLookBinding(shapeFolder, 'outerStart', 0, 1.5, 0.01);
        this._addLookBinding(shapeFolder, 'outerEnd', 0, 1.5, 0.01);
        this._addLookBinding(shapeFolder, 'collarStart', 0, 6, 0.05);
        this._addLookBinding(shapeFolder, 'collarEnd', 0, 8, 0.05);
        this._addLookBinding(shapeFolder, 'flowTiles', 0, 30, 0.1);
        this._addLookBinding(shapeFolder, 'flowSpeed', -2, 2, 0.01);
    }

    public get deepColor(): Color {
        return this._deepColor.value;
    }

    public get scatterColor(): Color {
        return this._scatterColor.value;
    }

    public get foamColor(): Color {
        return this._foamColor.value;
    }

    public get foamThreshold(): UniformNode<'float', number> {
        return this._foamThreshold;
    }

    public get rippleStrength(): UniformNode<'float', number> {
        return this._rippleStrength;
    }

    public get rippleSpeed(): UniformNode<'float', number> {
        return this._rippleSpeed;
    }

    public get farRoughness(): UniformNode<'float', number> {
        return this._farRoughness;
    }

    public get scatter(): UniformNode<'float', number> {
        return this._scatter;
    }

    public get lanternScatter(): UniformNode<'float', number> {
        return this._lanternScatter;
    }

    public get mistLobe(): UniformNode<'float', number> {
        return this._mistLobe;
    }

    public get streakLobe(): UniformNode<'float', number> {
        return this._streakLobe;
    }

    public get lanternLobe(): UniformNode<'float', number> {
        return this._lanternLobe;
    }

    public get whirlpoolSpin(): UniformNode<'float', number> {
        return this._whirlpoolSpin;
    }

    public get whirlpoolTwist(): UniformNode<'float', number> {
        return this._whirlpoolTwist;
    }

    public get whirlpoolFoam(): UniformNode<'float', number> {
        return this._whirlpoolFoam;
    }

    public get whirlpoolCollar(): UniformNode<'float', number> {
        return this._whirlpoolCollar;
    }

    public get whirlpoolGlint(): UniformNode<'float', number> {
        return this._whirlpoolGlint;
    }
}
