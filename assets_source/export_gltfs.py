import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

OUTPUT_FOLDER = os.path.join(os.path.dirname(bpy.data.filepath), '..', 'public', 'assets', 'gltfs')
UP = Vector((0, 0, 1))
ASSET_FORWARD = Vector((0, -1, 0))
SPOT_AXIS = Vector((0, 0, -1))
FOOTPRINT_RESOLUTION = 256


def get_object(name):
    blender_object = bpy.data.objects.get(name)
    if blender_object is None:
        raise RuntimeError(f"[export_gltfs]: object '{name}' not found in {bpy.data.filepath}")
    return blender_object


def get_world_points(blender_object):
    return [blender_object.matrix_world @ vertex.co for vertex in blender_object.data.vertices]


def get_horizontal(vector):
    horizontal = Vector((vector.x, vector.y, 0))
    if horizontal.length == 0:
        raise RuntimeError('[export_gltfs]: a forward direction is vertical')
    return horizontal.normalized()


def get_spot_forward(spot_name):
    return get_horizontal(get_object(spot_name).matrix_world.to_3x3() @ SPOT_AXIS)


def get_asset_from_world(origin, forward):
    y_axis = -forward
    x_axis = y_axis.cross(UP)
    world_from_asset = Matrix((x_axis, y_axis, UP)).transposed().to_4x4()
    world_from_asset.translation = origin
    return world_from_asset.inverted()


def get_yaw_toward_asset_forward(forward):
    return Matrix.Rotation(math.atan2(ASSET_FORWARD.y, ASSET_FORWARD.x) - math.atan2(forward.y, forward.x), 4, 'Z')


def get_boat_frame():
    points = get_world_points(get_object('Bateau'))
    center = sum(points, Vector()) / len(points)
    xx = sum((point.x - center.x) ** 2 for point in points)
    yy = sum((point.y - center.y) ** 2 for point in points)
    xy = sum((point.x - center.x) * (point.y - center.y) for point in points)
    angle = 0.5 * math.atan2(2 * xy, xx - yy)
    forward = Vector((math.cos(angle), math.sin(angle), 0))
    side = Vector((-forward.y, forward.x, 0))
    if (get_object('Lampe').matrix_world.translation - center).dot(forward) < 0:
        forward = -forward
    alongs = [(point - center).dot(forward) for point in points]
    acrosses = [(point - center).dot(side) for point in points]
    origin = center + forward * (max(alongs) + min(alongs)) / 2 + side * (max(acrosses) + min(acrosses)) / 2
    origin.z = 0
    return get_asset_from_world(origin, forward)


def get_island_frame():
    points = get_world_points(get_object('Rocher'))
    origin = Vector(
        (
            (min(point.x for point in points) + max(point.x for point in points)) / 2,
            (min(point.y for point in points) + max(point.y for point in points)) / 2,
            0,
        )
    )
    return get_asset_from_world(origin, ASSET_FORWARD)


def copy_baked(name, asset_from_world):
    source = get_object(name)
    copy = source.copy()
    copy.data = source.data.copy()
    copy.parent = None
    copy.animation_data_clear()
    copy.data.transform(asset_from_world @ source.matrix_world)
    copy.matrix_world = Matrix.Identity(4)
    return copy


def copy_pivot(name, asset_from_world, spot_name):
    source = get_object(name)
    copy = source.copy()
    copy.data = source.data.copy()
    copy.parent = None
    copy.animation_data_clear()
    forward = get_horizontal(asset_from_world.to_3x3() @ get_spot_forward(spot_name))
    rotation_scale = (asset_from_world @ source.matrix_world).to_3x3().to_4x4()
    copy.data.transform(get_yaw_toward_asset_forward(forward) @ rotation_scale)
    copy.matrix_world = Matrix.Translation(asset_from_world @ source.matrix_world.translation)
    return copy


def get_footprint(mesh):
    mesh.calc_loop_triangles()
    points = np.array([vertex.co[:2] for vertex in mesh.vertices])
    low = points.min(0)
    cell = (points.max(0) - low).max() / FOOTPRINT_RESOLUTION
    steps = (np.arange(FOOTPRINT_RESOLUTION + 1) + 0.5) * cell
    grid_x, grid_y = np.meshgrid(low[0] + steps, low[1] + steps)
    covered = np.zeros(grid_x.shape, bool)
    for triangle in mesh.loop_triangles:
        corners = points[list(triangle.vertices)]
        start = np.floor((corners.min(0) - low) / cell).astype(int)
        end = np.ceil((corners.max(0) - low) / cell).astype(int) + 1
        x = grid_x[start[1] : end[1], start[0] : end[0]]
        y = grid_y[start[1] : end[1], start[0] : end[0]]
        (ax, ay), (bx, by), (cx, cy) = corners
        determinant = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if determinant == 0:
            continue
        weight_a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / determinant
        weight_b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / determinant
        inside = (weight_a >= 0) & (weight_b >= 0) & (weight_a + weight_b <= 1)
        covered[start[1] : end[1], start[0] : end[0]] |= inside
    radius = math.sqrt(covered.sum() * cell**2 / math.pi)
    return grid_x[covered].mean(), grid_y[covered].mean(), radius


def copy_rock(name):
    source = get_object(name)
    copy = copy_baked(name, Matrix.Translation(-source.matrix_world.translation))
    x, y, radius = get_footprint(copy.data)
    copy['footprintX'] = x
    copy['footprintZ'] = -y
    copy['footprintRadius'] = radius
    return copy


def export(file_name, copies, extras=False):
    for blender_object in bpy.data.objects:
        blender_object.select_set(False)
    for copy in copies:
        source_name = copy.name.rsplit('.', 1)[0]
        get_object(source_name).name = f'{source_name}.source'
        copy.name = source_name
        bpy.context.scene.collection.objects.link(copy)
        copy.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUTPUT_FOLDER, file_name),
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=True,
        export_materials='NONE',
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=extras,
        export_draco_mesh_compression_enable=True,
    )
    for copy in copies:
        name = copy.name
        bpy.data.objects.remove(copy)
        get_object(f'{name}.source').name = name


boat_frame = get_boat_frame()
export('boat.glb', [copy_baked('Bateau', boat_frame), copy_pivot('Lampe', boat_frame, 'Spot.002')])

island_frame = get_island_frame()
export(
    'lighthouse.glb',
    [
        copy_baked('Phare', island_frame),
        copy_baked('Rocher', island_frame),
        copy_pivot('Projecteur', island_frame, 'Spot'),
    ],
)

rock_names = sorted(blender_object.name for blender_object in get_object('Rochers1').users_collection[0].objects)
export('rocks.glb', [copy_rock(name) for name in rock_names], extras=True)
