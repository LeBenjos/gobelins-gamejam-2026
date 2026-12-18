import { KeyboardCode } from '@benjos/spices';
import type { FolderApi } from 'tweakpane';

interface DebugShortcut {
    codes: string[];
    isClick?: boolean;
    action: string;
}

export default class DebugShortcuts {
    private static readonly _KEY_SEPARATOR: string = ' + ';
    private static readonly _CLICK_LABEL: string = 'click';
    private static readonly _KEY_CODE_PREFIX: string = 'Key';
    private static readonly _DIGIT_CODE_PREFIX: string = 'Digit';
    private static readonly _CODE_LABELS: Record<string, string> = {
        [KeyboardCode.SHIFT_LEFT]: 'Shift',
        [KeyboardCode.CONTROL_LEFT]: 'Ctrl',
    };
    private static readonly _SHORTCUTS: DebugShortcut[] = [
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_H], action: 'hide or show the debug' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_C], action: 'free camera' },
        { codes: [KeyboardCode.CONTROL_LEFT], isClick: true, action: 'free camera pivot' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_W], action: 'wireframe' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_M], action: 'zone map' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_1], action: 'neutral zone everywhere' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_2], action: 'fog everywhere' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_3], action: 'typhoon everywhere' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_4], action: 'ghosts everywhere' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_5], action: 'rocks everywhere' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_6], action: 'kraken everywhere' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_0], action: 'zones of the seed' },
        { codes: [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_P], action: 'boat near the lighthouse' },
    ];

    public setupDebug(folder: FolderApi): void {
        const shortcutsFolder = folder.addFolder({ title: 'Shortcuts', expanded: false });
        void this._addShortcuts(shortcutsFolder);
    }

    private async _addShortcuts(folder: FolderApi): Promise<void> {
        const layoutMap = navigator.keyboard ? await navigator.keyboard.getLayoutMap() : null;
        for (const shortcut of DebugShortcuts._SHORTCUTS) {
            folder.addBinding(shortcut, 'action', {
                label: this._getShortcutLabel(shortcut, layoutMap),
                readonly: true,
                interval: 0,
            });
        }
    }

    private _getShortcutLabel(shortcut: DebugShortcut, layoutMap: KeyboardLayoutMap | null): string {
        const labels = shortcut.codes.map((code) => this._getKeyLabel(code, layoutMap));
        if (shortcut.isClick) labels.push(DebugShortcuts._CLICK_LABEL);
        return labels.join(DebugShortcuts._KEY_SEPARATOR);
    }

    private _getKeyLabel(code: string, layoutMap: KeyboardLayoutMap | null): string {
        const codeLabel = DebugShortcuts._CODE_LABELS[code];
        if (codeLabel) return codeLabel;
        if (code.startsWith(DebugShortcuts._DIGIT_CODE_PREFIX))
            return code.replace(DebugShortcuts._DIGIT_CODE_PREFIX, '');
        const layoutLabel = layoutMap?.get(code);
        if (layoutLabel) return layoutLabel.toUpperCase();
        return code.replace(DebugShortcuts._KEY_CODE_PREFIX, '');
    }
}
