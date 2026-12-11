export const AxisAlternativeControllerEvent = {
    CONNECTED: 'connected',
    DISCONNECTED: 'disconnected',
    MESSAGE: 'message',
} as const;

export type AxisAlternativeControllerEvent =
    (typeof AxisAlternativeControllerEvent)[keyof typeof AxisAlternativeControllerEvent];
