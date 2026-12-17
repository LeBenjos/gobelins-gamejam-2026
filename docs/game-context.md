# Game context: Le Dernier Passage

What the game is, for anyone (human or Claude) working on it. How the code is built is in `AGENTS.md` and `readme.md`; this file is about the game. Status as of 17 December 2026.

## Pitch

A two-player cooperative horror navigation game for the Gobelins **Axis arcade machine**, made during the 2026 game jam.

Rog and Axo, the two keepers of the Poiskaye lighthouse, get an emergency call from the coast guard: a violent storm is coming and the lighthouse's lights have failed. They must sail through the first waves of the storm in the dark, reach the lighthouse, repair its lights and keep ships from running aground.

- **Win:** reach the lighthouse before the timer runs out, then repair it.
- **Lose:** the hull takes too many hits (rocks, monsters), or the storm timer runs out.
- **Audience:** people who like arcade games, demanding challenges and some story.
- **Length:** about five minutes of sailing (a 1500 m route to the lighthouse). Each run draws its own map; an endless mode with scores may come later.

## The two roles

|          | Player 1: pilot                                                                                                             | Player 2: scout                                                                                       |
| -------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Device   | Axis arcade machine (two joysticks and buttons)                                                                             | Gyro-dynamo controller made by the M1 students (gyroscope + crank)                                    |
| Job      | Steer the boat between obstacles, use the horn and cut the light                                                            | Aim the boat's searchlight to reveal obstacles and drive monsters away, keep the lamp charged         |
| Controls | Joystick 1 up / down: speed up, slow down. Joystick 2 left / right: steer. Button A: horn (sonar). Button X: cut the light. | Tilt the controller to aim the beam, near or far (gyroscope); turn the crank to recharge; recalibrate |

The boat always moves forward at a gentle speed; there is no auto-scroll, the boat itself advances. Keyboard, mouse and USB gamepad play the same controls, so the game can be exported to the web.

## Core mechanics

- **Searchlight:** the sea is dark and misty; only what the beam lights is visible, apart from the boat itself: a faint deck lantern lights the boat, the waves and the mist a few metres around it, and thins that mist a little whatever the zone. The lamp sits low on the deck and casts a round spot: wide and short when aimed near, narrow and long when aimed far. It behaves like a horror-game flashlight: hot core, soft edges, hand-held sway (stronger while cranking and in the storm), flicker and short dropouts when the charge is low.
- **Charge:** the lamp drains as it is used, faster when aimed far. When it is low it flickers, then goes out. Turning the crank recharges it.
- **Overload:** cranking too hard fills an overload gauge; at the limit the surge knocks the lamp's lens out of alignment and the lamp cuts out until the scout recalibrates the lens with the controller, about 3 s in the dark, and comes back half charged. The HUD names the control of the device in use (controller button, gamepad right-stick click, keyboard T).
- **Calibration:** each run starts with a forced calibration. After the menu, the game waits for the scout to trigger the recalibration by hand (controller button, gamepad right-stick click, keyboard T); the boat sets off once it is done. A calibration triggered in the menu does not count. With the real controller, a calibration during which it turns more than about 10° fails, and the game asks for it again.
- **Horn (pilot, button A):** a sonar wave, a bright ring that spreads across the sea from the boat in about 3.5 s and fades out before the edge of the drawn sea, outlines the rocks (and later the monsters) it crosses within 70 m for about 4 s, through the fog and the dark. Long cooldown (30 s), shown on the HUD.
- **Light cut (pilot, button X):** empties the battery at once, to cross the kraken's waters in the dark; cranking brings the light back.
- **Hull:** collisions and monster attacks wear the hull down. The boat model has 3 versions, more and more damaged; at each change, the pieces it loses break off in a cloud of dust, fly and sink; the hull blinks only on hits that leave its look unchanged. When the hull gives way, the boat drifts clear of the rock and loses way; it starts to settle at once and its hull buckles behind the cabin while the camera swings close to its side, the side away from the rock, and settles there; as it arrives, the climax: the boat snaps in two with a jolt, a burst of splinters, dust and spray: the bow half, cabin and lamp, rears up, the stern half tips the other way, and both slide under while the lamp flickers out and the deck lantern dies; from the hit, foam boils around the wreck and ripples spread from it, fading as it settles, and the snap sends a ring of foam across the water; the screen then fades to black and the game returns to the menu.
- **Storm:** it grows toward the lighthouse: bigger swell, gusts that drift the boat sideways, waves that turn its heading, a wilder lamp, rain from a light drizzle at the start to a downpour, slanted by the wind and seen only where the lamp, the lantern or lightning lights it, its drops leaving small rings on the lit water. The wind circles the lighthouse, like the typhoon to come; the rain, the clouds and the mist all go with it. In the safe circle around the lighthouse (the rock-free 50 m) it dies down to the calm of the start.
- **Storm timer:** time limit before the storm catches the boat and it sinks.
- **Bonuses (secondary):** pick-ups that repair the boat or the lamp.
- **Lightning:** thunder sometimes lights up the sea and the mist for a moment, rarely in the open sea, often in typhoon zones.
- **Lighthouse:** in the menu it still shines white, beams and sky glow included, but every few seconds it glitches: for a split second it flickers red, the mist, rain and sky glow with it, a foretaste of what is coming; from the calibration on, its red emergency light stays on, with red beams sweeping the sky (in the fog ring, only a small red point and faint, soft beams show through); the tower itself, near black, is lost in the mist and only shows near the end: from about 160 m its lantern room, lit red from inside, and a red rim along the top of the tower pierce the mist, fully within 40 m, while the rest stays a dark silhouette. There is no HUD marker: the light is the guide.
- **Ending:** at the lighthouse both players repair it together in a quick-time event: the pilot mashes a button while the scout cranks fast. Then the light comes back over the sea.

