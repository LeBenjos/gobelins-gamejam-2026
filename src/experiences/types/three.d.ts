import type { Node } from 'three/webgpu';

declare module 'three/src/scenes/Scene.js' {
    interface Scene {
        fogNode?: Node | null;
    }
}
