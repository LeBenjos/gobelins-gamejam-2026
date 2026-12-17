import type { BladeApi, ButtonApi, FolderApi, InputBindingApi } from 'tweakpane';

export default class DebugBlades {
    public static IsFolder(blade: BladeApi): blade is FolderApi {
        return 'children' in blade;
    }

    public static IsBinding(blade: BladeApi): blade is InputBindingApi {
        return 'key' in blade;
    }

    public static IsButton(blade: BladeApi): blade is ButtonApi {
        return 'title' in blade && !('children' in blade);
    }
}
