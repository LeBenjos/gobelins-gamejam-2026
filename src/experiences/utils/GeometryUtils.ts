import { BufferAttribute, BufferGeometry } from 'three';

export interface GeometryHalves {
    front: BufferGeometry;
    back: BufferGeometry;
}

export default class GeometryUtils {
    private static readonly _TRIANGLE_VERTEX_COUNT: number = 3;

    public static SplitAtZ(geometry: BufferGeometry, cutZ: number): GeometryHalves {
        const triangles = geometry.index ? geometry.toNonIndexed() : geometry;
        const isFront = GeometryUtils._GetFrontTriangles(triangles, cutZ);
        return {
            front: GeometryUtils._CopyTriangles(triangles, isFront),
            back: GeometryUtils._CopyTriangles(
                triangles,
                isFront.map((front) => !front)
            ),
        };
    }

    private static _GetFrontTriangles(geometry: BufferGeometry, cutZ: number): boolean[] {
        const position = geometry.getAttribute('position');
        const isFront: boolean[] = [];
        for (let vertex = 0; vertex < position.count; vertex += GeometryUtils._TRIANGLE_VERTEX_COUNT) {
            const centroidZ =
                (position.getZ(vertex) + position.getZ(vertex + 1) + position.getZ(vertex + 2)) /
                GeometryUtils._TRIANGLE_VERTEX_COUNT;
            isFront.push(centroidZ >= cutZ);
        }
        return isFront;
    }

    private static _CopyTriangles(geometry: BufferGeometry, isKept: readonly boolean[]): BufferGeometry {
        const keptCount = isKept.filter(Boolean).length;
        const copy = new BufferGeometry();
        for (const [name, attribute] of Object.entries(geometry.attributes)) {
            if (!(attribute instanceof BufferAttribute) || !(attribute.array instanceof Float32Array)) {
                throw new Error(`[GeometryUtils]: the '${name}' attribute is not a plain float attribute`);
            }
            const stride = attribute.itemSize * GeometryUtils._TRIANGLE_VERTEX_COUNT;
            const array = new Float32Array(keptCount * stride);
            let offset = 0;
            isKept.forEach((kept, triangle) => {
                if (!kept) return;
                array.set(attribute.array.subarray(triangle * stride, (triangle + 1) * stride), offset);
                offset += stride;
            });
            copy.setAttribute(name, new BufferAttribute(array, attribute.itemSize, attribute.normalized));
        }
        return copy;
    }
}
