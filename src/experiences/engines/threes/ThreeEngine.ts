import { ViewId, type ThreeViewId } from '@/constants/ViewId';
import LoaderThreeApp from './apps/LoaderThreeApp';
import MainThreeApp from './apps/MainThreeApp';

class ThreeEngine {
    private static readonly _ENTRY_VIEW_ID: ThreeViewId = ViewId.THREE_GAME;

    public async load(): Promise<void> {
        await MainThreeApp.load();
    }

    public init(): void {
        LoaderThreeApp.init();
        MainThreeApp.init();
    }

    public setEntryView(): Promise<void> {
        return MainThreeApp.setCurrentView(ThreeEngine._ENTRY_VIEW_ID);
    }
}

export default new ThreeEngine();
