export const InputDevice = {
    CONTROLLER: 'CONTROLLER',
    GAMEPAD: 'GAMEPAD',
    KEYBOARD: 'KEYBOARD',
    MACHINE: 'MACHINE',
} as const;

export type InputDevice = (typeof InputDevice)[keyof typeof InputDevice];