## Zones (decided 17 December)

The map is a set of rings around the lighthouse. From the edge inward: the open sea, neutral (few rocks), scattered with round typhoon, rocks and ghost ship patches of various sizes that players cross or sail around; then a ring of fog all the way round; then the kraken ring; then a small safe circle around the lighthouse. A run crosses about three patches on its route, drawn at random each run with repeats possible; more fill the rest of the open sea for players who stray. Intensity rises ring after ring and with the storm, which grows toward the lighthouse. Any monster hit costs 1 hull point.

| Zone        | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Countered by light?                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Neutral     | Fewer rocks.                                                                                                                                                                                                                                                                                                                                                                                                                                                 | No                                                |
| Rocks       | Dense reefs: clusters and ridges of rocks of all sizes, with a free channel along the route.                                                                                                                                                                                                                                                                                                                                                                 | No: light only reveals them, the pilot must dodge |
| Fog         | The ring between the open sea and the kraken ring (300 to 600 m from the lighthouse). Much thicker, paler mist that swallows the sky: no clouds, no horizon, the lighthouse is only a small blurred red point, its beams still sweeping but faint and soft. Rocks melt into the mist beyond about 25 m and loom up as dark silhouettes closer in; the beam lights a milky wall, sees about 8 m and reaches 25 m at most, so running out of charge is deadly. | Partly: the beam is the only way to see           |
| Typhoon     | Whirlpools beside the route pull the boat toward their centre and sink it at once; tornadoes roam and throw the boat aside (1 hull point). Escaped with heading and speed. They show in the beam (foam catches the lamp), under the horn and in lightning flashes, which are frequent here.                                                                                                                                                                  | No                                                |
| Ghost ships | Ships that charge at the boat; held in the beam, they dissolve. Their own zone, and rare roamers elsewhere.                                                                                                                                                                                                                                                                                                                                                  | Yes                                               |
| Kraken      | The final ring around the lighthouse (within 300 m). One kraken surfaces a tentacle at various spots; tentacles are drawn to light, so the ring is crossed in the dark; a glowing lure shows where each one is. A grab costs 1 hull point, then the tentacle sinks. A small safe circle holds the lighthouse.                                                                                                                                                | No: light draws it, the light cut is the answer   |

## Jury feedback after week one

- Work on level and pacing for horror: increase intensity progressively.
- One very scary Kraken rather than many.
- Use the light going off as a mechanic (obstacles or monsters attracted by light).
- Use every feature of the controller and its gyroscope.
- Turn the calibration bug into a feature.
- Make the lamp flicker when overcharged.
- Music and sound are very important.

## Art and presentation

- Third-person camera behind the boat. The menu shows the lighthouse up close: the camera circles it slowly about 50 m out, its black tower against the lit mist, banks of mist drifting across its foot, backlit by the lantern, instead of the sky's clouds, steady rain lit by the lighthouse, lightning every few seconds that whitens the whole sky behind the tower, the lantern room glowing above the title and the beams sweeping the sky (the sea, rain, mist and sky are drawn around this viewpoint instead of the boat). Leaving the menu cuts to the boat: during the calibration the camera is just behind it, looking at the lighthouse's glow on the horizon, the boat drifting in the foreground while the camera rocks gently as if afloat on the swell; once calibrated, it rises behind the boat in about 4 s while the boat sets off, the lighthouse staying put in the frame, its bow lifting as it speeds up, with an engine-start rumble.
- Dark, foggy night at sea; grey palette, the lighthouse is the red accent. The image is black and white except for red, the boat, rocks and lighthouse in near-black toon shading (three flat tones, the lantern's light in steps too), the rocks dark silhouettes against the lit mist whose foot melts into the haze at the waterline, with film grain, a vignette and an exposure that adapts like an eye to the lamp's power (it opens up when the lamp dies), not to where it aims.
- The lamp lights the mist it crosses, and its cone thins out where it meets the water so the lit sea shows through; mist drifts in the lighthouse's glow and veils tall rocks.
- The sea is a dark, choppy swell with sharp crests, rolling in from the lighthouse so the boat heads into it, foam on the strongest ones and around the rocks, rougher as the storm grows. It is nearly black: under the searchlight and the deck lantern it glows a dim grey from within (light scattered under the surface) and glitters with fine glints that change shape as the ripples cross each other, with a trail in the beam that follows the aim and fades when the lamp dims. The boat leaves a foam wake that follows its path: two arms spreading in a V from the bow, lines of water pushed outward along the bow, churned water behind the stern; it breaks up and fades within a few seconds, and only shows where the lamp or the lantern lights it. Drops of water spray from both sides of the bow and from behind the stern, and fall back behind the boat, more as it speeds up.
- Intro and outro cutscenes (being drawn).
- Sound bank and music in progress; sound is a priority.

## Where things stand

- The jam prototype (separate repo, `gamejam-prototype`) validated the duo; this repo is the real game, rebuilt in the boilerplate's architecture.
- Built: sailing, rocks as reefs, the hull and its damaged boat models, the lamp (charge, overload and recalibration, flashlight look), the storm, the zone layout with the neutral, rocks and fog zones, the horn and the light cut, the HUD, the menu, the look (fog, mist, lighthouse, post-processing). In `#debug`, `forcedZone` (Zone Model) turns the whole sea into one zone for testing.
- To do: the typhoon, ghost and kraken monsters, the storm timer, the final repair, lightning, bonuses, tutorial, intro and outro, sound and music.
- Roadmap: GitHub project [specs-gamejam-gobelins-2026](https://github.com/users/ZeToMane/projects/3). Epics are issues labelled `epic` (E0 foundations → E7 climax); open team questions are issues labelled `decision`.
