import { MathUtils } from 'three';

export default class AngleUtils {
    private static readonly _TURN: number = Math.PI * 2;

    public static Wrap(angle: number): number {
        return MathUtils.euclideanModulo(angle + Math.PI, AngleUtils._TURN) - Math.PI;
    }
}
