export const AxisEvent = {
    BUTTON_DOWN: 'keydown',
    BUTTON_UP: 'keyup',
    JOYSTICK_MOVE: 'joystick:move',
    JOYSTICK_QUICK_MOVE: 'joystick:quickmove',
    EXIT_ATTEMPTED: 'exit:attempted',
    EXIT_CANCELED: 'exit:canceled',
    EXIT_COMPLETED: 'exit:completed',
    SLEEP: 'sleep',
    AWAKE: 'awake',
} as const;

export type AxisEvent = (typeof AxisEvent)[keyof typeof AxisEvent];
