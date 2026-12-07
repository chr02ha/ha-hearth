# Configuration

Most configuration happens in the editor. This page covers the files behind it, the server environment, URL options and a few browser-specific notes.

## Data directory

Hearth stores everything in one data directory. The Node server uses `./data` under the directory it starts from. The container uses `/app/data`, which Docker Compose mounts from `DATA_PATH` (default `./data`). The Home Assistant app uses its config folder, which the SSH and Samba apps show under `/addon_configs` and Home Assistant backups include.

The files can be edited outside Hearth. See [agents](agents.md#editing-the-files) for what Hearth does when one changes.

| Path                   | Contents                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `hearth.yaml`          | Pages, cards, sidebar widgets, themes, sleep screen and layout settings, and alert rules.                                   |
| `configuration.yaml`   | Server settings: default language, reduce motion, touch feedback, long-lived access token and the custom JavaScript switch. |
| `custom_css.css`       | Custom CSS, edited under Settings > Appearance > Custom CSS.                                                                |
| `custom_javascript.js` | Custom JavaScript. Edit the file directly; it runs on every page load when Custom JavaScript is on in Server settings.      |
| `hearth-themes/`       | Saved theme presets.                                                                                                        |
| `hearth-images/`       | Images uploaded for header cards, theme backgrounds and the sleep screen.                                                   |
| `backups/`             | Earlier versions of `hearth.yaml` and `configuration.yaml`, the ten most recent of each, and the copy Hearth last wrote.    |

Keep this directory private. `configuration.yaml` may hold a Home Assistant access token.

## Access

Every save needs a Home Assistant access token. The editor signs its saves with the browser's own Home Assistant session: the Home Assistant sidebar panel Hearth is opened in, or the browser's own sign-in to Home Assistant. A browser that connects only with the stored long-lived token signs with that token. Scripts that posted to `/_api/save_hearth` or `/_api/save_config` without a token now get 401; use the [agent API](agents.md#agent-api) instead.

Any Home Assistant user can edit the dashboard, themes and images. Server settings and custom CSS need an administrator, because they can change what every screen runs, and so does reloading every open screen. A regular user who tries sees "Only a Home Assistant administrator can save this".

Any Home Assistant user can also store a token from the sign-in prompt. The prompt stores the token it signed in with, which replaces the token every screen connects with.

Reading is open: a wall screen loads the dashboard without signing in, and gets the long-lived token stored in `configuration.yaml` with the page. Anyone who can load Hearth can read that token and save with it. Create it for a Home Assistant user made for the wall screens, not an administrator, and give that user no more than the screens need.

A regular user's token has one cost: Home Assistant sends the `HEARTH` event to administrators only, so screens that connect with it get no [events from automations](alerts.md#home-assistant-events) and are not reloaded by `refresh_screens` or a save with `refresh: true`. Alert rules, and everything else on the dashboard, work the same for a regular user.

With a regular user's token stored, a browser that has no Home Assistant session of its own cannot change server settings, including removing that token. To change them anyway, do one of these:

- Open Hearth from the Home Assistant sidebar as an administrator.
- Send `PATCH /_api/agent/settings` with an administrator's token and `{ "revision": <revision>, "token": null }`. See [agents](agents.md#agent-api).
- Delete the `token:` line from `configuration.yaml`.

### Document version

`hearth.yaml` must declare `version: 5`. A file with another version is not converted: Hearth shows a load error and locks editing so the file is not overwritten. Update Hearth, or restore a matching copy from `backups/`, then reload.

### Saving

Every save carries the revision the browser loaded. If another browser saved in the meantime, the edit bar reports the conflict and offers to copy your edits, overwrite the newer version or reload. The previous content goes to `backups/` before the file is replaced. Entering edit mode checks for a newer revision first and offers to reload before you edit an old one.

Closing an editor sheet with changes in it (backdrop tap, close button, Escape or back) asks before dropping them, and the browser asks before a reload or a closed tab drops unsaved edits. Moving an item with the arrows in a sheet's header, or a card to another page or column, is one of those changes: it applies on Done.

Fields marked with `*` are required. Until they are filled, Done stays disabled and the reason is shown under it. An entity field shows the entity's name and state, and warns (without blocking) when Home Assistant does not report the entity or it belongs to another domain. List rows without an entity are removed on save. The entity picker also searches area and device names, filters by area, lists your recent picks first, and in list editors (Pick several entities) adds several entities at once.

To go back, open Settings > Versions, compare an earlier version with the open dashboard and restore it as an edit you can still undo.

### Header readings

A page header and a header card show readings at the top right. Pick them under Header readings in the page or card editor: add, remove and reorder entities and give each an optional label. In `hearth.yaml` they are a `stats` list of `entity` and `name`. A header without `stats` shows its `temp_entity` and `humidity_entity`, and an empty list shows none.

### Images

Hearth scales uploaded images to at most 2560 px on the long edge and re-encodes them in the browser, which also removes photo location data. GIFs are stored unchanged. Files go to `hearth-images/` and are referenced as `hearth-images/<file>`. The server accepts PNG, JPEG, GIF, WebP and AVIF up to 15 MB.

### Floor plans

Use one `floorplan` card for the Plan page and put each floor in its `floors` list. Add hotspots as YAML rows with the entity id and `x`/`y` percentages measured from the top-left corner. The card shows a touch-friendly floor selector when there is more than one floor. Each hotspot is an accessible touch target and uses Hearth's standard entity action (including the usual Home Assistant details sheet where a toggle is not available). Image paths can refer to files uploaded under `hearth-images/`.

```yaml
- id: floor-plans
  type: floorplan
  title: Planul casei
  floors:
    - name: Parter
      image: hearth-images/parter.png
      hotspots:
        - entity: light.kitchen
          x: 42
          y: 58
          label: Bucătărie
          icon: lightbulb
        - entity: switch.hall_lamp
          x: 73
          y: 31
          label: Hol
    - name: Etaj
      image: hearth-images/etaj.png
      hotspots:
        - entity: light.bedroom
          x: 68
          y: 41
          label: Dormitor
```

Coordinates are percentages from 0 to 100. The card validates their bounds and exposes all hotspot entity ids to the MCP schema. Older single-image cards using `image` and `hotspots` load as a one-floor list. For a photo-led Ambient page, use a separate page with its own `background_image` and a sparse set of clock, weather and essential status widgets/cards; the background and page theme are already page-specific, so no additional ambient-only renderer is needed.

## Environment variables

| Variable          | Default | Purpose                                                                                         |
| ----------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `HASS_URL`        | none    | Home Assistant URL the server proxies to. Required.                                             |
| `HASS_PUBLIC_URL` | unset   | Home Assistant URL the browser uses for sign-in and the WebSocket, when `HASS_URL` is internal. |
| `PORT`            | `5050`  | Port the Node server listens on.                                                                |
| `BODY_SIZE_LIMIT` | `16M`   | Maximum request size, which bounds image uploads.                                               |

The browser connects to Home Assistant directly. Which URL it uses depends on how Hearth is reached:

- Through Ingress: the Home Assistant address the browser is already on.
- Directly: `HASS_PUBLIC_URL` when set, otherwise `HASS_URL`.

When Hearth is served over HTTPS, `HASS_PUBLIC_URL` must be HTTPS too. Browsers block plain HTTP connections from an HTTPS page.

Docker Compose passes `HASS_URL`, `HASS_PUBLIC_URL` and `TZ` from `.env.docker` to the container. `EXPOSED_PORT` sets the host port and `DATA_PATH` the data folder. See `.env.docker.example`.

The Home Assistant app sets `HASS_URL` itself. For direct-port access, set its Home Assistant URL for direct access option (`hass_public_url`) instead of `HASS_PUBLIC_URL`.

## URL options

| Option            | Effect                                                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?room=<id>`      | Open the page with this id. Hearth keeps the current page in the address, so copy it from there.                                                                                   |
| `?theme=<preset>` | Show a built-in theme without saving it: `hearth`, `paper`, `slate`, `void`, `glass`, `forest`, `plum`, `muted`, `winter`, `spring`, `autumn` or `holiday`. Ignored while editing. |
| `?menu=false`     | Hide the Edit Hearth configuration and This screen buttons, for wall tablets. See [This screen](#this-screen) for the way back in.                                                 |
| `?device=<name>`  | Name this screen, so [alerts](alerts.md#home-assistant-events) can target it.                                                                                                      |

These change presentation only. They are not access controls.

## Import and starter layouts

Settings > Pages > Import Home Assistant areas builds a page per area. It also opens on its own on the first run. With pages on the dashboard already, choose what happens to them:

- Add new pages: areas without a page of the same name get one. Existing pages stay as they are.
- Add new entities: the same, and a page named after an area also gets the area's entities it does not show yet. A new tile joins the first grid on the page that already holds its domain, otherwise a new grid. A thermostat, media player or camera gets its own card. Nothing on the page is moved or removed.
- Replace pages: every page but the first is removed and rebuilt from the areas.

Settings > Pages > Starter layouts builds pages for one kind of screen from your own entities:

| Layout         | Pages                                                                                          | Sidebar                      |
| -------------- | ---------------------------------------------------------------------------------------------- | ---------------------------- |
| Kitchen tablet | The scene bar and the kitchen area's cards first, then a page per area                         | Weather, energy and calendar |
| Phone remote   | One page with your scenes and a collapsed row per area that opens its controls                 | Unchanged                    |
| Bedside        | The bedroom area's lights, covers and climate, locks and alarm panels, and scenes, on one page | Weather and calendar         |

A starter never changes pages you already have. On a dashboard that is still the single empty page it started with, it replaces that page.

Both end on Open on your tablet, once the result is saved: the address of the dashboard and a QR code for it. The address starts as the one this browser uses and can be changed; one without `http://` gets it added, and `localhost` or `127.0.0.1` gets a warning, since a tablet would reach itself. A device name entered there adds `?device=<name>` to the address. Through Ingress the address in the browser only works inside Home Assistant, so the field starts empty and asks for the address of the app's own port; set a port and Home Assistant URL for direct access (`hass_public_url`) in the app configuration first.

An empty page named after an area (or one of its aliases) suggests the cards the import would give it. Each suggestion adds its card with one tap. Outside edit mode they show only when a tap would open edit mode (no edit lock and no `?menu=false`), and an added card is saved at once.

## Settings

Settings in the edit bar opens one sheet with every setting. A list of its sections sits on the left, or runs as a row of buttons along the top on narrow screens; pick one to jump to it. The search field filters the rows of every section by their label and description.

Each section has a label next to its title that says where its values are kept:

- This browser only: This screen, below. Changes apply right away.
- Every screen, saved with the dashboard: Appearance, Layout and navigation, Size and spacing, Wall display, Alerts, Pages and Maintenance. Changes apply as you make them and go to `hearth.yaml` when you choose Save in the edit bar. Cancel drops them.
- Every screen, saved to configuration.yaml: Server settings. Changes wait until you choose Save server settings at the bottom of the sheet, or Discard. Closing the sheet with unsaved server settings asks first.

The bottom of the sheet counts the dashboard changes made since it opened and the server settings not yet saved. The section list shows the same count next to each section.

## This screen

Some settings belong to one screen rather than to every screen that opens the dashboard. A phone should not hold a wake lock or show the wall tablet's sleep screen, and a tablet across the room may want a larger scale.

The This screen section of Settings keeps these per browser, in local storage:

- Device name, which [alerts](alerts.md#home-assistant-events) use to target a screen.
- Keep screen awake.
- Pixel shifting, off by default. Every minute of quiet use, the dashboard, sidebar, navigation buttons and sleep-screen content move by up to 4 CSS pixels in each direction (independent of interface scale). The dashboard reserves space at its edges so nothing is cropped. Positions change without animation, including with reduced motion. Shifting pauses while editing, a dialog is open or the screen is hidden, and during pointer presses and recent interaction. Dialogs stay in place. This supplements dimming and sleep; large solid areas still overlap between positions.
- Sleep screen turns on, including Off.
- Presence sensor, a `binary_sensor` such as an occupancy or motion sensor near the screen. While it reads off, the screen shows plain black with every pixel off, for OLED panels. When it turns on, the sleep screen comes back until the next tap, or the dashboard when the sleep screen is off. A screen woken by a tap while the sensor still reads off goes black again after a minute without use. With Nobody around after set, a screen touched within the last minute when the wait ends also goes black a minute after the last use. A `sleep` action while nobody is around keeps the screen black or dimmed, and the sleep screen shows once someone arrives; a preview always shows it. An alert card or an edit session keeps it from going black, and a sensor that is unavailable or unknown leaves the screen as it is. Nobody around after waits until the sensor has read off for 1 to 15 minutes, counted from when it last changed in Home Assistant, which helps with motion sensors that clear while someone sits still. While nobody is around shows either black or the sleep screen dimmed to a third of its brightness; dimmed keeps OLED pixels lit. Presence fade sets how long going black and coming back take, 2 seconds by default; Instant switches at once. A tap still wakes the screen right away, and with reduced motion both changes are instant. Under the sensor field, a line says what it reads now and when the screen changes.
- Interface scale, and the scale at 900 px and narrower.
- Sidebar width, see [interface scale, padding and sidebar width](#interface-scale-padding-and-sidebar-width).
- Language, reduce motion and touch feedback.
- Mute alert sounds; see [alerts](alerts.md#sounds).
- Favorites, see [favorites](#favorites).
- Log out, which clears the Home Assistant session in this browser.

Each row except Device name, Presence sensor and Pixel shifting starts with a Dashboard tag: it shows the shared value from `hearth.yaml` or `configuration.yaml` and follows it until you pick another one. A row with a value of its own is tagged This screen, and Reset to dashboard under its label goes back to the shared value. A scale picked here also applies at 900 px and narrower unless that row has a value of its own; that row is then tagged Interface scale. Clearing site data, or a kiosk browser that wipes storage, returns the screen to the shared values.

Outside edit mode, the button next to Edit Hearth configuration opens Settings with only this section. With `?menu=false` both buttons are hidden; press and hold the bottom-left corner of the screen for 2 seconds instead. The corner works only with `?menu=false`, since the buttons sit there otherwise. In edit mode it is the first section of Settings.

## Edit lock

A wall tablet takes stray taps. Settings > Wall display > Edit lock makes the edit button harder to hit by accident:

| `edit_lock` | Effect                                                |
| ----------- | ----------------------------------------------------- |
| unset       | A tap opens edit mode.                                |
| `hold`      | The button has to be pressed and held for 2 seconds.  |
| `pin`       | The button asks for `edit_pin`, 4 to 8 digits, first. |

```yaml
edit_lock: pin
edit_pin: '0815'
```

Quote the PIN in YAML. Unquoted, YAML reads it as a number and drops any leading zero, so Hearth reports an unquoted PIN as an error. A `pin` lock without a valid `edit_pin` asks for a hold instead.

With `hold`, a tap only shows "Hold for 2 seconds to edit". Keep a finger or the mouse button down on the edit button until the bar along its foot fills. Holding Enter or Space works too.

This protects against accidents, not people. The PIN is sent to every browser with the rest of the dashboard, and anyone who can reach Hearth can still change `hearth.yaml`. See the security note in the README.

## Sleep screen

Settings > Wall display > Sleep screen turns it on after a set number of minutes and sets its background. A screen can turn it off, or use another delay, under This screen. It does not come on in edit mode; the minutes count again from when editing ends. The weather radar background loads radar images from RainViewer and map tiles from OpenStreetMap in the browser, so the screen needs internet access for it. Set Map tiles to use another tile server.

| `screensaver_background` | Behind the clock                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| unset or `none`          | Plain black.                                                                                           |
| `image`                  | `screensaver_image`, a URL or an uploaded image.                                                       |
| `radar`                  | An animated weather radar map, set up under `screensaver_radar`.                                       |
| `photos`                 | A slideshow of the uploaded images in `screensaver_photos`.                                            |
| `sun`                    | A sky gradient that follows `sun.sun`: deep blue at night, warm at dawn and dusk, light by day.        |
| `media`                  | Album art and the track while a media player plays, `screensaver_media_fallback` the rest of the time. |

The photo frame only shows images uploaded to Hearth, stored in `hearth-images/`. Add them under Photos in the sleep screen settings, several at once if you like. Each photo shows for `screensaver_photo_seconds` (30 when unset, 5 to 86400), in a shuffled order or, with `screensaver_photo_order: sequence`, in the order listed, carrying on where the last sleep stopped. Photos crossfade and slowly zoom; with motion turned off under This screen they change without either.

The sky changes once a minute. The now playing screen follows `screensaver_media_entity`, or any player that is playing when it is unset. A buffering player counts as playing, and the track stays up for 5 seconds after it stops, so skipping to the next song does not flash the fallback. Brightness applies to every background unless Background brightness is set on its own.

`screensaver_minutes` takes quarter minutes, so `0.25` and `0.5` start the sleep screen after 15 or 30 seconds.

```yaml
screensaver_minutes: 10
screensaver_background: media
screensaver_media_entity: media_player.living_room
screensaver_media_fallback: photos
screensaver_photos:
  - hearth-images/3f1c0d9a6b2e4f7a8c5d1e0b9a7f6c3d.webp
  - hearth-images/a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5.webp
screensaver_photo_seconds: 60
screensaver_photo_order: sequence
```

The sleep clock can be hidden independently of the date and weather. Choose the default horizontal layout or Stack for digits on separate lines, and Default, Monospace or Serif for the clock font. Hour format defaults to the sidebar clock; an explicit Locale default, 12 hour or 24 hour setting overrides it. Show seconds applies only to this sleep clock.

Position X and Position Y move the whole content group within an inset area that leaves room for drift. 0% is the left/top edge, 50% is the center, and 100% is the right/bottom edge. The live preview stays visible while you adjust these controls and uses the same rendering as the real sleep screen. Position sliders update it as you drag; a release records the change as one undo step. Use the full-screen button to check the result at actual size, then tap or press a key to return to settings.

```yaml
screensaver_show_clock: true
screensaver_clock_layout: stacked # omit for the horizontal clock
screensaver_clock_font: mono # default, mono or serif
screensaver_clock_size: medium # small, medium or large
screensaver_hour_format: '24' # auto, '12' or '24'; omit to follow the sidebar
screensaver_show_seconds: true
screensaver_position_x: 15
screensaver_position_y: 85
screensaver_brightness: 75
screensaver_background_brightness: 25 # 0-100, 0 turns the background off; omit to follow screensaver_brightness
```

## Arrival greeting

Settings > Wall display > Arrival greeting greets people on the page header and on the sleep screen when they come home: "Good evening, Anna". Turn it on per person entity. A screen greets a person when it saw them away, as `not_home` or in a zone, and then `home`. A screen that loads while someone is already home does not greet them, and neither does a Home Assistant restart, which reports persons as `unknown` or `unavailable` before `home`.

The greeting has to show within 10 minutes of the arrival; Greet within changes that from 5 to 60 minutes. It then shows for 2 minutes, and the close button on the header hides it. A person who comes and goes within that window is greeted once. The part of the day (morning from 5:00, afternoon from 12:00, evening from 17:00) follows the time zone of the first clock widget in the sidebar, or the browser's; from 22:00 to 5:00 it says "Welcome home, Anna".

```yaml
greeting:
  persons:
    - person.anna
    - person.ben
  minutes: 15 # 1 to 120, default 10
```

## Tile animations

Some tile icons move with their entity: a fan spins while it is on, in three steps from slow to fast with its speed, a vacuum sways while it cleans, a playing media player shows level bars, and a climate entity pulses while its `hvac_action` is heating or cooling. A light that is on glows in its own color. The animations are CSS only and pause while the sleep screen is up and in edit mode. They are off whenever motion is reduced, by the operating system, `motion` in Server settings or This screen. To turn them off for every screen, use Settings > Appearance > Tile animations, or in YAML:

```yaml
animations: false
```

## Energy widget

The energy sidebar widget shows today's total, its cost when a price is set, and the last 8 hours as bars. While today's use so far is below the average of the previous 7 days over the same hours, it shows a Below your 7-day average badge. The comparison is fetched at a quarter past each hour, once the recorder has the hour, and just after midnight. It needs 7 days of recorder statistics and 3 finished hours today. Turn it off in the widget editor, or with `average_badge: false` on the widget.

## Phone page strip

On a wide screen with the sidebar hidden, page buttons run along the top of the page. Settings > Layout and navigation > Clock beside the top page buttons adds the time and a short date at the start of that strip. In YAML it is `phone_clock: true`. It uses the time zone and hour format of the first clock widget in the sidebar, or the browser's when there is none. Phones show the time in their own header instead.

## Favorites

The star in an entity's popup adds it to this browser's favorites, and a Favorites entry ahead of the pages opens a page with a tile for each. The list is kept in local storage, not in `hearth.yaml`, so every browser has its own.

Settings > Layout and navigation > Favorites (`favorites` in `hearth.yaml`) sets where the star and the page are offered:

| Value    | Offered                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------- |
| `mobile` | At 900 px and narrower. This is the default.                                                        |
| `all`    | On every screen; wide screens list the page in the sidebar, or in the top page buttons without one. |
| `none`   | Nowhere. Lists already starred are kept.                                                            |

A screen can pick its own under This screen. The Favorites entry shows while the list has entities. With swipe between pages turned on, it is the first page a swipe reaches. Edit favorites on the page lists them with a remove button each, and the page offers to remove favorites Home Assistant no longer has. The star is in the media popup too. The page is not shown in edit mode.

## Interface scale, padding and sidebar width

Settings > Size and spacing sets the interface scale (`scale` in `hearth.yaml`, 50 to 200 percent) and the side and top/bottom padding (`padding_x`, `padding_y`). The rows under Screens 900 px and narrower (`mobile_scale`, `mobile_padding_x`, `mobile_padding_y`) apply at 900 px wide and below. While one of them is unset, those screens use the main value. A screen can override both scales under This screen.

The scale is a CSS `zoom` on the page and needs Chromium 128 or Firefox 126. Older browsers stay at 100%, and Settings says so. Layout breakpoints follow the physical screen, not the scaled one, so a large scale on a narrow tablet keeps the wide layout in less room.

Sidebar width (`rail_width`, 240 to 400 px, 300 when unset) sets how wide a sidebar is on screens wider than 900 px; with a sidebar on both sides, each one takes it. The interface scale multiplies it: 240 px at 125% covers 300 px of the screen. A narrower sidebar leaves more room for the page on a small tablet. A screen can override it under This screen.

## Theme schedule

`theme_schedule` replaces the day theme on certain days, while conditions hold, or both. Each entry names a `theme`: a preset id (`winter`, `spring`, `autumn`, `holiday` or any other built-in preset), the name of a saved theme in `hearth-themes/`, or a mapping of theme tokens. `from` and `to` are days of the year as `MM-DD`, both included; when `from` is later than `to` the range runs across the new year. `when` takes [visibility conditions](#visibility-conditions), all of which must hold; media queries are not allowed. An entry needs `from` and `to`, `when`, or both. The first entry that holds wins.

```yaml
theme_schedule:
  - theme: holiday
    from: '12-20'
    to: '12-26'
    when:
      - entity: input_boolean.holiday_mode
        state: 'on'
  - theme: winter
    from: '12-01'
    to: '02-29'
  - theme: Moss
    night: void
    from: '09-23'
    to: '11-30'
```

Days are read in the time zone the clocks show: the first clock widget's, or the browser's. The schedule is checked again every minute, so a new range starts at midnight. At night `theme_night` stays, unless the entry has a `night` of its own, in the same forms as `theme`. Without a `theme_night`, night wears the scheduled theme. A saved theme that cannot be found leaves the day theme in place. Each browser keeps the last list of saved themes it fetched, so a saved theme shows from the first frame on the next visit. Token values are checked as in [Sharing cards and themes](#sharing-cards-and-themes) when you apply or save; when the file loads, a value that fails is skipped. Edit the schedule under Theme > Schedule. An entry with tokens written out shows as Tokens from YAML there and keeps them until you pick another theme. While the Theme sheet is open the dashboard shows the theme being edited, not the schedule.

## Page look

A page can have a look of its own while it is open. `theme` names a preset id or a saved theme by name and replaces the day theme, the schedule's included. At night `theme_night` stays. `background_image` takes a URL or an uploaded image (`hearth-images/<file>`), under the same rules as a theme's background, and goes over whichever theme is worn. It always has a shade over it so cards stay readable: `background_scrim` is `light`, `medium` (the default) or `strong`. Leaving the page brings the dashboard's own theme back; the switch fades unless motion is reduced. Set them under Look in the page editor.

```yaml
rooms:
  - id: garden
    name: Garden
    icon: park
    theme: forest
    background_image: hearth-images/a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5.webp
    background_scrim: strong
    cards:
      - []
```

## Wide cards

On a page with two or three columns a card can take `span: 2`, `span: 3` or `span: full`. It covers that many columns, starting at its own column and moved left as far as it needs to fit; `full`, and any span on a two-column page, covers the whole width. Cards stay in the column they are stored in. A spanning card cuts its column in two: the cards above it in every column come first, then the spanning card in a row of its own, then every column continues below it. When two columns have a spanning card at the same point, each gets its own row, in column order.

```yaml
cards:
  - - id: lights
      type: entities
      entities: [...]
    - id: energy
      type: iframe
      url: https://example.com/energy
      span: full
    - id: scenes
      type: scenes
      scenes: [...]
  - - id: climate
      type: climate
```

Here `lights` and `climate` share the first row, `energy` takes the whole second row, and `scenes` starts the third. A spanning card hidden by its visibility conditions cuts nothing: its column runs on as if it were not there. Keyboard focus and screen readers go through the cards in stored order, column by column, on every screen. When the page folds to one column, on phones and narrow screens, spans do nothing and the cards show in that order too. Edit mode keeps a spanning card in its column, so it can be dragged like any other; on a page with spans the cards are built again when edit mode starts and ends, so a card that keeps state of its own, such as a camera stream or an embedded page, reloads then. Cards inside a stack do not span. Set it under Layout > Width in the card editor; the field shows on pages with more than one column.

## Tap and hold actions

Each entity in an entities card, as a tile or a stat box, and the status widget take a `tap_action` and a `hold_action`. Without them a tile does what its domain does: a switch toggles, a lock asks before it unlocks, a sensor opens its history and a hold opens the controls. Set them in the editor under Tap and Hold, in an entity's options in the entities card or on the status widget, or in YAML:

| `action`         | Effect                                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `default`        | What the tile does on its own. Same as leaving the action out.                                                                              |
| `toggle`         | Toggles the entity, or the one named in `entity`. Locks and garage doors still ask first.                                                   |
| `more-info`      | Opens the entity's details, or those of the one named in `entity`.                                                                          |
| `perform-action` | Calls `perform_action`, a `domain.service`, with `target` and `data`.                                                                       |
| `navigate`       | Goes to the page in `navigation_path`: a page id, a page name, or a Lovelace path such as `/lovelace/kitchen` whose last part is a page id. |
| `url`            | Opens `url_path` in a new tab. Only http(s) addresses and paths on the Hearth host, such as `/local/page.html`.                             |
| `none`           | Does nothing. With `hold_action: none`, a long press counts as a tap.                                                                       |

Any action can ask first: `confirmation: true` asks "Are you sure?", and `confirmation: { text: Lock up for the night? }` asks that instead. Where an unlock or a moving garage door asks anyway, Hearth asks once, not twice.

```yaml
entities:
  - entity: switch.coffee_machine
    tap_action:
      action: perform-action
      perform_action: script.turn_on
      target:
        entity_id: script.morning_coffee
      data:
        variables:
          cups: 2
      confirmation:
        text: Start the coffee?
    hold_action:
      action: navigate
      navigation_path: kitchen
```

The keys are the ones Home Assistant's dashboards use, so an action copied from a Lovelace card works as it is. The older spelling still reads: `call-service`, `service` and `service_data` become `perform-action`, `perform_action` and `data`, and Hearth saves the new spelling. This one, pasted from a Lovelace button card, runs the script on tap:

```yaml
- entity: script.goodnight
  tap_action:
    action: call-service
    service: script.turn_on
    service_data:
      entity_id: script.goodnight
    confirmation:
      text: Good night?
```

Hearth has no `double_tap_action` and ignores it. Other Lovelace action types, such as `assist` or `fire-dom-event`, are reported as errors. In edit mode a tap opens the tile's editor and no action runs.

A display-only tile, set on the entity or inherited from the card, sends no command from a configured action either: `toggle` and `perform-action` do nothing there. `navigate`, `more-info` and `url` still run, so a read-only tile can still lead somewhere.

The status widget takes actions only with text or an entity. Without either it lists open problems and has no pill to tap, so the editor hides Tap and Hold and YAML that sets them is reported.

On a touch screen a configured hold action runs when the finger lifts; the vibration still comes at the hold. A browser opens a new tab only from the lift, so this keeps `url` holds working.

The search overlay works as a small command palette for scenes and scripts: each one gets a Run button, and Enter runs the highlighted one. Tapping the row still opens its details.

## Templates

Templates are Home Assistant Jinja. Home Assistant renders them on the server, over the same websocket connection as everything else, and pushes a new result whenever a state they read changes; Hearth only shows the text. Any user that can sign in to Hearth can render templates this way, so a long-lived token of a non-administrator works too.

Each distinct template is rendered once, however many cards and tiles show it, and only while one of them is on screen. While you type a template in the editor, the preview waits for a short pause before asking Home Assistant, so half-typed templates do not fill its log with errors.

### Template card

A `template` card shows the result as Markdown, cleaned the same way as the Template widget in the sidebar: no scripts, frames, form controls or event handlers. `title` and `icon` are optional. `entities` is an optional list of the entity ids the template reads; Hearth does not parse the template, so this list is what tells the dashboard which entities the card depends on.

```yaml
- id: laundry-note
  type: template
  title: Laundry
  icon: local_laundry_service
  content: |
    **{{ states('sensor.washer_status') | title }}**
    {% if is_state('binary_sensor.washer_door', 'on') %}Door open{% endif %}
  entities:
    - sensor.washer_status
    - binary_sensor.washer_door
```

While the template loads, or when Home Assistant reports an error, the card shows a dash. In edit mode it shows the error instead.

### Templated tile text

Each entity in an entities card takes a `name_template` and a `state_template`. Set them in the entity's options in the entities card editor, or in YAML:

```yaml
entities:
  - entity: sensor.phone_battery
    name_template: "{{ state_attr('device_tracker.phone', 'friendly_name') }}"
    state_template: "{{ states('sensor.phone_battery') }}% {{ 'charging' if is_state('binary_sensor.phone_charging', 'on') else '' }}"
```

The result replaces the tile's name or state text, or a stat box's reading and unit. Until it renders, when it fails, and when it renders blank, the tile shows its normal name and state. The normal state text also comes back while the entity is unavailable and while a light or cover is being dragged or a command is in flight. A stat box's air quality verdict and band still follow the entity's real value, not the template. The rendered name is also the name the tile's details and controls use.

## Visibility conditions

Cards, sidebar widgets and pages take a `visibility` list. Every condition in it has to hold. In edit mode hidden items stay on screen, dimmed, so they can still be edited.

| Condition                                       | Holds when                                                                                                  |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `entity` with `state` or `state_not`            | The entity's state is, or is not, that text. A missing entity never holds.                                  |
| `entity` with `above` and/or `below`            | The state is a number in that range.                                                                        |
| `entity` with `attribute`                       | The same checks, on one attribute of the entity instead of its state.                                       |
| `media`                                         | The CSS media query matches. Not allowed in alert rules.                                                    |
| `device`                                        | This screen's device name (This screen > Device name, or `?device=`) is the name, or one of a list.         |
| `time` with `after`, `before` and/or `weekdays` | The time is from `after` up to `before`, on one of the `weekdays` (`mon` to `sun`). All three are optional. |
| `or`                                            | At least one of the nested conditions holds.                                                                |

Times are `HH:MM` on the 24 hour clock, read in the time zone the clocks show: the first clock widget's, or the browser's. The same time for `after` and `before` is the whole day. A window whose `after` is later than its `before` runs past midnight, and the hours after midnight count as the day the window started: Friday 22:00 to 06:00 still holds at 02:00 on Saturday. Time conditions are checked again every minute. A time condition that cannot be read, such as `after: 7pm`, never holds, and the editor reports it.

```yaml
visibility:
  - device: [kitchen, hallway]
  - time:
      after: '06:00'
      before: '10:00'
      weekdays: [mon, tue, wed, thu, fri]
  - entity: climate.living_room
    attribute: hvac_action
    state: heating
```

A page with `visibility` leaves the nav widget, the phone page strip, search and swiping while its conditions do not hold. A page that becomes hidden while it is on screen stays there until you leave it, and so does a hidden page that edit mode ends on. A `?room=` link to a hidden page opens the first page shown instead, and a `navigate` tap action or HEARTH event does nothing for a hidden page. When every page is hidden the first page stays. Set it under Conditions in the page editor.

## Style rules

An entity in an entities card takes a `style` list. The first rule whose `conditions` hold restyles the tile; the others are skipped. Conditions are the same as for visibility, except that media queries are not allowed. Each rule sets at least one of:

- `color`: `accent`, `cool`, `good`, `bad`, or a CSS color such as `#e53935`. It colors the icon and the outline of a tile, and the value of a stat box.
- `icon`: replaces the tile's icon.
- `class`: one or more class names, added to the element around the tile for custom CSS. Names Hearth uses itself, such as `tile`, `styled`, `entity-slot`, `pressable`, `hidden` or `editing`, are refused; an unusable class is dropped and the rest of the rule kept.

```yaml
entities:
  - entity: lock.front_door
    style:
      - conditions:
          - entity: lock.front_door
            state: unlocked
        color: bad
        icon: lock_open
        class: front-door-open
```

Edit them under Style rules in an entity's options in the entities card editor.

## Gauge card

The `gauge` card shows one numeric entity on a half arc, filled from `min` to the value, with the reading inside the arc and the ends of the range under it. A tap opens the entity's detail sheet while it shows a number.

```yaml
- id: battery
  type: gauge
  entity: sensor.phone_battery
  name: Phone battery
  segments:
    - from: 0
      color: bad
    - from: 20
      color: accent
    - from: 50
      color: good
```

| Key        | Effect                                                                               |
| ---------- | ------------------------------------------------------------------------------------ |
| `entity`   | The numeric entity. Required.                                                        |
| `name`     | Heading. Defaults to the entity's name.                                              |
| `unit`     | Unit after the reading. Defaults to the entity's unit.                               |
| `min`      | Start of the range. Defaults to `0`.                                                 |
| `max`      | End of the range. Defaults to `100`. `min` must be below `max`, or both fall back.   |
| `segments` | A list of `from` and `color` pairs that color the arc by the value, see below.       |
| `needle`   | `true` draws the whole range in the segment colors and points a needle at the value. |

The arc takes the color of the last segment whose `from` is at or below the value, and a thin band outside the arc shows where each segment starts. Below the first `from` the arc keeps the accent color. Segments may be listed in any order, so one list works for a battery, where low is bad, and for a CPU load, where high is bad. A `color` is a theme role (`accent`, `cool`, `good` or `bad`) or a CSS color; anything else draws in the accent. There is no warning role: a three-step scale reads `good`, `accent`, `bad`.

A value outside the range stops the arc and the needle at its end, and the reading still shows the real value. A missing, unavailable or non-numeric entity shows an empty track with its state. In the card editor each segment has a From field and a choice of Good, Accent, Bad, Cool or Custom, where Custom takes a CSS color. A segment without a start or a color is left out when you save.

## Chart card

The `chart` card plots the statistics of up to six entities as lines or bars. An entity needs long-term statistics to plot, which Home Assistant keeps for sensors with a `state_class`. A chip above the plot shows each entity's color, name and value, and a tap on it opens the entity's detail sheet. Tap the plot to select a time: its chips then show the values at that time, and the line under the plot names it. Pointing with a mouse selects too, until you click. With the plot focused, the arrow keys step through the times and Escape clears the selection.

```yaml
- id: temperatures
  type: chart
  name: Temperature
  period: week
  entities:
    - entity: sensor.living_room_temperature
      name: Living room
    - entity: sensor.bedroom_temperature
      name: Bedroom
      color: cool
```

| Key        | Effect                                                                    |
| ---------- | ------------------------------------------------------------------------- |
| `entities` | A list of `entity`, with an optional `name` and `color`. Required.        |
| `name`     | Heading. Defaults to the entity's name when the chart has one entity.     |
| `style`    | `line` (default) or `bar`.                                                |
| `period`   | `hour`, `day` (default), `week` or `month`: how far back the chart looks. |
| `height`   | Fixes the card's height in pixels. Without it the card fills its column.  |

A line follows the mean of each hour, or of each day for a month. An hour is drawn by five minutes, from the recorder's short-term statistics, and refreshes every minute. A week of lines is drawn by the hour; a week of bars, like a month, by the day. A bar shows how much a total, such as an energy meter, changed in its five minutes, hour or day, and falls back to the mean for a sensor without a total. Bars can be negative. Daily bars, for a week or a month, start at midnight, and the bar of today is drawn dashed until the day is over; hourly and five-minute bars show finished ones only. Without a selected time a line chip shows the entity's current reading and a bar chip the value of its newest bar. A time the recorder has no statistics for leaves a gap in a line and no bar.

All entities share one axis, so pick entities with the same unit. A `color` is a theme role (`accent`, `cool`, `good` or `bad`) or a CSS color; without one the entities take accent, cool, good and bad in order, and a fifth and sixth repeat accent and cool, faded. A missing or unavailable entity shows its state in its chip. An entity listed twice is drawn once. Times follow the zone and hour format of the first clock widget in the rail.

## To-do list card

The `todo` card shows a Home Assistant to-do list, such as Shopping List, Local To-do or Google Tasks. Tick an item to complete it, type in the field at the top and press Enter to add one, tap an item's text to rename it and long-press an item (or press Delete on it) to remove it after a confirmation. Changes show at once and roll back if Home Assistant refuses them.

```yaml
- id: shopping
  type: todo
  entity: todo.shopping_list
  title: Shopping
  sort: due
  show_completed: true
```

| Key              | Effect                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| `entity`         | The `todo.*` list. Required.                                                                        |
| `title`          | Heading. Defaults to the list's name.                                                               |
| `sort`           | `manual` keeps the list's own order (the default), `alphabetical` sorts by name, `due` by due date. |
| `show_completed` | `true` opens the Completed section. Without it, completed items wait in a collapsed section.        |
| `hide_add`       | `true` hides the add field.                                                                         |

The card offers only what the list's integration supports: no add field on a list that cannot create items, no checkbox or rename where items cannot be updated, and no delete or Clear completed where they cannot be removed. Due dates show as a chip and turn red once overdue. Items arrive through `todo/item/subscribe`; on Home Assistant versions without it the card asks `todo.get_items` instead. A list that is missing or unavailable shows as List unavailable. Items an integration sends without an id are changed by their text, and are read-only when two of them share it. In edit mode a tap on the list opens the card editor.

## Sharing cards and themes

The card and widget sheets have a Form and a YAML view. YAML shows the item as it is saved, id included, and takes every option, also ones the form has no field for, such as `verdict` bands on an entity or a temperature card. It is checked like `hearth.yaml`: while it has an issue, Done and the way back to the form stay disabled and the issue names the line. The id of an existing item cannot change here. Comments are not kept, and anchors, aliases (`*name`) and merge keys (`<<`) are refused; write the values out.

Copy as YAML, in the sheet's footer, puts the item on the clipboard. Add card and Add widget take it back under Paste YAML: one item, or a list of them, each with a new id. A Lovelace card pastes only where it is already a valid Hearth card; nothing is converted. Over plain HTTP on the LAN the browser keeps the clipboard from Hearth, so Copy shows the text selected for copying by hand, and Paste takes text pasted into its box.

```yaml
- type: entities
  title: Air
  style: stat
  entities:
    - entity: sensor.living_room_co2
      verdict:
        good: 800
        fair: 1200
- type: iframe
  url: https://example.com/weather
  height: 240
```

Under Theme > Share, Copy as YAML and Download write the open theme (day or night) in the format of a saved theme in `hearth-themes/`. Import takes such a file, or a bare mapping of theme tokens, shows a preview, and applies it on Apply as a step you can undo. Keys that are not theme tokens are left out and listed. Each value must be one CSS value: no `;` outside brackets, no comments, backslashes or braces, and a hex colour for `accent`, `cool`, `bad`, `surface` and `line`, where a short `#f80` is kept as `#ff8800`. The YAML editor and saving check `hearth.yaml` the same way. When `hearth.yaml` is loaded, a value that fails this check is skipped and its token keeps the default. An imported `background_image` must be `none` or point at an uploaded image, a path on the Hearth host or a `data:image` URL, never another host.

```yaml
name: Moss
theme:
  accent: '#3a7d44'
  cool: '#4a90a4'
```

## Custom CSS and JavaScript

Edit custom CSS under Settings > Appearance > Custom CSS. Save writes the file at once and returns to Settings. Style against the `--h-*` tokens, not internal class names, which can change between releases.

Tiles and stat boxes carry `data-entity` (the entity id), `data-domain` and `data-state` (the raw Home Assistant state), and each page carries `data-page` with its id. These follow the live state, so custom CSS can react to it:

```css
[data-domain='lock'][data-state='unlocked'] {
	border-color: rgb(var(--h-bad-rgb));
}

[data-page='cameras'] [data-entity='binary_sensor.doorbell'][data-state='on'] {
	background: rgb(var(--h-accent-rgb) / calc(0.2 * var(--h-accent-scale)));
}
```

For custom JavaScript, edit `custom_javascript.js` in the data directory and turn on Custom JavaScript in Server settings. It runs on every page load.

## Touch feedback

Touch feedback is off by default. When on, the device vibrates on presses, long presses, slider steps, saves and failed commands.

It needs the Vibration API and a secure origin:

- Chrome on Android works over HTTPS or `localhost`. Over plain HTTP, the setting reports no vibration support.
- Firefox for Android does not provide the API.
- iOS Safari has no Vibration API. On iOS 18 and newer, Hearth toggles a hidden switch control, which makes Safari play its haptic tick. Safari only honors it during the tap itself, so feedback that arrives later, such as a failed command, may stay silent.
