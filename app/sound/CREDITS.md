# Audio credits

| App cue | Files and source |
| --- | --- |
| Album open and close, soft button taps | `album-open.ogg`, `album-close.ogg`, `book-place.ogg`, adapted from `bookOpen`, `bookClose`, `bookPlace2` by Kenney Vleugels. [RPG Audio](https://kenney.nl/assets/rpg-audio), CC0 1.0. |
| Album and notebook pages | `page-1.ogg`, `page-2.ogg`, `page-3.ogg`, adapted from takes 4, 5 and 8 by StarNinjas. [10 Book Page Flips](https://opengameart.org/content/10-book-page-flips), CC0 1.0. |
| Letter writing (pencil), album page turns, cottage door open and close | `pencil-1.ogg`–`pencil-4.ogg`, `album-page-1.ogg`, `album-page-2.ogg`, `door-open.ogg`, `door-close.ogg` (2026-12-14), made with [earshot](https://github.com/Leonxlnx/earshot) (MIT) from its catalogue sounds `pencil/write`, `page/turn`, `door/open` and `door/shut`, which are built from public-domain recordings and free to use. Short strokes were cut from the pencil takes; the page was slowed to 0.84–0.88×, softened above 3.6 kHz and given more body below 260 Hz so it reads as a thick card page. |
| Map pop-up unlocks | `unlock-pop-1.ogg`–`unlock-pop-4.ogg` (2026-12-15), made with [earshot](https://github.com/Leonxlnx/earshot) (MIT) using its freely usable `knock/soft` and `note/felt_piano` designs. Three short layers of the soft knock and damped felt note per take, pitched up in steps and low-pass filtered at 3.2 kHz. |
| Letter desk, letter folding, envelopes and unlock fallback | `sheet-lift.ogg`, `sheet-fold.ogg`, `sheet-slide.ogg`, `sheet-unfold.ogg`, adapted from Paper Sound 1–4 by Luckius. [Various Paper Sound Effects](https://opengameart.org/content/various-paper-sound-effects), CC0 1.0. |

The recordings were trimmed, folded to mono, filtered and level-matched. The remaining effects and beds in [sounds.json](sounds.json) are original procedural sounds authored for Au revoir. Their source is [`synth.js`](synth.js), including the opening pop and the 32-second music-box loop. Unlocks use the previous recording as the first fallback, then the procedural unfold if the recordings are unavailable.

## Replacing a sound

Place licensed audio under `app/sound/files/`. Set the sound's `source` in [sounds.json](sounds.json) to the filename, or a list of filenames for take variation. Keep the existing gain and bus as a starting point. Match a looping file's endpoints. When adding a file, add the specific file to the repository allowlist if needed and record its author, source URL and licence here.

## For the owner to download

- [Tiny Dog Bark](https://freesound.org/people/qubodup/sounds/813120/) by qubodup, adapted from Glitchedtones, CC0. A single 0.22-second Shih Tzu bark to audition for an occasional greeting. The demo leaves the bark silent.
- [Dog Shih Tzu Bark Single 06](https://freesound.org/people/Glitchedtones/sounds/372527/) by Glitchedtones, CC0. The original single bark to try if the trimmed recording feels too sharp.
