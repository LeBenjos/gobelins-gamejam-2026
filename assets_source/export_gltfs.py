import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OUTPUT_FOLDER = os.path.join(os.path.dirname(bpy.data.filepath), '..', 'public', 'assets', 'gltfs')
UP = Vector((0, 0, 1))
ASSET_FORWARD = Vector((0, -1, 0))
SPOT_AXIS = Vector((0, 0, -1))
FOOTPRINT_RESOLUTION = 256
WATER_MASK_NAME = 'WaterMask'
HULL_LENGTH_SHARE = 0.9
RIM_RADIUS = 0.04
BOAT_MIN_PART_AREA = 0.1
DETAIL_MIN_THICKNESS = 0.025
DETAIL_SUPPORT_DISTANCE = 0.005
BOAT_FINISH_NAME = 'Finitions'
MAX_ROCK_TRIANGLES = 128
ROCK_TRIANGLES = 48
ROCK_VOXELS = 10
ROCK_DEBRIS_SHARE = 0.35
ROCK_BASE_SINK = 3
WELD_DISTANCE = 1e-4
TENTACLE_FRAME = 1
TENTACLE_TRIANGLES = 6000
TENTACLE_SLICES = 10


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
    boat = get_object('Bateau')
    matrix = np.array(boat.matrix_world)
    parts = [part @ matrix[:3, :3].T + matrix[:3, 3] for part in get_loose_parts(boat.data)]
    points = [Vector(point) for point in get_hull_shell(parts)]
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


def copy_boat(name, asset_from_world):
    boat = copy_baked(name, asset_from_world)
    remove_small_parts(boat.data)
    return boat


def copy_debris(name, asset_from_world):
    group = bpy.data.objects.new(name, None)
    pieces = [copy_baked(piece.name, asset_from_world) for piece in get_object(name).children]
    for piece in pieces:
        coordinates = get_coordinates(piece.data)
        center = Vector((coordinates.min(0) + coordinates.max(0)) / 2)
        piece.data.transform(Matrix.Translation(-center))
        piece.matrix_world = Matrix.Translation(center)
        piece.parent = group
    return [group, *pieces]


def get_part_roots(mesh, links=()):
    parents = list(range(len(mesh.vertices)))

    def find(index):
        while parents[index] != index:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    for edge in mesh.edges:
        parents[find(edge.vertices[0])] = find(edge.vertices[1])
    for first, second in links:
        parents[find(first)] = find(second)
    return np.array([find(index) for index in range(len(parents))])


def get_coordinates(mesh):
    return np.array([vertex.co[:] for vertex in mesh.vertices])


def get_coincident_links(mesh):
    keys = np.round(get_coordinates(mesh) / WELD_DISTANCE).astype(np.int64)
    _, groups = np.unique(keys, axis=0, return_inverse=True)
    firsts = {}
    return [(index, firsts.setdefault(group, index)) for index, group in enumerate(groups.ravel().tolist())]


def get_welded_part_roots(mesh):
    return get_part_roots(mesh, get_coincident_links(mesh))


def get_loose_parts(mesh):
    coordinates = get_coordinates(mesh)
    roots = get_part_roots(mesh)
    return [coordinates[roots == root] for root in np.unique(roots)]


def get_hull_shell(parts):
    sizes = [np.hypot(*np.ptp(part[:, :2], axis=0)) for part in parts]
    return np.vstack([part for part, size in zip(parts, sizes) if size > HULL_LENGTH_SHARE * max(sizes)])


def get_outline(points):
    def turn(origin, a, b):
        return (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0])

    def get_chain(sorted_points):
        chain = []
        for point in sorted_points:
            while len(chain) >= 2 and turn(chain[-2], chain[-1], point) <= 0:
                chain.pop()
            chain.append(point)
        return chain[:-1]

    sorted_points = sorted(set(map(tuple, points)))
    return np.array(get_chain(sorted_points) + get_chain(reversed(sorted_points)))


def create_water_mask(hull):
    shell = get_hull_shell(get_loose_parts(hull.data))
    outline = get_outline(shell[:, :2])
    height = min(
        shell[np.hypot(*(shell[:, :2] - corner).T) < RIM_RADIUS, 2].max() for corner in outline
    )
    mesh = bpy.data.meshes.new(WATER_MASK_NAME)
    mesh.from_pydata([(x, y, height) for x, y in outline], [], [list(range(len(outline)))])
    return bpy.data.objects.new(WATER_MASK_NAME, mesh)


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


def get_triangle_count(mesh):
    return sum(len(polygon.vertices) - 2 for polygon in mesh.polygons)


