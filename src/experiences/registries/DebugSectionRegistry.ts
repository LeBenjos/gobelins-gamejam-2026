import { DebugSectionId } from '@/constants/DebugSectionId';
import { GameState } from '@/constants/GameState';
import { ZoneId } from '@/constants/ZoneId';

export interface DebugSection {
    title: string;
    hint: string;
    state: GameState;
    zone: ZoneId | null;
    isWreck: boolean;
    isHeld: boolean;
    isNearLighthouse: boolean;
    folderTitles: readonly string[];
}

class DebugSectionRegistry {
    private readonly _sections = new Map<DebugSectionId, DebugSection>();

    public init(): void {
        this._add(DebugSectionId.MENU, {
            title: '1 · Menu',
            hint: 'The title screen: the lighthouse up close in white light, the camera circling it.',
            state: GameState.MENU,
            zone: null,
            isWreck: false,
            isHeld: false,
            isNearLighthouse: false,
            folderTitles: [
                'Screen',
                'Screen colors (all screens)',
                'Logo',
                'Lighthouse',
                'Lighthouse glow',
                'Mist around the lighthouse',
                'Fog',
                'Clouds',
                'Camera',
            ],
        });
        this._add(DebugSectionId.INTRO, {
            title: '2 · Intro',
            hint: 'The intro cutscene, after the tutorial, game sounds muffled. The screen stays on its last frame until another Show.',
            state: GameState.INTRO,
            zone: null,
            isWreck: false,
            isHeld: true,
            isNearLighthouse: false,
            folderTitles: [],
        });
        this._add(DebugSectionId.CALIBRATION, {
            title: '3 · Calibration',
            hint: 'Before setting off: the camera just behind the boat, the red glow of the lighthouse far ahead.',
            state: GameState.CALIBRATION,
            zone: null,
            isWreck: false,
            isHeld: false,
            isNearLighthouse: false,
            folderTitles: ['Screen', 'Camera'],
        });
        this._add(DebugSectionId.SEA, {
            title: '4 · At sea',
            hint: 'Sailing in the open sea. What is set here shows in every zone: sea, sky, fog, rain, the lighthouse far away, the boat and its lamp. Sail with Z Q S D (W A S D in QWERTY), aim the lamp with the mouse. In every Show at sea, the boat cannot sink and the lamp stays charged.',
            state: GameState.SAILING,
            zone: ZoneId.NEUTRAL,
            isWreck: false,
            isHeld: false,
            isNearLighthouse: false,
            folderTitles: [
                'Screen',
                'Sea',
                'Swell',
                'Storm',
                'Fog',
                'Sky',
                'Clouds',
                'Rain',
                'Mist veils',
                'Lighthouse',
                'Lighthouse glow',
                'Boat',
                'Lamp',
                'Deck lantern',
                'Sheen',
                'Wake',
                'Hull foam',
                'Spray',
                'Horn wave',
                'Camera',
                'Film',
            ],
        });
        this._add(DebugSectionId.ROCKS, {
            title: '5 · Rocks zone',
            hint: 'Reefs of dark rocks that the lamp reveals, with foam around them. Sail into one to see a hit.',
            state: GameState.SAILING,
            zone: ZoneId.ROCKS,
            isWreck: false,
            isHeld: false,
            isNearLighthouse: false,
            folderTitles: ['Rocks', 'Foam around rocks', 'Hit on a rock'],
        });
        this._add(DebugSectionId.FOG, {
            title: '6 · Fog zone',
            hint: 'The ring of thick, pale fog before the lighthouse: no sky, the lamp sees only a few metres.',
            state: GameState.SAILING,
            zone: ZoneId.FOG,
            isWreck: false,
            isHeld: false,
            isNearLighthouse: false,
            folderTitles: ['Fog', 'Mist veils', 'Lighthouse', 'Lamp'],
        });
        this._add(DebugSectionId.TYPHOON, {
            title: '7 · Typhoon zone',
            hint: 'Sail ahead: whirlpools turn in the sea and tornadoes cross the route after a few seconds; lightning is frequent here. The centre of a whirlpool still sinks the boat.',
            state: GameState.SAILING,
            zone: ZoneId.TYPHOON,
            isWreck: false,
            isHeld: false,
            isNearLighthouse: false,
            folderTitles: ['Whirlpools', 'Tornadoes', 'Lightning'],
        });
        this._add(DebugSectionId.GHOSTS, {
            title: '8 · Ghost ships zone',
            hint: 'After a few seconds, pale ragged wrecks rise from the mist ahead; aim the lamp at them to burn them away.',
            state: GameState.SAILING,
            zone: ZoneId.GHOSTS,
            isWreck: false,
            isHeld: false,
            isNearLighthouse: false,
            folderTitles: ['Ghost ships', 'Smoke', 'Glow on the water'],
        });
        this._add(DebugSectionId.SHIPWRECK, {
            title: '9 · Shipwreck',
            hint: 'The hull gives way: the boat breaks in two and sinks, then the game over screen, which stays until another Show.',
            state: GameState.SAILING,
            zone: ZoneId.NEUTRAL,
            isWreck: true,
            isHeld: true,
            isNearLighthouse: false,
            folderTitles: ['Screen', 'Boat breaking', 'Debris and dust', 'Foam around the wreck', 'Camera'],
        });
        this._add(DebugSectionId.ARRIVAL, {
            title: '10 · Arrival',
            hint: 'The boat starts where the rocks end around the lighthouse (lighthouseClearRadius, 50 m), heading for it: sail ahead to reach it. The game starts here again on reload (?start=lighthouse) until another Show.',
            state: GameState.SAILING,
            zone: null,
            isWreck: false,
            isHeld: false,
            isNearLighthouse: true,
            folderTitles: ['Camera'],
        });
        this._add(DebugSectionId.OUTRO, {
            title: '11 · Outro',
            hint: 'The outro cutscene, after the arrival, game sounds muffled. The screen stays on its last frame until another Show.',
            state: GameState.OUTRO,
            zone: null,
            isWreck: false,
            isHeld: true,
            isNearLighthouse: false,
            folderTitles: [],
        });
        this._add(DebugSectionId.REPAIR, {
            title: '12 · Repair',
            hint: 'The end screen at the lighthouse: crossing time, hull, and on the machine the leaderboard and the record. The screen stays until another Show.',
            state: GameState.REPAIR,
            zone: null,
            isWreck: false,
            isHeld: true,
            isNearLighthouse: false,
            folderTitles: ['Screen'],
        });
    }

    private _add(id: DebugSectionId, section: DebugSection): void {
        if (this._sections.has(id)) throw new Error(`[DebugSectionRegistry]: section '${id}' is already registered`);
        this._sections.set(id, section);
    }

    public get(id: DebugSectionId): DebugSection {
        const section = this._sections.get(id);
        if (!section) throw new Error(`[DebugSectionRegistry]: section '${id}' is not registered`);
        return section;
    }

    public get ids(): DebugSectionId[] {
        return [...this._sections.keys()];
    }
}

export default new DebugSectionRegistry();
