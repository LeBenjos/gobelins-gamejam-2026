export const AxisJoystickDirection = {
    LEFT: 'left',
    RIGHT: 'right',
    UP: 'up',
    DOWN: 'down',
} as const;

export type AxisJoystickDirection = (typeof AxisJoystickDirection)[keyof typeof AxisJoystickDirection];
