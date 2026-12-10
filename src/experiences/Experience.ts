import './styles/style.scss';

import InitCommand from './commands/InitCommand';
import MainHTMLEngine from './engines/htmls/MainHTMLEngine';
import MainThreeEngine from './engines/threes/MainThreeEngine';

class Experience {
    private _isInitialized = false;

    public async init(): Promise<void> {
        if (this._isInitialized) return;
        this._isInitialized = true;
        await InitCommand.load();
        InitCommand.init();
        await Promise.all([MainHTMLEngine.setEntryViews(), MainThreeEngine.setEntryView()]);
    }
}

export default new Experience();
