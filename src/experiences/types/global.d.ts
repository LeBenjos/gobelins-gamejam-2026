import type { MainThreeApp } from '@/engines/threes/apps/MainThreeApp';

declare global {
    interface Window {
        mainThreeApp?: MainThreeApp;
    }

    interface KeyboardLayoutMap {
        get(code: string): string | undefined;
    }

    interface Navigator {
        readonly keyboard?: {
            getLayoutMap(): Promise<KeyboardLayoutMap>;
        };
    }
}

export {};
