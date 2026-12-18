# The audio system, explained

How sound works in _Le Dernier Passage_: what each piece does, how to add your own sounds and music, and how to tune everything without touching code.

The first half is for everyone: sound designers, composers, game designers. The parts marked **🛠 For devs** go into the code.

---

## 1. The big picture: a sound engineer at a concert

Picture a live concert. On stage there are musicians, singers, and a crowd making noise. At the back of the room sits the **sound engineer** with a big **mixing desk**: a row of faders, one per group (drums, vocals, crowd mics), and one master fader for the whole room.

The engineer decides:

- what plays and when (start the next song, fade out the old one);
- how loud each group is (the faders);
- the overall colour of the sound (muffle everything for a dramatic moment);
- where each sound seems to come from (left speaker, right speaker).

Our game has exactly that, in code:

| At the concert                                        | In the game                        | Where it lives                    |
| ----------------------------------------------------- | ---------------------------------- | --------------------------------- |
| The sound engineer                                    | `AudioManager`                     | `src/experiences/managers/`       |
| The mixing desk (faders, master, effects)             | the **mixer** (`AudioMixer`)       | `managers/audios/`                |
| The band, playing songs                               | the **music** (`AudioMusic`)       | `managers/audios/`                |
| The boat's engine and hull                            | the **boat** (`AudioBoat`)         | `managers/audios/`                |
| The searchlight's crank and motor                     | the **lamp** (`AudioLamp`)         | `managers/audios/`                |
| The room's background noise (crowd, air conditioning) | the **ambience** (`AudioAmbience`) | `managers/audios/`                |
| The singers' microphones (one per singer)             | the **voices** (`AudioVoices`)     | `managers/audios/`                |
| The audience's ears                                   | the **listener** (the camera)      | `managers/audios/AudioSpatial.ts` |
| The set list, with notes on each song                 | the **registries**                 | `src/experiences/registries/`     |

**There is only one sound engineer.** The rest of the game never touches the speakers directly. It just asks `AudioManager`: "play the crash sound", "make it scarier". The engineer and their helpers handle the rest.

---

## 2. Words you'll meet

Read this once, then come back to it whenever a word in this guide or the debug panel trips you up.

| Word                       | Plain meaning                                                                                                                                         |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sound** / **SFX**        | A short sound that plays once: a crash, a creak, a roar.                                                                                              |
| **Loop**                   | A sound that repeats forever without a gap: the sea, a hum, a music track.                                                                            |
| **Bus**                    | A fader on the mixing desk. Every sound goes into one: **music**, **ambience**, **sfx** or **ui**. Turn a bus down and everything on it gets quieter. |
| **Voice**                  | One "microphone" that can play one sound at a time. We have 24, so at most 24 short sounds at once.                                                   |
| **Priority**               | When all 24 voices are busy, a more important sound can take over a less important one.                                                               |
| **Crossfade**              | One track fades out while the next fades in, overlapping.                                                                                             |
| **Bar** (or measure)       | A musical unit: with 4 beats per bar, "1-2-3-4" is one bar. We switch music on a bar so the change lands on the beat.                                 |
| **BPM**                    | Beats per minute: the tempo of a track.                                                                                                               |
| **Layer** (or stem)        | One part of a music track (drums, strings, drone) that can be turned up or down on its own.                                                           |
| **Intensity**              | A number from 0 (calm) to 1 (panic) the game computes all the time. It decides which music layers are heard.                                          |
| **Bed**                    | A continuous ambience loop (waves, rain).                                                                                                             |
| **Scatter**                | Ambience sounds dropped at random moments (a distant whale song).                                                                                     |
| **Pan**                    | Left/right position in the speakers: -1 is full left, 0 is centre, 1 is full right.                                                                   |
| **Spatial** / **3D sound** | A sound placed somewhere in the 3D world. Its volume and side depend on where the camera is and where it looks.                                       |
| **Listener**               | The "ears" of the game: the camera.                                                                                                                   |
| **Emitter**                | A looping 3D sound attached to something that moves (the Kraken's breathing, the lighthouse's hum).                                                   |
| **Low-pass filter**        | Cuts the high frequencies, so the sound becomes dull and muffled, as if heard through a wall or under water.                                          |
| **Snapshot**               | A saved "look" of the mixing desk (filter + fader levels) we can switch to, like a scene on a lighting desk.                                          |
| **Ducking**                | Briefly lowering the music when a big sound plays, so the big sound cuts through. Like a DJ lowering the track to speak into the mic.                 |
| **Playback rate**          | How fast a file is read: above 1 it is faster and higher, below 1 slower and deeper. The engine and the crank use it to rev up.                       |

---

## 3. How it all connects

Every sound travels the same road, from its source to the speakers:

```
 sound sources                        the mixing desk                                    out
┌──────────────────┐
│ music + layers   │──► MUSIC bus ────┐
├──────────────────┤                  │
│ ambience beds    │──► AMBIENCE bus ─┤   each bus:                      ┌──────────────┐
│ + scatters       │                  ├─► volume ► snapshot ► duck ─────►│ master       │──► 🔊
├──────────────────┤                  │                                  │ low-pass     │
│ voices (sfx, 3D) │──► SFX bus ──────┤
│ engine, lamp     │                  │                                  │ + master vol │
│ emitters (3D)    │                  │                                  └──────────────┘
├──────────────────┤                  │
│ menus, UI        │──► UI bus ───────┘
└──────────────────┘
```

Each bus passes through three faders in a row:

1. **volume**: your mix ("music at 60 %"). Set it once in the debug panel and leave it.
2. **snapshot**: the mood of the moment ("lamp is off: music at 70 %").
3. **duck**: the brief dip when a big sound plays.

Then everything goes through one **master low-pass filter** (used by the snapshots to muffle the whole world) and the master volume (0.7). Sound volumes can go above 1 (the sinking is at 2.6): they are multipliers before that master.

