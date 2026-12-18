# Home Screens plugins

Plugins for [Home Screens](https://github.com/home-screens/home-screens) that bring back the changes I had made by hand to the built-in modules, so the Pi can stay on stock Home Screens and update normally.

| Plugin | What it changes |
|---|---|
| **Todoist (done today)** (`todoist-plus`) | Tasks you tick off on the wall stay on the list, crossed out with a filled check, until midnight. The header and group counts show what is left to do. Uses the Todoist token already saved in Home Screens, so there is nothing extra to set up. |
| **Garbage Day (green)** (`garbage-day-plus`) | The highlighted collection row uses a color you pick, green by default. |
| **Roomba care** (`roomba-care`) | A countdown bar for each Roomba part (filter, main brush, edge brush, dust bag), read from Home Assistant. Green when fine, amber when due soon, red when it needs replacing. Most urgent part first. |

The calendar changes don't need a plugin any more: Home Screens 1.17 does them itself. On the Calendar module set **View** to **Multi-week**, **Weeks to show** to 4, and the grid theme to **Vivid** (events filled with their calendar color) or **Clean** (start time in front of the title). Both join multi-day events into one bar and dim the days that have passed.

## Installing on the Pi

In the Home Screens editor: **Plugins > Browse > Install from URL…**, once for each:

```
https://github.com/DKnight91/home-screens-plugins/releases/latest/download/todoist-plus.tgz
https://github.com/DKnight91/home-screens-plugins/releases/latest/download/garbage-day-plus.tgz
https://github.com/DKnight91/home-screens-plugins/releases/latest/download/roomba-care.tgz
```

Then swap the built-in Todoist and Garbage Day modules on your screens for **Todoist (done today)** and **Garbage Day (green)** from the module list (category **Personal**), and copy your settings across.

The download links only work while this repository is public.

### Roomba care setup

The part countdowns come from the **Roomba+** integration in Home Assistant (Settings > Marketplace, or HACS before HA 2026.11), set up with your iRobot account. Matter alone doesn't report part wear. Roomba+ talks to the Roomba Max over iRobot's cloud, so it can sit beside the Matter connection. It creates sensors like `sensor.<robot>_prime_part_filter`; the plugin finds them by itself.

On the Pi, after installing the plugin:

1. **Plugins > Installed > Roomba care**: set **Home Assistant URL** (the same one the Home Assistant plugin uses).
2. Add the **Roomba care** module to a screen, open its **Secrets** section and paste a Home Assistant Long-Lived Access Token (you can reuse the Home Assistant plugin's).
3. Optional: with more than one robot, put part of its name in **Only sensors containing**, or list exact sensors in **Sensors to show**.

## Making a change

1. Edit the code under `plugins/<name>/src`.
2. `npm install` once, then `npm test` and `npm run build`.
3. Commit and push to `main`.

GitHub Actions tests and builds both plugins and publishes them as a new release (`build-<n>`, version `1.0.<n>`). On the Pi, open **Plugins > Installed** and press **Update** on the plugin. It downloads the newest build from the same link.

To try a build before pushing: `npm run build && npm run pack`, then **Install from file…** with `release/<name>.tgz`.

## How it's put together

- `plugins/todoist-plus`, `plugins/garbage-day-plus`: each has a `manifest.json` (name, settings shown in the editor) and `src/`. The module code is copied from Home Screens v1.7.1 with my changes on top, kept close to the original so it is easy to compare.
- `shared/hs`: small stand-ins for the Home Screens files that code imports (`@/i18n`, `@/lib/constants`, …), so the copied code runs as a plugin. Strings are English only.
- `shared/host-style.ts`, `shared/hs-sdk.d.ts`, `shared/hs-plugin.d.ts`: from the [plugin template](https://github.com/home-screens/home-screens-plugin-template).
- Todoist (done today) reads tasks from Home Screens' own `/api/todoist` and closes them through `/api/todoist/close`, the same routes the built-in module uses. If a future Home Screens changes those routes, this plugin is the place to look.
- Tasks ticked off are remembered in the wall's browser (`localStorage`), so a task finished from your phone is not shown crossed out, only ones tapped on the wall.

Home Screens is MIT licensed; its license is in `LICENSE.upstream`.
