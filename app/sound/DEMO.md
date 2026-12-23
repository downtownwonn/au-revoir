# Demo audio check

This records the original procedural mix. The settings update replaced the book and paper cues with the recordings listed in [CREDITS.md](CREDITS.md) and replaced mute buttons with saved volume sliders.

Chrome Web Audio rendered the 60-second sequence below through the app mixer into a stereo, 24 kHz, 16-bit WAV. The local recording is at `%TEMP%/aurevoir-8211-audio/demo.wav`. It peaks at **−13.1 dBFS** with **−34.0 dBFS RMS**. Energy above 3.5 kHz is 7.9% of the full render, 8.9% during the rain sample and 0.1% during house chat. This was a signal-level check without listening.

Chrome touch emulation verified first-touch audio, the map and room mute controls, persistence after reload, and visibility suspend/resume in an isolated mixer check. The GPU-backed mobile garden check used Medium and level-2 rain with `?hud=1`. Two four-second frame samples each gave 54.4 and 58.5 fps with audio, versus 60.2 and 53.9 fps muted. The averages differed by 0.6 fps within run variation. No JavaScript page errors were reported in that check.

| Time | Sequence |
| --- | --- |
| 00–07 s | Garden beds and music, notebook turn, zone paper and sparkle, opening pop |
| 07–18 s | Grass, path, wood, sand and splash steps, with pant, tag and sniff |
| 18–33 s | Rain rises, birds and stream fade, then sea and lake |
| 33–40 s | Snow hush, then night crickets |
| 40–46 s | House door, room and clock, then chat ducking and send/receive |
| 46–50 s | Album opens, turns and closes |
| 50–57 s | Letter ducking, pencil, paper fold, letter-box lid and envelope |
| 57–60 s | Door closes, indoor beds fade, wind returns |

Levels below are **peak / RMS dBFS** at nominal gain, measured per sound with the app buses and limiter. Effects use their buffer duration and beds use the first four seconds including fade-in. Intermittent beds can be quieter or silent between events. The opening uses an additional ×0.5 volume in the example sequence.

| Paper / effects | Peak / RMS | Dog / UI | Peak / RMS | Beds / house | Peak / RMS |
| --- | ---: | --- | ---: | --- | ---: |
| Pop | −15.9 / −29.3 | Grass | −32.1 / −47.6 | Birds | −31.1 / −51.2 |
| Unfold | −16.2 / −30.7 | Path | −32.0 / −46.6 | Crickets | −43.8 / −60.6 |
| Sparkle | −22.7 / −35.5 | Wood | −30.8 / −43.8 | Wind | −28.7 / −42.4 |
| Page | −14.9 / −31.3 | Sand | −30.2 / −43.4 | Rain | −19.4 / −31.4 |
| Notebook | −15.2 / −31.1 | Splash | −24.8 / −39.6 | Snow | −30.3 / −44.3 |
| Letter | −18.1 / −31.9 | Pant | −27.3 / −42.3 | Stream | −21.6 / −35.2 |
| Fold | −19.1 / −34.9 | Sniff | −24.0 / −39.3 | Sea | −22.3 / −35.6 |
| Pencil | −28.7 / −42.6 | Tag | −33.3 / −46.6 | Lake | −24.9 / −39.3 |
| Lid | −31.8 / −45.6 | Tap | −38.4 / −52.5 | Room | −37.8 / −49.9 |
| Envelope | −20.1 / −34.1 | Slider | −45.0 / −59.7 | Clock | −34.0 / −60.2 |
| Album open | −17.9 / −33.7 | Send | −38.6 / −49.5 | Music | −30.1 / −41.8 |
| Album close | −20.5 / −36.1 | Receive | −32.4 / −44.0 | Door open | −23.9 / −36.1 |
| | | | | Door close | −28.5 / −41.1 |
