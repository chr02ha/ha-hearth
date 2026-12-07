<img src="static/hearth.svg" width="72" alt="Hearth logo">

# Hearth

Hearth is a dashboard for Home Assistant, made for wall tablets and usable on phones and desktops. It runs as its own app next to Home Assistant. You arrange rooms, devices, weather and calendars with a visual editor.

I built Hearth for the tablet on my wall. A wall screen stays on all day, so Hearth has a sleep screen, a night theme and an edit lock against stray taps. Each screen keeps its own settings.

Hearth is pre-1.0. The configuration format and features can still change between minor releases; breaking changes are listed in the [changelog](CHANGELOG.md).

![Hearth on a tablet at night and on a phone by day](docs/images/devices.png)

## Features

### Wall screens

- Sleep screen with a clock and the current weather over an image, a photo slideshow, the playing track or a weather radar map.
- A day and a night theme that switch with an entity such as `sun.sun`.
- A presence sensor turns the screen black while nobody is around, and pixel shifting protects OLED panels.
- Alerts from dashboard rules or Home Assistant automations, shown as popups and in the notifications widget. Automations can also open a popup, switch the page, and start or end the sleep screen. See [alerts](docs/alerts.md).
- Settings that apply to one screen only, for homes with several tablets.
- An edit lock, touch feedback and a greeting for people who come home.

### Editing

- Visual editor: tap a card or widget to edit it and drag it by its grip to move it. Duplicate cards, widgets and pages, or send a card to another page.
- Dashboard edits can be undone and redone, and are not saved until you choose Save. Unsaved changes are not dropped by a stray tap, a reload or the sleep screen.
- Area import builds a page for each Home Assistant area from its lights, covers, climate, media, cameras and other devices. Run it again to add only the entities a page does not show yet.
- Starter layouts for a kitchen tablet, a phone remote and a bedside screen, built from your own entities.
- Cards and widgets can also be edited as YAML, and copied and pasted between dashboards.
- Hearth keeps the ten most recent versions of the dashboard to compare and restore. If another browser saved first, Hearth asks before overwriting.
- AI agents and scripts can read and change the dashboard through an MCP server and an HTTP API. See [agents](docs/agents.md).

### Pages and sidebar

- Layouts for tablets, phones and desktops, with optional swiping between pages.
- A sidebar holds widgets: clocks, weather, page navigation, calendars, energy, timers, notifications and others. Place it on the left, the right or both sides, or hide it.
- Favorites: star entities in their popup to get a page of them, on phones, on every screen or not at all.
- Search across pages and entities. Any entity opens a sheet with its controls or its state and attributes, and numeric readings show their history.
- Translated into the languages Home Assistant supports.

### Cards

- Cards for entities, headers, sensors, gauges, charts, climate, media, now playing, vacuums, cameras, images, scenes, to-do lists, days since a date, templates and web pages.
- Camera playback over WebRTC or HLS, with a still image as fallback.
- Tap and hold actions on entity tiles.
- Home Assistant templates in a card or widget of their own and in tile text.
- Conditions that show or hide cards, widgets and pages, or change the color and icon of a tile.

### Look

- Theme presets, background images and custom CSS.
- A theme schedule for seasons and holidays, and a look of its own for any page.

## Not supported yet

Hearth has no picture-elements card (an image with entity overlays), no calendar editing, no map of tracked devices and no energy distribution view.

## Install

