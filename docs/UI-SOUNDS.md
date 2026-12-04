# Configure Punchly defaults and sounds

Edit [`config/ui-sounds.ts`](../config/ui-sounds.ts) to customize Punchly’s sound. Each punch has its own entry under `events`. Opening dialogs, switching tabs, and toggling settings use shared entries.

Edit [`config/app-defaults.json`](../config/app-defaults.json) for the packaged appearance, profile placeholders, tracking, leave, reminders, timer, and audio preferences. Use the font name shown in Settings or its internal ID, such as `Manrope` or `manrope`. Use 24-hour `HH:MM` values for times and `0` through `6` for Sunday through Saturday. The file is public with the app. Keep personal profile fields blank. Defaults apply to fresh profiles and settings missing from older profiles or backups.

## Preview locally

From the Punchly folder, use Node.js 24 or later. Run `npm ci` first if dependencies are missing.

```sh
npm run preview:config
```

1. Open the localhost URL printed in the terminal.
2. Under **Sound catalog**, choose a **Pack** and a **Cue**, then click **Play cue**. The catalog has all 12 packs and 78 cue names from the installed UISFX version.
3. Under **Configured sounds**, choose an **Event**, a **Season**, and, for a punch, the **Time of day**. **Play event** uses the cue, volume, and speed resolved by the same code as Punchly. The preview volume slider starts at the packaged sound volume.
4. Under **App defaults**, review the settings and open the live app to try them. Refresh after editing either file. Restart the preview for a fresh profile after saving preferences during a test.

Press **Ctrl+C** to stop the server or use **Stop sound** to stop an audition. Loop cues stop automatically after four seconds. The preview uses a new localhost port and reads both config files on refresh. `npm run preview:sounds` opens the same page.

`npm run preview` and `npm run preview:date` also read the latest `app-defaults.json` on refresh. Saved settings take precedence, so restart the preview and use the new URL to check fresh defaults. Run preflight when you want to package the defaults into the app for a release.

## Available packs

Use the exact name in the first column. These are the packs bundled with UISFX 0.4.0.

| Pack name | Sound character |
| --- | --- |
| `minimal` | Dry and precise with very little tail. |
| `soft` | Warm, rounded felt-like taps. |
| `glass` | Bright crystalline pings. Default for Christmas. |
| `arcade` | Chunky, retro game tones. |
| `mechanical` | Firm switches and relay clicks. |
| `organic` | Textures of wood, water, and stone. |
| `dreamy` | Airy tones with a soft sparkle. Default for New Year’s Day. |
| `scifi` | Clean digital pings with a subtle shimmer. |
| `rubber` | Springy taps with a short rebound. |
| `cinematic` | Deep impacts with polished tails. |
| `studio` | Tactile editing sounds with warm undertones. |
| `zen` | Pure tones and dry wood. Default for regular days. |

## Change a sound

Replace values on the existing event keys. A cue name uses its UISFX defaults, an object lets you adjust those defaults, and `null` silences the event.

```ts
'punch.morningIn': { cue: 'checkpoint', volume: 0.24, playbackRate: 1.1 },
'punch.lunchOut': 'check',
'punch.lunchReturn': null,
```

| Option | Effect |
| --- | --- |
| `cue` | Select a cue from the installed UISFX catalog. |
| `volume` | Cue volume from `0` to `1` before the gain multiplier. Omit it to use the cue’s default. |
| `playbackRate` | `1` is normal speed. Punches also multiply this value by the time-of-day entry in `punchRates`. The player clamps the result to `0.25`–`4`. |
| `cooldownMs` | Minimum time between plays of the same cue in milliseconds. Typing always plays once per trusted text input when enabled. |
| `gain` | Multiplier applied to every cue volume. The result is capped at `1`, then adjusted by the listener’s saved volume. |

Use `pack` to change the regular sound pack. `seasons.christmas` and `seasons.newYear` each have a local month, day, pack, and optional overrides under `events`. Add an existing event key inside the season’s `events` object. A seasonal object overrides only the fields you supply. For example, `'punch.morningIn': { cue: 'reward' }` in the Christmas events changes the cue while keeping its regular volume and speed. Set a seasonal event to `null` to silence it on that date.

The Excel loading event can use a loop cue such as `loading` or `processing`. The loop stops when the export ends or the user leaves the view or mutes audio. In-app mute, listener volume, and the typing preference apply across all packs.

To print the installed pack and cue names in the terminal, run this from the repository root.

```sh
node --input-type=module -e "import { packNames, cueNames } from 'uisfx'; console.log(packNames.join(', ')); console.log(cueNames.join(', '))"
```

## Test the app before release

Once the defaults and sounds are ready, package them and run the release checks. Preflight runs the tests, builds the sound bundle, synchronizes the defaults and deployment files, and checks the result.

```sh
npm run preflight
npm run preview
```

Open the URL printed by `npm run preview`. Sounds start after a browser gesture. Use the date preview to exercise the actual app on a seasonal date in separate local storage.

```sh
npm run preview:date -- 25-12-2026 09:30
npm run preview:date -- 01-01-2027 09:30
```

When you publish, include the edited config files, generated `js/storage.js` and `vendor/punchly-sounds.js`, and any updated release files in the same commit so GitHub Pages and the offline cache use the packaged settings and sounds.