**Why three faders instead of one?** They answer different questions and never fight each other. A snapshot can lower the music without forgetting the volume you picked, and a duck can dip on top of a snapshot.

---

## 4. What the game plays, and when

The sound bank comes from the sound design document (Camille, v2). Its files are in `public/assets/sounds/`, under the names of the bank (`amb_`, `bat_`, `proj_`, `obs_` for ambience, boat, searchlight and obstacles; `_boucle` for a loop, `_01`… for variants picked at random, never twice in a row). The loops that must not click are WAV: the four engine loops, the searchlight squeak and the obstacle, bell and heartbeat loops (section 4.4). Every value below is tunable in `#debug` → **Audio**.

### 4.1 Ambience

| Sound                    | When                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Waves (loop)             | Always. Gain `0.85 + 0.34 × bedMix`.                                                                                                                                  |
| Rain (loop)              | Always. Gain `0.15 + 0.31 × bedMix`.                                                                                                                                  |
| Thunder (7 variants)     | After every lightning flash of `StormModel`, 0.3 to 1.2 s later (the storm is far away). Gain `0.55 + 0.45 × storm`: it comes closer as the storm grows.              |
| Whale songs (4 variants) | While sailing only: the first at 12 s, then every 18 to 35 s. Slower and deeper (rate 0.82 to 0.98), muffled under 1600 Hz as if under water, random side, gain 0.32. |

`storm` is the storm's intensity (`StormModel.intensity`, 0.1 at the start to 1 near the lighthouse, back to calm in its safe circle); in the menu, which shows the lighthouse in the rain, it is a fixed `menuStorm` (0.6). `bedMix` goes from 0 to 1 as the storm goes from 50 % to 75 %, smoothed. Both beds are scaled by the moment: 0.6 in the menu, 1 in the run, 0.5 once at the lighthouse. When the hull gives way, they drop by 75 % and come back over 6 s.

### 4.2 The boat