def delete_vertices(mesh, indices):
    trimmed = bmesh.new()
    trimmed.from_mesh(mesh)
    trimmed.verts.ensure_lookup_table()
    bmesh.ops.delete(trimmed, geom=[trimmed.verts[index] for index in indices], context='VERTS')
    trimmed.to_mesh(mesh)
    trimmed.free()


def get_part_areas(mesh):
    roots = get_welded_part_roots(mesh)
    polygon_roots = [roots[polygon.vertices[0]] for polygon in mesh.polygons]
    polygon_areas = [polygon.area for polygon in mesh.polygons]
    return roots, np.bincount(polygon_roots, weights=polygon_areas, minlength=len(roots))


def remove_small_parts(mesh):
    roots, areas = get_part_areas(mesh)
    delete_vertices(mesh, np.flatnonzero(areas[roots] < BOAT_MIN_PART_AREA))


def keep_details(mesh):
    roots, areas = get_part_areas(mesh)
    coordinates = get_coordinates(mesh)
    lengths = np.ones(len(roots))
    for root in np.unique(roots):
        lengths[root] = np.ptp(coordinates[roots == root], axis=0).max()
    thicknesses = areas / (math.pi * lengths)
    is_detail = (areas < BOAT_MIN_PART_AREA) & (thicknesses >= DETAIL_MIN_THICKNESS)
    delete_vertices(mesh, np.flatnonzero(~is_detail[roots]))


def get_surface(mesh):
    vertices = [vertex.co.copy() for vertex in mesh.vertices]
    return BVHTree.FromPolygons(vertices, [polygon.vertices[:] for polygon in mesh.polygons])


def get_support(intact, points):
    return min((intact.find_nearest(Vector(point)) for point in points), key=lambda hit: hit[3])[0]


def attach_details(boat, details, intact):
    look = get_surface(boat.data)
    coordinates = get_coordinates(details)
    roots = get_welded_part_roots(details)
    detached = []
    for root in np.unique(roots):
        indices = np.flatnonzero(roots == root)
        if look.find_nearest(get_support(intact, coordinates[indices]))[3] > DETAIL_SUPPORT_DISTANCE:
            detached.extend(indices)
    attached = details.copy()
    delete_vertices(attached, detached)
    append_mesh(boat.data, attached)
    bpy.data.meshes.remove(attached)


def append_mesh(mesh, addition):
    joined = bmesh.new()
    joined.from_mesh(mesh)
    joined.from_mesh(addition)
    joined.to_mesh(mesh)
    joined.free()


def remove_copy(copy):
    mesh = copy.data
    bpy.data.objects.remove(copy)
    bpy.data.meshes.remove(mesh)


def add_details(boats, asset_from_world):
    details = copy_baked('Bateau', asset_from_world)
    keep_details(details.data)
    finish = copy_baked(BOAT_FINISH_NAME, asset_from_world)
    append_mesh(details.data, finish.data)
    remove_copy(finish)
    intact = get_surface(boats[0].data)
    for boat in boats:
        attach_details(boat, details.data, intact)
    remove_copy(details)


def remove_debris(mesh):
    coordinates = get_coordinates(mesh)
    roots = get_welded_part_roots(mesh)
    heights = coordinates[:, 2]
    lowest_top = heights.min() + ROCK_DEBRIS_SHARE * np.ptp(heights)
    debris = [root for root in np.unique(roots) if heights[roots == root].max() < lowest_top]
    delete_vertices(mesh, np.flatnonzero(np.isin(roots, debris)))


def keep_largest_part(mesh):
    roots = get_part_roots(mesh)
    parts, sizes = np.unique(roots, return_counts=True)
    delete_vertices(mesh, np.flatnonzero(roots != parts[sizes.argmax()]))


def sink_base(mesh, bottom, voxel_size):
    for vertex in mesh.vertices:
        if vertex.co.z < bottom + voxel_size / 2:
            vertex.co.z -= ROCK_BASE_SINK * voxel_size


def cut_base(mesh, bottom):
    cut = bmesh.new()
    cut.from_mesh(mesh)
    geometry = cut.verts[:] + cut.edges[:] + cut.faces[:]
    bmesh.ops.bisect_plane(cut, geom=geometry, plane_co=(0, 0, bottom), plane_no=UP, clear_inner=True)
    bmesh.ops.holes_fill(cut, edges=[edge for edge in cut.edges if edge.is_boundary])
    cut.to_mesh(mesh)
    cut.free()


def apply_modifier(blender_object, modifier):
    scene_objects = bpy.context.scene.collection.objects
    scene_objects.link(blender_object)
    evaluated = blender_object.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = bpy.data.meshes.new_from_object(evaluated)
    scene_objects.unlink(blender_object)
    blender_object.modifiers.remove(modifier)
    previous = blender_object.data
    blender_object.data = mesh
    bpy.data.meshes.remove(previous)