Hearth has no login of its own. Read [security](#security) before making it reachable from outside your home network.

### Home Assistant app

On Home Assistant OS or Supervised, install Hearth as an app (formerly called an add-on). Add the app repository:

[![Open your Home Assistant instance and show the add app repository dialog with a specific repository URL pre-filled.](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fknowald%2Faddon-ha-hearth)

Or add it by hand: go to Settings > Apps, select Install app, then Repositories in the top-right menu, and paste `https://github.com/knowald/addon-ha-hearth`. Install Hearth from the list and start it.

The app shows up in the Home Assistant sidebar through Ingress. For wall tablets, set a port in the app configuration, set Home Assistant URL for direct access to an address the tablet can reach (for example `http://homeassistant.local:8123`), restart the app and open Hearth on that port. See [direct access](https://github.com/knowald/addon-ha-hearth#direct-access). Configuration is stored in the app's config folder, survives updates and is part of Home Assistant backups.

The repository also offers Hearth (beta) and Hearth (edge); see the [app channels](https://github.com/knowald/addon-ha-hearth#channels).

### Docker

Prebuilt images are published to `ghcr.io/knowald/ha-hearth`. Use `latest` for stable releases, a version such as `0.13.0` to pin one, `beta` for prereleases or `edge` for the development branch:

```sh
docker run -d --name hearth --restart unless-stopped \
  -p 5050:5050 \
  -v "$PWD/data:/app/data" \
  -e HASS_URL=http://homeassistant.local:8123 \
  ghcr.io/knowald/ha-hearth:latest
```

To build from source with Docker Compose instead:

```sh
git clone https://github.com/knowald/ha-hearth.git
cd ha-hearth
cp .env.docker.example .env.docker
# Set HASS_URL in .env.docker
docker compose --env-file .env.docker up -d --build
```

Both listen on port 5050 and keep the configuration in `./data` by default.

### Node

Requires Node.js 22 or newer and pnpm 10 or newer.

```sh
git clone https://github.com/knowald/ha-hearth.git
cd ha-hearth
pnpm install --frozen-lockfile
pnpm build
HASS_URL=http://homeassistant.local:8123 PORT=5050 node server.js
```

Configuration is kept in `./data` under the directory you start the server from.

### Home Assistant URL

Set `HASS_URL` to an address the Hearth server can reach. If the browser cannot reach that address (for example `http://homeassistant:8123` inside Docker), also set `HASS_PUBLIC_URL` to one it can. Use an HTTPS address when Hearth is served over HTTPS. See [configuration](docs/configuration.md#environment-variables).

## First run

Open Hearth from the Home Assistant sidebar with the app, or at `http://<server-address>:5050` with Docker or Node, and sign in through Home Assistant. Hearth offers to import your Home Assistant areas as pages, or to start from a starter layout; choose Skip for now to start from an empty page. To add cards and widgets, press Edit Hearth configuration. A page named after an area suggests that area's cards while it is empty.

The setup ends with the address for your wall tablet and a QR code for it. Enter a device name there to add `?device=<name>` to the address. When you set up Hearth through the Home Assistant sidebar, that address is not usable on a tablet; set up [direct access](https://github.com/knowald/addon-ha-hearth#direct-access) and enter the address of the app's port instead.

In the Home Assistant companion app, sign in with a long-lived access token instead: create one in your Home Assistant profile under Security and enter it when Hearth asks.

## Security

Hearth has no user accounts of its own. Run it on a trusted network or behind an authenticated reverse proxy, and keep the data directory private.

- Without a stored token, each browser signs in through Home Assistant, and the editor saves with that session.
- If you enter a long-lived access token in Server settings, Hearth stores it in its own `configuration.yaml` and sends it to every browser that opens Hearth. Anyone who can load Hearth can then read that token and act as its user. Use the token of a regular Home Assistant user, not an administrator.
- Any Home Assistant user can save the dashboard, themes and images. Server settings, custom CSS and reloading every screen need an administrator, and only screens connected as one receive [events from automations](docs/alerts.md#home-assistant-events).
- [Agents](docs/agents.md) send a long-lived token with every request.

See [access](docs/configuration.md#access).

## Coming from ha-fusion

Hearth does not import ha-fusion's `dashboard.yaml`. Import your areas and rebuild from there.

## Documentation

- [Configuration](docs/configuration.md): data files, environment variables, URL options, settings, sleep screen, themes, tap and hold actions, templates, conditions, the gauge, chart and to-do list cards, custom CSS and JavaScript.
- [Alerts](docs/alerts.md): alert rules and the `HEARTH` event for automations.
- [Agents](docs/agents.md): the MCP server, the agent API, the JSON Schema and editing the files directly.
- [Changelog](CHANGELOG.md).

For contributors: [development](docs/development.md), [architecture](docs/architecture.md), [design](docs/design.md), [component conventions](src/lib/Hearth/README.md) and [releasing](docs/release.md).

## License

[MIT](LICENSE). Copyright Kevin Nowald. Hearth includes code from ha-fusion, copyright Mattias Persson.

## Thanks

Hearth started as a rework of [ha-fusion](https://github.com/matt8707/ha-fusion) by matt8707 and grew into its own dashboard. Thank you for the project that made Hearth possible. A maintained continuation of the original lives at [knowald/ha-fusion](https://github.com/knowald/ha-fusion).
