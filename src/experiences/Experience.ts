import './styles/style.scss';

import InitCommand from './commands/InitCommand';
import HTMLEngine from './engines/htmls/HTMLEngine';
import ThreeEngine from './engines/threes/ThreeEngine';

class Experience {
    private _isInitialized = false;

    public async init(): Promise<void> {
        if (this._isInitialized) return;
        this._isInitialized = true;
        await InitCommand.load();
        InitCommand.init();
        await Promise.all([HTMLEngine.setEntryViews(), ThreeEngine.setEntryView()]);
    }
}

export default new Experience();