def simplify_rock(rock):
    ground = get_coordinates(rock.data)[:, 2].min()
    remove_debris(rock.data)
    heights = get_coordinates(rock.data)[:, 2]
    bottom = heights.min()
    voxel_size = np.ptp(heights) / ROCK_VOXELS
    sink_base(rock.data, bottom, voxel_size)
    remesh = rock.modifiers.new('Remesh', 'REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = voxel_size
    apply_modifier(rock, remesh)
    keep_largest_part(rock.data)
    cut_base(rock.data, bottom)
    decimate = rock.modifiers.new('Decimate', 'DECIMATE')
    decimate.ratio = ROCK_TRIANGLES / get_triangle_count(rock.data)
    apply_modifier(rock, decimate)
    rock.data.shade_flat()
    rock.data.transform(Matrix.Translation((0, 0, ground - bottom)))


def copy_rock(name):
    source = get_object(name)
    copy = copy_baked(name, Matrix.Translation(-source.matrix_world.translation))
    if get_triangle_count(copy.data) > MAX_ROCK_TRIANGLES:
        simplify_rock(copy)
    x, y, radius = get_footprint(copy.data)
    copy['footprintX'] = x
    copy['footprintZ'] = -y
    copy['footprintRadius'] = radius
    return copy


def get_tentacle_frame(points):
    center = points.mean(0)
    _, _, axes = np.linalg.svd(points - center, full_matrices=False)
    along = (points - center) @ axes[0]
    across = (points - center) @ axes[1:].T
    slice_size = np.ptp(along) / TENTACLE_SLICES
    base = along < along.min() + slice_size
    tip = along > along.max() - slice_size
    if np.ptp(across[base], 0).max() < np.ptp(across[tip], 0).max():
        along, axes[0] = -along, -axes[0]
        base = along < along.min() + slice_size
    sucker_side = np.zeros(2)
    for start in np.arange(along.min(), along.max(), slice_size):
        piece = across[(along >= start) & (along < start + slice_size)]
        if len(piece) > 0:
            sucker_side += piece.mean(0) - (piece.min(0) + piece.max(0)) / 2
    sucker_direction = Vector(axes[1:].T @ sucker_side).normalized()
    up = Vector(axes[0])
    y_axis = -sucker_direction
    x_axis = y_axis.cross(up)
    world_from_asset = Matrix((x_axis, y_axis, up)).transposed().to_4x4()
    base_across = across[base].min(0) + np.ptp(across[base], 0) / 2
    world_from_asset.translation = Vector(center + axes[0] * along.min() + axes[1:].T @ base_across)
    return world_from_asset.inverted()


def copy_tentacle(name):
    source = get_object(name)
    bpy.context.scene.frame_set(TENTACLE_FRAME)
    evaluated = source.evaluated_get(bpy.context.evaluated_depsgraph_get())
    copy = bpy.data.objects.new(name, bpy.data.meshes.new_from_object(evaluated))
    copy.data.transform(source.matrix_world)
    copy.data.transform(get_tentacle_frame(get_coordinates(copy.data)))
    decimate = copy.modifiers.new('Decimate', 'DECIMATE')
    decimate.ratio = TENTACLE_TRIANGLES / get_triangle_count(copy.data)
    apply_modifier(copy, decimate)
    copy.data.shade_smooth()
    return copy


def export(file_name, copies, extras=False):
    for blender_object in bpy.data.objects:
        blender_object.select_set(False)
    source_names = []
    for copy in copies:
        name = copy.name.rsplit('.', 1)[0]
        source = bpy.data.objects.get(name)
        if source is not None and source != copy:
            source.name = f'{name}.source'
            source_names.append(name)
        copy.name = name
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
        bpy.data.objects.remove(copy)
    for name in source_names:
        get_object(f'{name}.source').name = name


boat_frame = get_boat_frame()
boats = [copy_boat(name, boat_frame) for name in ('Bateau', 'BateauAbime', 'BateauCasse')]
add_details(boats, boat_frame)
export(
    'boat.glb',
    [
        *boats,
        create_water_mask(boats[0]),
        copy_pivot('Lampe', boat_frame, 'Spot.002'),
        copy_pivot('Verre', boat_frame, 'Spot.002'),
        *copy_debris('EclatsAbime', boat_frame),
        *copy_debris('EclatsCasse', boat_frame),
    ],
)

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

export('tentacle.glb', [copy_tentacle('Tentacule')])
