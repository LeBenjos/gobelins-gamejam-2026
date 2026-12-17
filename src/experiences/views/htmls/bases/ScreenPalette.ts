import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import ScreenStyle from './ScreenStyle';

class ScreenPalette {
    private static readonly _FOLDER_TITLE: string = 'Screen colors (all screens)';
    private static readonly _DEFAULT_PARAMS = {
        screenInkColor: '#d8d8d4',
        screenDimOpacity: 0.45,
        screenAlertColor: '#ff3020',
    };

    declare private _style: ScreenStyle<typeof ScreenPalette._DEFAULT_PARAMS>;

    public init(): void {
        this._style = new ScreenStyle(document.documentElement, ScreenPalette._DEFAULT_PARAMS, {
            screenDimOpacity: { min: 0, max: 1, step: 0.01 },
        });
        if (DebugManager.isActive) this._setupDebug();
    }

    private _setupDebug(): void {
        this._style.setupDebug(DebugManager.getSectionFolder(DebugSectionId.MENU, ScreenPalette._FOLDER_TITLE));
    }
}

export default new ScreenPalette();