| Sound                      | When                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine (4 loops mixed)     | Idle, slow and fast loops crossfade with the speed (as a share of the top speed): idle below 3 to 30 %, slow in between, fast from 50 to 85 %. Each one also revs up with the speed (playback rate). While the boat slows down, a deceleration loop takes over. Holding the throttle makes it 18 % louder. Full in the run, at half while calibrating (the boat idles), silent otherwise: the engine dies when the hull gives way. |
| Hull creaks (8 variants)   | When the hull is under stress: turning hard at speed, speeding up, braking hard. At most one every 1.3 to 2.6 s, louder the harder the stress.                                                                                                                                                                                                                                                                                     |
| Horn                       | When the pilot sounds the horn.                                                                                                                                                                                                                                                                                                                                                                                                    |
| Rock impact                | When the boat touches a rock (even while it can't lose a point), and on any hit that costs a hull point (ghost ship, tornado). Never twice within 0.3 s.                                                                                                                                                                                                                                                                           |
| Sinking (underwater blast) | When the hull gives way (rocks, monsters or the whirlpool), 0.08 s after the hit, gain 2.6.                                                                                                                                                                                                                                                                                                                                        |

### 4.3 The searchlight

Only while sailing; silent in every other phase.

| Sound                  | When                                                                                                                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crank (loop)           | While the scout cranks the dynamo: louder and higher the faster they crank.                                                                                                                           |
| Coast (loop)           | While the lamp has charge: the wheel turning freely, slower and deeper as the charge drops. It fades out while cranking, to leave room for the gears, and stops when the lamp is empty or overloaded. |
| Low-charge alarm       | Once when the charge drops into the "low" range, where the lamp starts to flicker. It plays again only after the charge went back above 50 %. Not after a light cut.                                  |
| Rotation squeak (loop) | While the searchlight turns on its mount, louder and higher the faster it turns.                                                                                                                      |
| Short circuit          | When the overload knocks the lens out (`LampModel.onOverload`), placed on the lamp.                                                                                                                   |
| Lights back on         | When the scout has recalibrated the lens (`LampModel.onRecover`): a clunk and the buzz of the lamp coming back, placed on the lamp.                                                                   |

### 4.4 Obstacles and the storm timer

`AudioHazards` reads the obstacle models every frame and moves one 3D emitter per obstacle, so each one is heard from where it is: louder as it comes closer (`refDistance` in `SoundRegistry`), panned to its side, muffled with distance. An emitter only plays while its volume is above zero; everything stops outside the sailing phase. Tuned in `#debug` → **Audio** → **Hazards**.

| Sound                      | When                                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tornado wind (loop, 3D)    | On each tornado, 4 m up its funnel, at its presence (it fades in and out with the funnel). `refDistance` 14 m: heard from where it spawns, 40 to 55 m out. |
| Whirlpool churn (loop, 3D) | On the two nearest whirlpools within 80 m, fading in over the last 25 m. `refDistance` 12 m.                                                               |
| Whirlpool swallow          | When a whirlpool swallows the boat (`TyphoonModel.onSwallow`), at its eye, on top of the sinking blast.                                                    |
| Ghost whispers (loop, 3D)  | On each ghost ship, at its presence, fading as it burns. `refDistance` 7 m, so a horde is a murmur until one comes close.                                  |
| Ghost burning (loop, 3D)   | On each ghost ship held in the beam: rises with its exposure, then dies with it as it burns away.                                                          |
| Bell buoy (loop, 3D)       | In the fog ring, at its weight: a bell that slowly circles the boat 35 m out, somewhere in the mist.                                                       |
| Heartbeat (loop)           | In the last 25 s of the storm timer, from 35 % to full volume and up to 1.35× faster as time runs out.                                                     |

These sounds come from Freesound (high-quality previews, made into seamless mono loops or trimmed one-shots). Four are CC-BY and must be credited:

| File                              | Sound                                                                         | Licence   |
| --------------------------------- | ----------------------------------------------------------------------------- | --------- |
| `obs_tornade_vent_boucle.wav`     | "210523_1598_FR_StrongWind" by kevp888, https://freesound.org/s/573289/       | CC BY 4.0 |
| `obs_tourbillon_boucle.wav`       | "CD_LUMIERE_005FX_Abyss" by kevp888, https://freesound.org/s/706096/          | CC BY 4.0 |
| `obs_tourbillon_englouti.wav`     | "Sinking_Submarine" by gkillhour, https://freesound.org/s/267223/             | CC BY 4.0 |
| `proj_court_circuit.mp3`          | "Short circuit, A" by Moulaythami, https://freesound.org/s/576590/            | CC BY 4.0 |
| `obs_fantome_murmures_boucle.wav` | "Ghost Whispers" by Litruv, https://freesound.org/s/175944/                   | CC0       |
| `obs_fantome_brulure_boucle.wav`  | "bonfire flames sizzling" by florianreichelt, https://freesound.org/s/563764/ | CC0       |
| `amb_cloche_bouee_boucle.wav`     | "S29-19 Bell buoy" by craigsmith, https://freesound.org/s/675693/             | CC0       |
| `proj_recalibrage.wav`            | "Gym Lights Powering Up" by OBXJohn, https://freesound.org/s/262510/          | CC0       |
| `amb_coeur_boucle.wav`            | "heart beat" by greyseraphim, https://freesound.org/s/21409/                  | CC0       |

### 4.5 Not there yet

Two 4-bar loops at 90 BPM, made in GarageBand: strings (`music-strings.wav`) and a choir (`music-choir.wav`). Both are WAV so they loop without a gap. GarageBand renders a loop from silence, so the start of each file was filled with a mirrored, fading copy of its end: the seam is continuous.

| Music           | When                                           | What plays                                                                                                                                      |
| --------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `MUSIC_STRINGS` | menu, tutorial                                 | The strings, full (volume 1).                                                                                                                   |
| `MUSIC_SAILING` | calibration, ready, sailing, at the lighthouse | The same strings, quieter (0.4), and the choir as an **occasional** layer (0.7 of that): it rests 2 to 4 loops, comes in for 1 to 2, and so on. |

The intro, outro and game over have no music. Going from the menu music to the sailing music crossfades over 3 s on a bar, and the strings carry on from the same point in their loop: they only get quieter.

### 4.6 The Kraken

`AudioKraken` follows the Kraken and its tentacles every frame, while sailing and during the game over, where its death sequence plays; `AudioManager` hands it the Kraken's events. Tuned in `#debug` → **Audio** → **Kraken**.

| Sound                       | When                                                                                                                                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Presence (loop)             | A deep underwater bed (`krk_fond.mp3`), at the boat's weight in the Kraken ring (it fades in at its edge), louder once the eye watches. Fades over about 4 s.                                                         |
| Zone entry                  | When the Kraken wakes (the boat enters the ring): `krk_fond_entree_zone.mp3`. Ducks the music and ambience by 35 %.                                                                                                   |
| Kraken under the water      | When the eye starts to watch (`KrakenPhase.WATCH`): `krk_kraken_sous_l_eau.mp3`. Ducks by 35 %.                                                                                                                       |
| Emergence (3 variants, 3D)  | When a tentacle breaks the surface, where it comes out: a water eruption with bubbles and falling spray.                                                                                                              |
| Streaming water (loop, 3D)  | On each tentacle above the water, at the share of it out of the water: water pouring off it, drips and the creak of its flesh.                                                                                        |
| Wind-up (3D)                | When a tentacle rears back to strike, on its body: `krk_tentacule_attaque.mp3`, whose loudest hit lands about 2.25 s in, with the slam.                                                                               |
| Whip (3D)                   | When it lashes down, at its tip: the air torn in 0.45 s, ending on the impact.                                                                                                                                        |
| Slam (3 variants, 3D)       | When it hits the water (`TentaclesModel.onSlam`), where it lands: a wet slap, a sub boom and a splash. Ducks by 40 %. A hit on the boat adds the rock impact.                                                         |
| Submersion (2 variants, 3D) | When a tentacle goes back under: suction and glugs.                                                                                                                                                                   |
| Eye heartbeat               | On each of the eye's three warning beats (`onEyeBeat`), louder each time (0.7, 0.85, 1).                                                                                                                              |
| Eye opening                 | When the eye opens (`onEyeOpen`): a wet unsticking and a deep growl. Ducks by 40 %.                                                                                                                                   |
| Gaze (loop)                 | While the eye is open, at its openness: a low beating cluster and a thin ringing. It rises up to 25 % in pitch as the boat speeds up toward the speed that wakes the eye (`KrakenModel.speedLimit`): the cue to stop. |
| Eye closing                 | When the eye closes (`onEyeClose`): a squelch and a long exhale with bubbles, the relief.                                                                                                                             |
| Roar                        | When the Kraken takes the boat (`TentaclesModel.onWrap`, on any wreck in the ring), 0.2 s after the sinking blast. Ducks by 60 %.                                                                                     |
| Grip (3D)                   | When each of the three arms strikes the boat: a whip, a slap and the wood crushing.                                                                                                                                   |
| Crushed hull                | While the arms hold the boat, until it is 60 % under: the hull creaks, slowed down (rate 0.55 to 0.75), every 0.35 to 0.8 s, from either side.                                                                        |

While the eye watches, the `KRAKEN_WATCH` snapshot lowers the music and ambience (section 5.6), and the whale songs stop as soon as the boat enters the ring.

The `krk_*` files are recordings from the sound designer. The other Kraken sounds are made by `assets_source/build_kraken_sounds.py` (Python, standard library only, and `ffmpeg`): filtered noise for the water, the air and the flesh, sub thumps, and sounds of the bank slowed down for the voice (whale songs for the eye opening and the roar, thunder for the rumbles, the rock impact and hull creaks for the grip). Nothing in them slides in pitch through a narrow filter or bubbles in pure tones: that is what makes a sound cartoonish (a stretched rubber band, a bloop). Run it again after changing a recipe (`python3 assets_source/build_kraken_sounds.py`): it rewrites the `kraken_*` files. To replace one with a recording, overwrite its file keeping the same name.

### 4.7 Not there yet

The template tracks stay as an example of layers driven by intensity, playable from the debug panel.

## 5. Everyday recipes

Every recipe follows the same three moves:

1. **Drop the file** in `public/assets/sounds/`.
2. **Give it a name and describe it** in a registry, a file that lists every sound with its settings.
3. **Use it**, from the game or from the debug panel.

### 5.1 Add a sound effect

_Example: a crash when the hull hits a rock._

**Step 1.** Put `hull-hit.wav` in `public/assets/sounds/`.

**Step 2.** Give it a name in `src/experiences/constants/SoundId.ts`:

```ts
export const SoundId = {
    // ...the sounds already there
    HULL_HIT: 'HULL_HIT',
} as const;
```

**Step 3.** Describe it in `src/experiences/registries/SoundRegistry.ts`, inside `init()`:

```ts
this._add(SoundId.HULL_HIT, {
    path: AssetUtils.GetPath('sounds/hull-hit.wav'),
    busId: AudioBusId.SFX,
    volume: 0.9,
    pitchVariation: 0.08,
    priority: 2,
    refDistance: 6,
    duckAmount: 0.4,
});
```

What each setting means:

| Setting          | What it does                                                                                                   | Typical values                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `path`           | Where the file is, from `public/assets/`.                                                                      | `'sounds/hull-hit.wav'`                                           |
| `busId`          | Which fader it goes through.                                                                                   | `SFX` for game sounds, `AMBIENCE` for background, `UI` for menus  |
| `volume`         | Its own loudness, a multiplier (it can go above 1 for a quiet file).                                           | 0.3 to 2.6                                                        |
| `pitchVariation` | Each time it plays, the pitch shifts a little at random so it never sounds copy-pasted. 0.1 means up to ±10 %. | 0 for music-like sounds, 0.05 to 0.15 for impacts and footsteps   |
| `priority`       | Who wins when all 24 voices are busy. Higher wins.                                                             | 0 for small stuff, 1 to 2 for important, 3+ for "must be heard"   |
| `refDistance`    | Only for 3D sounds: within this distance (in metres) it plays at full volume, farther it fades.                | 5 for small things, 20 to 80 for huge things (Kraken, lighthouse) |
| `duckAmount`     | How much it pushes the music and ambience down while it plays. 0 = not at all, 0.6 = music drops to 40 %.      | 0 for most sounds, 0.3 to 0.7 for big moments                     |

That's it: the sound now loads with the game and appears in the debug panel's sound list.

**Step 4 (🛠 devs).** Play it from the game. Sounds are triggered by `AudioManager`, actors and behaviors, never by models: a model says "a hit happened" with an `Action`, and the sound side reacts. The game's own sounds listen in `AudioManager._addCallbacks()` (`HullModel.onHit`, `HornModel.onSound`, `StormModel.onStrike`…). A sound tied to something on screen can be a small behavior instead:

```ts
export default class HullHitSoundThreeBehavior extends ThreeBehaviorBase {
    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        HullModel.onHit.add(this._onHit);
    }

    private _removeCallbacks(): void {
        HullModel.onHit.remove(this._onHit);
    }

    private readonly _onHit = (): void => {
        AudioManager.playAt(SoundId.HULL_HIT, BoatModel.x, 0, BoatModel.z);
    };
}
```

Two ways to play a sound:

- `AudioManager.play(SoundId.X)`: plain, centred. Good for UI clicks and for anything "in your head". It takes options: `AudioManager.play(SoundId.X, { volume, pan, rate, cutoff, delay })` (a volume multiplier, -1 to 1 left to right, a playback rate, a low-pass cutoff in Hz, a delay in seconds).
- `AudioManager.playAt(SoundId.X, x, y, z)`: placed in the world. Its volume and side depend on the camera.

### 5.2 Add a music track

_Example: a track for the fog zone._

**Step 1.** Prepare the file (see [section 8](#8-preparing-audio-files) for the rules) and put it in `public/assets/sounds/`.

**Step 2.** Give it a name in `src/experiences/constants/MusicId.ts`:

```ts
MUSIC_FOG: 'MUSIC_FOG',
```

**Step 3.** Describe it in `src/experiences/registries/MusicRegistry.ts`:

```ts
this._add(MusicId.MUSIC_FOG, {
    path: AssetUtils.GetPath('sounds/music-fog.ogg'),
    volume: 1,
    bpm: 72,
    beatsPerBar: 4,
    fadeDuration: 3,
    isBarSynced: true,
    layers: [],
});
```

| Setting        | What it does                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `bpm`          | The tempo of the file. **Ask the composer**: it must be exact, or the changes won't land on the beat.                          |
| `beatsPerBar`  | Usually 4 (or 3 for a waltz, 6 for a 6/8).                                                                                     |
| `fadeDuration` | How long the crossfade with the previous track lasts, in seconds. Short (1 s) feels like a cut; long (4 s) feels like a drift. |
| `isBarSynced`  | `true`: wait for the next bar of the current track before switching. `false`: switch right away.                               |
| `layers`       | Optional extra parts that come in with intensity ([section 5.3](#53-make-the-music-react-intensity-and-layers)).               |

**Step 4 (🛠 devs).** Tell the game when to play it. Each frame, `AudioManager._getMusicId()` answers one question: **"which music should be playing right now?"** It looks the answer up from the game phase ([section 4.4](#44-music)). To play another track while sailing:

```ts
private static readonly _GAME_STATE_MUSIC: Readonly<Record<GameState, MusicId | null>> = {
    [GameState.SAILING]: MusicId.MUSIC_FOG,
    [GameState.GAME_OVER]: null, // null = silence
    // ...
};
```

When zones exist, the answer can depend on the zone too. For example (with a future zone model):

```ts
if (GameModel.state === GameState.SAILING) return ZoneModel.musicId;
```

You never "start" or "stop" music yourself. You only say what _should_ be playing, and the music player takes care of getting there smoothly. It's like telling a DJ "next, play the fog track": you don't touch the turntables.

#### How the switch happens

Say the sailing music is playing, and the boat enters the fog:

```
time ──────────────────────────────────────────────────────────►
sailing  ████████████████████▓▓▓▓▒▒▒▒░░░░
fog                          ░░░░▒▒▒▒▓▓▓▓████████████████████
                    ▲        ▲               ▲
              fog requested  next bar:       crossfade done
                             crossfade starts
```

1. The game asks for the fog music.
2. The player **waits for the next bar** of the sailing music, so the change lands on the beat.
3. Both tracks **crossfade** over `fadeDuration`. The fade follows an "equal-power" curve: a plain straight fade sounds like it dips in the middle; this one keeps the overall loudness steady.
4. If the game changes its mind during a crossfade, the new request **waits** for the crossfade to finish. Fades never pile up into a mess.

### 5.3 Make the music react: intensity and layers

This is how we get "intensity rises gradually" from the jury feedback.

**The analogy:** think of a song as a band. In the calm parts only the pianist plays. As tension rises, the drummer joins, then the strings, then the brass. The musicians were all there from the start, playing along silently. We just raise their faders.

**The layers** are those musicians. Each is an audio file of **exactly the same length and tempo** as the main track, playing in perfect sync. Each has a range of intensity where it fades in:

```ts
layers: [
    {
        id: MusicLayerId.MUSIC_LAYER_FOG_DRUMS,
        path: AssetUtils.GetPath('sounds/music-fog-drums.ogg'),
        volume: 0.6,
        minIntensity: 0.25,   // silent below 0.25
        maxIntensity: 0.5,    // full volume from 0.5
    },
    {
        id: MusicLayerId.MUSIC_LAYER_FOG_STRINGS,
        path: AssetUtils.GetPath('sounds/music-fog-strings.ogg'),
        volume: 0.4,
        minIntensity: 0.6,
        maxIntensity: 0.9,
    },
],
```

(Each layer also needs its name in `src/experiences/constants/MusicLayerId.ts`.)

```
intensity:   0 ─────── 0.25 ──── 0.5 ─────── 0.6 ──── 0.9 ── 1
main track:  ████████████████████████████████████████████████
drums:       ·········· ░░▒▒▓▓██ ████████████████████████████
strings:     ································ ░░▒▒▓▓██ ███████
```

**Intensity** is a number between 0 and 1 the game computes every frame. It's the **strongest** of three things:

| Ingredient | What it measures                                                   | Weight (tunable) |
| ---------- | ------------------------------------------------------------------ | ---------------- |
| progress   | how close the boat is to the lighthouse (0 at start, 1 on arrival) | 0.7              |
| damage     | how broken the hull is (0 = intact, 1 = one hit from sinking)      | 1                |
| darkness   | how weak the lamp is (0 = full, 1 = off)                           | 0.6              |

So with a damaged hull, the music gets tense even at the start of the run. And arriving near the lighthouse makes it build anyway. Changes are smoothed over about a second, so layers swell in rather than pop.

**Occasional layers.** A layer with `isOccasional: true` comes and goes on its own, so it stays special: it rests for `minRestLoops` to `maxRestLoops` loops of the track, then plays for `minAppearLoops` to `maxAppearLoops`, always starting and stopping on the loop's first bar (2 to 4 and 1 to 2 by default, tunable in `#debug` → **Audio** → **Music**). While it plays, its intensity range still applies (`minIntensity` and `maxIntensity` both at 0: always eligible). The sailing choir is one.

🛠 **Devs:** the formula is in `AudioManager._getIntensity()`. When the storm timer or the Kraken exist, add them as new ingredients there (for example, Kraken proximity).

### 5.4 Ambience: the world's background noise

Two kinds, like in a film's sound design:

**Beds** are the constant "room tone": waves and rain. They loop forever, each starting at a random point so they never line up. Their **pan drifts slowly** left and right, so the sea feels alive instead of a static hiss coming from the middle.

**Scatters** are the little events that make a place feel real: a distant whale song now and then. Each time:

- a random sound is picked from its list (**never the same one twice in a row**);
- it gets a random volume, left/right position and playback rate, through its low-pass filter;
- the next one is scheduled after a random wait.

Both are described in `src/experiences/registries/AmbienceRegistry.ts`. Their sounds go in `SoundRegistry` first, on the `AMBIENCE` bus.

```ts
// A bed: the waves, drifting gently between left and right
this._addBed(AmbienceBedId.WAVES, {
    soundId: SoundId.AMBIENCE_WAVES,
    panDrift: 0.15, // how far it drifts (0 = stays centred, 1 = goes fully left/right)
    panDriftSpeed: 0.05, // drift cycles per second (0.05 = one slow sway every 20 s)
});

// A scatter: whale songs, the first at 12 s, then every 18 to 35 seconds
this._addScatter(AmbienceScatterId.WHALES, {
    soundIds: [SoundId.WHALE_1, SoundId.WHALE_2, SoundId.WHALE_3, SoundId.WHALE_4],
    firstDelay: 12,
    minInterval: 18,
    maxInterval: 35,
    minVolume: 1,
    maxVolume: 1,
    panRange: 0.6, // anywhere from 60 % left to 60 % right
    minRate: 0.82, // slower and deeper
    maxRate: 0.98,
    cutoff: 1600, // muffled, as if heard under water
});
```

**Tip for sound designers:** give a scatter 3 to 5 variations. With only one, players notice the repetition within a minute.

**🛠 Devs: making beds react.** Each frame, `AudioManager._updateAmbience()` sets every bed's level (a gain, 0 or more) from the storm and the game phase:

```ts
this._ambience.setBedLevel(AmbienceBedId.RAIN, level * (params.rainBase + params.rainStorm * this._bedMix));
```

Beds play from the menu on; scatters only while sailing, and their first wait (`firstDelay`) starts again at each run.

### 5.5 3D sounds: sounds that live in the world

This matters most for the Kraken, which is "heard, not seen": its position in sound tells the scout where to aim.

**How it works.** The camera is the player's head. Every frame, we tell the audio engine where the camera is and which way it looks. Then for each 3D sound:

- **Which side**: a sound to the camera's left comes out of the left speaker. Turn the camera, and it moves across.
- **How loud**: within `refDistance` it plays at full volume; farther away it fades. Twice that distance is roughly half as loud.
- **How clear**: the farther away, the duller it gets (a low-pass filter). Real sounds lose their high frequencies over distance, so a distant Kraken growl rumbles while a close one has a sharp, wet edge.

```
                 near: loud, clear
                      ▲
   📢 ─ ─ ─ ─ ─ ─ ─ ─ 🎥 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ 📢
   left speaker      camera                   far: quiet, muffled
```

**Two ways to make a 3D sound:**

**A. A one-shot at a point**, for impacts, splashes, a roar from a spot:

```ts
AudioManager.playAt(SoundId.KRAKEN_ROAR, krakenX, 0, krakenZ);
```

**B. A loop that follows something**, for breathing, an engine, a hum. Add a behavior to the actor, in its constructor:

```ts
this._addBehavior(new SpatialSoundThreeBehavior(this, SoundId.KRAKEN_BREATH));
```

That's all. The behavior creates the sound when the world is shown, moves it with the actor every frame, and removes it when the world is left. No actor uses one today: a hum on the lighthouse, faint and muffled at the start and clearer as you approach, would make an audio compass toward the goal, once there is a file for it.

**Choosing `refDistance`:** think "how far away should this still feel close?". A creak on the hull: 3 to 5 m. A Kraken that should be felt across the bay: 40 to 80 m.

**Speakers.** The Axis arcade machine has stereo speakers, so we use simple left/right panning (called "equal-power"). There is also an HRTF mode that simulates real 3D hearing (front, back, above), but it only works well in headphones. You can switch it in the debug panel to compare.

**🛠 Devs:** the listener is set by `MainThreeApp` (at start and on every camera change, so the debug camera works too). The distance and filter settings are global and live in `AudioSpatial`; only `refDistance` is per sound.

### 5.6 Mood changes: snapshots

A **snapshot** changes the whole mix at once: the master filter (how muffled everything is) and each bus's level. It fades in over its own duration.

| Snapshot       | When                             | What it does                                                       | Feeling                             |
| -------------- | -------------------------------- | ------------------------------------------------------------------ | ----------------------------------- |
| `DEFAULT`      | normal play                      | nothing changed                                                    | —                                   |
| `LAMP_OFF`     | while sailing with an empty lamp | everything muffled to 1200 Hz, music down to 70 %, fast (0.3 s)    | "I can't see, everything closes in" |
| `GAME_OVER`    | when the boat sinks              | muffled to 1200 Hz, music lowered, slowly (3 s): blast heard first | "sinking under the water"           |
| `KRAKEN_WATCH` | while the Kraken's eye watches   | music down to 40 %, ambience to 60 %, slowly (2.5 s)               | "the sea holds its breath"          |

🛠 **Devs:** to add one (say `FOG`):

1. Add `FOG` to `src/experiences/constants/AudioSnapshotId.ts`.
2. Add its values to `_DEFAULT_SNAPSHOTS` in `AudioMixer.ts`.
3. Say when it applies in `AudioManager._getSnapshotId()`:

    ```ts
    if (FogModel.isInFog) return AudioSnapshotId.FOG;
    ```

The order of the `if`s in that function is the priority: the first match wins.

### 5.7 Big moments: ducking

When the Kraken roars, you want it to **cut through** everything. Ducking does it automatically: set `duckAmount` on the sound in `SoundRegistry`, and every time it plays:

```
music:  ██████████▄▁▁▁▁▁▁▁▁▁▁▁▁▂▃▅▆████████
                  ▲ roar starts  ▲ roar ends: music comes back (0.8 s)
```

- the music and ambience drop by `duckAmount` in 0.05 s;
- they stay down for the length of the sound;
- they come back over 0.8 s.

Only the Kraken's groan, slams, eye opening and roar duck (35 to 60 %); the sinking lowers the beds by itself (75 %, back over 6 s). Use it sparingly: if every sound ducks, the music keeps pumping up and down, which is tiring. Keep it for the few sounds that must be heard no matter what.

---

## 6. The debug panel: tune without code

Open the game with `#debug` at the end of the URL (`http://localhost:5173/#debug`), **click once** (browsers only allow sound after a first click or key), then open the **Audio** folder.

| Control                  | What it's for                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `contextState`           | Should say `running`. If it says `suspended`, click in the page.                                                                            |
| `soundId` + `play`       | Pick any registered sound and play it.                                                                                                      |
| `playLeft` / `playRight` | Play the chosen sound 15 m to the camera's left or right: the quickest way to check 3D sound.                                               |
| `music`                  | `AUTO` lets the game choose. Pick a track to force it, or `NONE` for silence. Great for listening to crossfades.                            |
| `snapshot`               | `AUTO`, or force one (`LAMP_OFF`, `GAME_OVER`) to hear it.                                                                                  |
| **Intensity**            | The live value, a switch + slider to force it (to hear layers come in), and the three weights.                                              |
| **Weather**              | The live `bedMix`, the storm used in the menu, the bed levels per phase, the waves and rain formulas, the sink duck, the thunder.           |
| **Mixer**                | Mute, master and per-bus volumes, duck attack and release. **Snapshots** inside: every value of every snapshot.                             |
| **Spatial**              | HRTF on/off, how fast sound fades with distance (`rolloffFactor`), and the distance muffling (`nearCutoff`, `farCutoff`, `filterDistance`). |
| **Music**                | Which track is playing and which one is requested, the intensity, whether each occasional layer is on, and its rest and appear loops.       |
| **Ambience**             | Whether the scatters are on (only while sailing), and a `trigger` button per scatter so you don't wait for it.                              |
| **Boat**                 | The live hull `stress`, the engine crossfade points and volume, the deceleration, the creak threshold, delays and gain.                     |
| **Lamp**                 | The live `cranking` and `turning`, the crank speed that counts as "full", the crank and coast gains, the alarm rearm, the squeak.           |
| **Voices**               | How many of the 24 voices are busy, and `stopAll`.                                                                                          |

Each 3D loop on an actor also gets its own volume slider in that actor's folder. The **Storm Model** folder (Game) has a `strike` button: a flash, then its thunder.

⚠️ **The panel doesn't save anything.** Once you like a value, write it down and ask a dev to copy it into the code (the registries for sounds, `_DEFAULT_PARAMS` and `_DEFAULT_SNAPSHOTS` for the rest). Reloading the page brings back the values from the code.

---

## 7. Rules worth knowing

- **Nothing plays before the first input.** Browsers block sound until the player presses a key, clicks, or presses an arcade button. Sounds asked for before that are skipped (not played late). On the arcade machine, the first button press unlocks it.
- **24 voices at once.** Beyond that, a new sound takes the slot of the oldest sound with equal or lower priority, or is skipped if every voice is busy with something more important. Loops (music, beds, engine, lamp, emitters) don't use voices.
- **Everything loads at startup**, with the 3D assets, behind the loading screen. No sound loads mid-game, so there are no hiccups, but every file adds to the loading time and memory.
- **Music loops must be a whole number of bars**, and **layers must match their main track exactly**. Otherwise the bar timing drifts and layers fall out of sync.
- 🛠 **Models never play sounds.** A model signals what happened (`Action`), and an actor, behavior or `AudioManager` reacts. Same rule as for visuals.
- 🛠 **Only talk to `AudioManager`.** The helpers in `managers/audios/` are its internals; the rest of the game shouldn't import them (apart from the `AudioEmitter` type).

---

## 8. Preparing audio files

For sound designers and composers.

| Type                | Format           | Channels                                         | Notes                                                                                                |
| ------------------- | ---------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Short sound effects | `.wav` or `.ogg` | **mono** if it will be placed in 3D, else stereo | Trim the silence at the start, or it will feel late.                                                 |
| Ambience beds       | `.ogg` or `.wav` | stereo is fine                                   | Must loop seamlessly: the end must flow into the start. 10 to 30 s is plenty.                        |
| Music + layers      | `.ogg` or `.wav` | stereo                                           | Whole number of bars. Every layer exactly as long as its main track, exported from the same session. |
| 3D loops (emitters) | `.ogg` or `.wav` | **mono**                                         | Stereo files lose their width once placed in 3D anyway.                                              |

- **Avoid `.mp3` for loops that must not click.** MP3 adds a tiny silence at the start of the file, which makes a gap at every loop: that is why the engine and squeak loops are WAV. Long beds (waves 60 s, rain 22 s) and the crank and coast loops stay MP3, as in the sound design. It's fine for one-shot sounds. (Before shipping a web build, check `.ogg` files play in Safari; the arcade machine runs Chrome, where `.ogg` is fine.)
- **Leave headroom.** Peak around -3 dB rather than 0 dB: many sounds will play at once.
- **Music:** give the devs the exact **BPM** and **beats per bar** of each track.
- **Names:** the sound bank's rule, `family_description[_boucle | _NN]`: `amb_` ambience, `bat_` boat, `proj_` searchlight, `obs_` obstacles, `kraken_` the Kraken, `_boucle` for a loop, `_01`, `_02`… for variants. Music: `music-fog.ogg`, `music-fog-drums.ogg`.
- **Size:** everything loads at startup, so a 3-minute stereo `.wav` (~30 MB) is heavy. Prefer `.ogg` for anything long.

The `template-*.wav` music files are **generated placeholders**, there only to test the music player. To replace any sound, overwrite its file keeping the same name, or change its file name in the registry.

---

## 9. Troubleshooting

| Problem                                 | Likely cause and fix                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| No sound at all                         | Click in the page first. Check `contextState` says `running`, and that **Mixer → isMuted** is off and the volumes are up.                   |
| The game is stuck on the loading screen | A file is missing or its path is wrong. The console says `[AudioManager]: Failed to load sound '…' from path '…'`.                          |
| Error `Sound '…' is not loaded`         | It was played before loading finished, or it isn't in a registry.                                                                           |
| The music changes late                  | It waits for the next bar, then crossfades. Shorten `fadeDuration`, or set `isBarSynced: false` for that track.                             |
| A layer is out of sync                  | The layer file isn't exactly the same length as its main track. Re-export both from the same session.                                       |
| A click or gap when a loop repeats      | The file isn't seamless, or it's an `.mp3`. Use `.ogg` or `.wav` and check the loop in an audio editor.                                     |
| A sound sometimes doesn't play          | All 24 voices were busy with equal or higher priority. Raise its `priority`. **Voices → activeCount** shows how busy they are.              |
| A 3D sound is too quiet from afar       | Raise its `refDistance`, or lower **Spatial → rolloffFactor** (that one affects every 3D sound).                                            |
| A 3D sound doesn't move left/right      | The file may be stereo with everything on one side; use mono. Also check the camera is the listener (`playLeft` should come from the left). |
| Everything sounds muffled               | A snapshot is active (lamp off?). Check **Mixer → Snapshots → snapshotId**.                                                                 |
| The crank never sounds                  | The dynamo's speed never reaches **Lamp → crankReference**: lower it until `cranking` reaches about 1 when cranking hard.                   |

---

## 10. 🛠 For devs: where things are

```
src/experiences/
├── managers/
│   ├── AudioManager.ts          the only entry point: play, playAt, createEmitter, setListener,
│   │                            plus the game rules: _getMusicId, _getIntensity, _getSnapshotId, _updateAmbience,
│   │                            the callbacks (thunder, horn, impact, sink)
│   └── audios/
│       ├── AudioMixer.ts        buses (volume ► snapshot ► duck), master low-pass, snapshots, ducking
│       ├── AudioMusic.ts        two tracks taking turns: bar-synced equal-power crossfades, layers (by intensity or occasional)
│       ├── AudioAmbience.ts     beds (looping, pan drift, levels) and scatters (random one-shots)
│       ├── AudioBoat.ts         engine (4 loops mixed by speed) and hull creaks
│       ├── AudioLamp.ts         crank, coast, squeak loops and the low-charge alarm
│       ├── AudioHazards.ts      3D loops on tornadoes, whirlpools, ghost ships, the fog bell; the heartbeat
│       ├── AudioKraken.ts       the Kraken: presence and gaze loops, a 3D loop per tentacle, its one-shots
│       ├── AudioLoop.ts         one looping sound with a smoothed gain and playback rate
│       ├── AudioVariants.ts     picks one of several sounds, never twice in a row
│       ├── AudioVoices.ts       24 voices for one-shots: stereo (pan, rate, low-pass, delay) or 3D route, priority
│       ├── AudioEmitter.ts      one looping 3D sound (made by AudioManager.createEmitter)
│       └── AudioSpatial.ts      the listener (camera), 3D and distance-filter settings
├── behaviors/threes/
│   └── SpatialSoundThreeBehavior.ts   a looping 3D sound that follows an actor
├── constants/
│   ├── SoundId.ts  MusicId.ts  MusicLayerId.ts
│   ├── AmbienceBedId.ts  AmbienceScatterId.ts
│   └── AudioBusId.ts  AudioSnapshotId.ts
└── registries/
    ├── SoundRegistry.ts         every sound: file, bus, volume, pitch, priority, refDistance, duck
    ├── MusicRegistry.ts         every music: file, BPM, bars, fade, layers
    └── AmbienceRegistry.ts      beds and scatters
```

**Public API of `AudioManager`:**

| Call                                | Use                                                                                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `play(id, options?)`                | Play a sound, centred, with an optional volume, pan, rate, cutoff and delay.                                                                                    |
| `playAt(id, x, y, z)`               | Play a sound at a point of the world.                                                                                                                           |
| `createEmitter(id)`                 | A looping 3D sound you own: `start()`, `stop()`, `setPosition()`, `setVolume()`, `dispose()`. Prefer `SpatialSoundThreeBehavior`, which does all of it for you. |
| `setListener(object3D)`             | Set the "ears". `MainThreeApp` already does it with the current camera.                                                                                         |
| `stopAll()`                         | Stop every one-shot voice.                                                                                                                                      |
| `intensity`, `isLoaded`, `progress` | Read-only state.                                                                                                                                                |

**The game rules are in one place.** The four functions that turn game state into sound decisions all live in `AudioManager`. When a new feature (zones, storm, Kraken) needs to affect the audio, that's where to look first:

| Question                       | Function            |
| ------------------------------ | ------------------- |
| Which music should play?       | `_getMusicId()`     |
| How tense is it?               | `_getIntensity()`   |
| Which mix mood?                | `_getSnapshotId()`  |
| How loud is each ambience bed? | `_updateAmbience()` |
| What reacts to a game event?   | `_addCallbacks()`   |
| How loud is the engine?        | `_getEngineLevel()` |

**How it's built:**

- `AudioManager` is a singleton started by `InitCommand` after the input managers, so it can unlock audio on the first key, click or arcade button. It's also the second asset source of `LoaderManager`: sounds load and decode behind the loading screen.
- Each frame (`TickerManager`), it updates the listener, then (once loaded) intensity, snapshot, music, ambience, the boat, the lamp and the hazards (`AudioBoat`, `AudioLamp`, `AudioHazards`, which read `BoatModel`, `LampModel` and the obstacle models). These run every frame but are cheap: no per-frame allocation, and the audio engine only gets a new value when a target actually changes.
- Web Audio requires a new source node each time a sound starts. That's the one allocation per play, never per frame.
- Music, beds, the engine and lamp loops (`AudioLoop`) and emitters use their own looping sources. Voices are only for one-shots.
- Fades use the audio engine's own scheduling (`setTargetAtTime`, `setValueCurveAtTime`, ramps), so they stay smooth even if a frame drops.

---

## 11. Cheat sheet

| I want to…                               | Do this                                                                                        |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- |
| add a sound                              | file in `public/assets/sounds/` → `SoundId` → `SoundRegistry`                                  |
| play it                                  | `AudioManager.play(SoundId.X)` or `AudioManager.playAt(SoundId.X, x, y, z)`                    |
| add a music track                        | file → `MusicId` → `MusicRegistry` → return it from `_getMusicId()`                            |
| make music build up                      | add `layers` (each with a `MusicLayerId`) and tune the intensity weights                       |
| add background noise                     | sound on the `AMBIENCE` bus → a bed or a scatter in `AmbienceRegistry`                         |
| make a bed react to the game             | `setBedLevel()` in `_updateAmbience()`                                                         |
| attach a looping sound to a moving thing | `this._addBehavior(new SpatialSoundThreeBehavior(this, SoundId.X))` in the actor's constructor |
| make a sound cut through                 | `duckAmount` in `SoundRegistry`                                                                |
| change the mood of the whole mix         | add a snapshot, pick it in `_getSnapshotId()`                                                  |
| listen to / tune anything                | `#debug` → click once → **Audio** folder                                                       |
