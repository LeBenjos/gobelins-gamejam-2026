# Game context: Le Dernier Passage

What the game is, for anyone (human or Claude) working on it. How the code is built is in `AGENTS.md` and `readme.md`; this file is about the game. Status as of 14 December 2026.

## Pitch

A two-player cooperative horror navigation game for the Gobelins **Axis arcade machine**, made during the 2026 game jam.

Rog and Axo, the two keepers of the Poiskaye lighthouse, get an emergency call from the coast guard: a violent storm is coming and the lighthouse's lights have failed. They must sail through the first waves of the storm in the dark, reach the lighthouse, repair its lights and keep ships from running aground.

- **Win:** reach the lighthouse before the timer runs out, then repair it.
- **Lose:** the hull takes too many hits (rocks, monsters), or the storm timer runs out.
- **Audience:** people who like arcade games, demanding challenges and some story.
- **Length:** a short arcade slice, one fixed run with a planned rhythm. An endless mode with scores may come later.

## The two roles

|          | Player 1: pilot                                                                                                                                 | Player 2: scout                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Device   | Axis arcade machine (joystick and buttons)                                                                                                      | Gyro-dynamo controller made by the M1 students (gyroscope + crank)                            |
| Job      | Steer the boat between obstacles                                                                                                                | Aim the boat's searchlight to reveal obstacles and drive monsters away, keep the lamp charged |
| Controls | Joystick to steer; forward / back and boost on the buttons (another option tested: one joystick for forward / back, the other for left / right) | Tilt the controller to aim the beam (gyroscope), turn the crank to recharge                   |

The boat always moves forward at a gentle speed; there is no auto-scroll, the boat itself advances. Keyboard keys must be offered too, so the game can be exported to the web.

## Core mechanics

- **Searchlight:** the sea is dark; only what the beam lights is visible. The scout aims it with the gyroscope.
- **Charge:** the lamp drains as it is used. When it is low it flickers, then goes out. Turning the crank recharges it. The beam opening may depend on the charge level (in steps, or by fast cranking: to be tested).
- **Overheat:** cranking too fast makes the lamp flicker, then break; the scout is left in the dark and must recharge it fully.
- **Hull:** collisions and monster attacks wear the hull down. The boat model has 3 versions, more and more damaged.
- **Storm timer:** time limit before the storm catches the boat and it sinks.
- **Bonuses (secondary):** pick-ups that repair the boat or the lamp.
- **Lightning:** thunder sometimes lights up the sea for a moment.
- **Lighthouse:** visible from far away as a flashing red light, since its batteries are failing.
- **Ending:** at the lighthouse both players repair it together in a quick-time event: the pilot mashes a button while the scout cranks fast. Then the light comes back over the sea.

## Obstacles

| Obstacle              | Countered by light?                               |
| --------------------- | ------------------------------------------------- |
| Rocks                 | No: light only reveals them, the pilot must dodge |
| Swell / waves         | No                                                |
| Whirlpool, waterspout | No                                                |
| Fog                   | Yes                                               |
| Ghost ship            | Yes                                               |
| Kraken (see below)    | Yes                                               |

## Rhythm and the Kraken (decided 14 December)

- Intensity must **rise gradually** over the run; each obstacle appears on a planned rhythm and is introduced before it is tested for real.
- **One giant Kraken**, not several. It is present throughout the run but heard, not seen, to build dread. At the end, in front of the lighthouse, it rises from the water, seen only as an outline: the pilot must dodge it and the scout must light it to escape and reach the lighthouse.
- "Light off as a feature" (monsters drawn to light) was tried for the Kraken phase but made the scout passive; it may be used in the fog phase instead.
- The gyroscope's calibration drift may become a feature ("the gyroscope is not broken, it's crazy"), possibly in the fog phase too.

## Jury feedback after week one

- Work on level and pacing for horror: increase intensity progressively.
- One very scary Kraken rather than many.
- Use the light going off as a mechanic (obstacles or monsters attracted by light).
- Use every feature of the controller and its gyroscope.
- Turn the calibration bug into a feature.
- Make the lamp flicker when overcharged.
- Music and sound are very important.

## Art and presentation

- Third-person camera behind the boat.
- Dark, foggy night at sea; grey palette, the lighthouse is the red accent.
- Intro and outro cutscenes (being drawn).
- Sound bank and music in progress; sound is a priority.

## Where things stand

- The jam prototype (separate repo, `gamejam-prototype`) validated the duo; this repo is the real game, rebuilt in the boilerplate's architecture.
- Roadmap: GitHub project [specs-gamejam-gobelins-2026](https://github.com/users/ZeToMane/projects/3). Epics are issues labelled `epic` (E0 foundations → E7 climax); open team questions are issues labelled `decision`.
