export const AxisGamepadId = {
    GAMEPAD_1: 1,
    GAMEPAD_2: 2,
} as const;

export type AxisGamepadId = (typeof AxisGamepadId)[keyof typeof AxisGamepadId];
