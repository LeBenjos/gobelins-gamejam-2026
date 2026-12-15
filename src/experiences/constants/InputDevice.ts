export const InputDevice = {
    CONTROLLER: 'CONTROLLER',
    GAMEPAD: 'GAMEPAD',
    KEYBOARD: 'KEYBOARD',
} as const;

export type InputDevice = (typeof InputDevice)[keyof typeof InputDevice];
