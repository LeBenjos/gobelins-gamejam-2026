import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { GridHelper } from 'three';
import type { FolderApi } from 'tweakpane';

export default class GridThreeActor extends ThreeActorBase {
    private static readonly _SIZE: number = 2000;
    private static readonly _DIVISIONS: number = 400;
    private static readonly _CENTER_COLOR: number = 0x666666;
    private static readonly _LINE_COLOR: number = 0x333333;

    private readonly _grid: GridHelper;

    constructor() {
        super();
        this._grid = this._generateGrid();
        this.visible = false;
    }

    private _generateGrid(): GridHelper {
        const grid = new GridHelper(
            GridThreeActor._SIZE,
            GridThreeActor._DIVISIONS,
            GridThreeActor._CENTER_COLOR,
            GridThreeActor._LINE_COLOR
        );
        this.add(grid);
        return grid;
    }

    public override dispose(): void {
        this._grid.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const gridFolder = folder.addFolder({ title: 'Grid', expanded: false });
        super.setupDebug(gridFolder);
        gridFolder.addBinding(this, 'visible');
    }
}
