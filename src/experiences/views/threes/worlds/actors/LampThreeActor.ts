import LampCrankBehavior from '@/behaviors/LampCrankBehavior';
import FollowThreeBehavior from '@/behaviors/threes/FollowThreeBehavior';
import GyroOrientationThreeBehavior from '@/behaviors/threes/GyroOrientationThreeBehavior';
import LampPowerThreeBehavior from '@/behaviors/threes/LampPowerThreeBehavior';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import {
    AxesHelper,
    ConeGeometry,
    Group,
    Mesh,
    MeshStandardMaterial,
    SpotLight,
    Vector3,
    type MeshStandardMaterialParameters,
    type Object3D,
} from 'three';
import type { FolderApi } from 'tweakpane';

export default class LampThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_FOLLOW_OFFSET: Vector3 = new Vector3(0, 0.45, 0);
    private static readonly _DEFAULT_CONE_RADIUS: number = 0.12;
    private static readonly _DEFAULT_CONE_HEIGHT: number = 0.3;
    private static readonly _DEFAULT_CONE_SEGMENTS: number = 32;
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0x222222,
        emissive: 0xffd27a,
        roughness: 0.5,
    };
    private static readonly _DEFAULT_LIGHT_COLOR: number = 0xffd27a;
    private static readonly _DEFAULT_LIGHT_ANGLE: number = Math.PI / 8;
    private static readonly _DEFAULT_LIGHT_PENUMBRA: number = 0.3;
    private static readonly _DEFAULT_LIGHT_MAX_INTENSITY: number = 30;
    private static readonly _DEBUG_AXES_SIZE: number = 0.4;

    private readonly _pivot: Group;
    private readonly _geometry: ConeGeometry;
    private readonly _material: MeshStandardMaterial;
    private readonly _mesh: Mesh;
    private readonly _light: SpotLight;
    private readonly _followBehavior: FollowThreeBehavior;
    private readonly _gyroOrientationBehavior: GyroOrientationThreeBehavior;
    private readonly _lampCrankBehavior: LampCrankBehavior;
    private readonly _lampPowerBehavior: LampPowerThreeBehavior;
    private _debugAxes: AxesHelper | null = null;

    constructor(followed: Object3D) {
        super();
        this._pivot = this._generatePivot();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
        this._light = this._generateLight();
        this._followBehavior = this._generateFollowBehavior(followed);
        this._gyroOrientationBehavior = this._generateGyroOrientationBehavior();
        this._lampCrankBehavior = this._generateLampCrankBehavior();
        this._lampPowerBehavior = this._generateLampPowerBehavior();
    }

    private _generatePivot(): Group {
        const pivot = new Group();
        this.add(pivot);
        return pivot;
    }

    private _generateGeometry(): ConeGeometry {
        const geometry = new ConeGeometry(
            LampThreeActor._DEFAULT_CONE_RADIUS,
            LampThreeActor._DEFAULT_CONE_HEIGHT,
            LampThreeActor._DEFAULT_CONE_SEGMENTS
        );
        geometry.rotateX(Math.PI / 2);
        return geometry;
    }

    private _generateMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(LampThreeActor._DEFAULT_MATERIAL_OPTIONS);
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.castShadow = true;
        this._pivot.add(mesh);
        return mesh;
    }

    private _generateLight(): SpotLight {
        const light = new SpotLight(
            LampThreeActor._DEFAULT_LIGHT_COLOR,
            0,
            0,
            LampThreeActor._DEFAULT_LIGHT_ANGLE,
            LampThreeActor._DEFAULT_LIGHT_PENUMBRA
        );
        light.position.z = -LampThreeActor._DEFAULT_CONE_HEIGHT / 2;
        light.target.position.z = -1;
        this._pivot.add(light, light.target);
        return light;
    }

    private _generateFollowBehavior(followed: Object3D): FollowThreeBehavior {
        return this._addBehavior(
            new FollowThreeBehavior(this, followed, LampThreeActor._DEFAULT_FOLLOW_OFFSET.clone())
        );
    }

    private _generateGyroOrientationBehavior(): GyroOrientationThreeBehavior {
        return this._addBehavior(new GyroOrientationThreeBehavior(this._pivot));
    }

    private _generateLampCrankBehavior(): LampCrankBehavior {
        return this._addBehavior(new LampCrankBehavior());
    }

    private _generateLampPowerBehavior(): LampPowerThreeBehavior {
        return this._addBehavior(
            new LampPowerThreeBehavior(this._light, this._material, LampThreeActor._DEFAULT_LIGHT_MAX_INTENSITY)
        );
    }

    private _generateDebugAxes(): AxesHelper {
        const axes = new AxesHelper(LampThreeActor._DEBUG_AXES_SIZE);
        this._pivot.add(axes);
        return axes;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        this._light.dispose();
        this._debugAxes?.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const lampFolder = folder.addFolder({ title: 'Lamp', expanded: false });
        super.setupDebug(lampFolder);
        this._debugAxes = this._generateDebugAxes();
    }
}
