# Alerts

Alerts pop up over the dashboard, wake the sleep screen when they pop up, and are listed in the notifications widget together with Home Assistant's persistent notifications. Dismissing an alert hides it on that screen only. Dismissing a persistent notification dismisses it in Home Assistant, for every screen.

## Rules

Create rules in edit mode under Settings > Alerts. They are stored in `hearth.yaml`. Each screen checks them in the browser against live entity states. A rule raises its alert once all of its conditions have held for `for_seconds` (default 0) and clears it when they stop holding. Conditions work like [card visibility](configuration.md#visibility-conditions) (`state`, `state_not`, `above`, `below`, `attribute`, `device`, `time`, `or`), except that media queries are not allowed. A rule with a `time` condition is checked again every minute. After a reload, `for_seconds` counts from when the time window opened at the earliest, and from the reload for a `device` condition. Each rule needs a unique `id`.

Use rules for alerts that follow a state, such as a door left open:

```yaml
alerts:
  - id: fridge_door
    title: Fridge door open
    message: The fridge door has been open for 2 minutes.
    severity: warning # info (default), warning or critical
    for_seconds: 120 # 0 to 86400
    conditions:
      - entity: binary_sensor.fridge_door
        state: 'on'
```

Optional fields:

- `icon`: a Material icon name for the card.
- `popup: false`: only list the alert in the notifications widget.
- `auto_close: false`: keep the alert after the conditions stop holding, until someone dismisses it.
- `entity`: open this entity's popup instead of an alert card. With a camera, the popup plays its live stream.
- `chime`: the sound the alert plays when it fires, `true` for a two-note chime, `soft`, `bell` or `none`. Unset uses the sound set for its severity.

After you dismiss a rule's alert, it stays away until its conditions stop holding and then hold again.

## Sounds

Alerts are silent by default. Settings > Alerts > Alert sounds sets a sound per severity and the volume, in `hearth.yaml`:

```yaml
alert_chimes:
  warning: soft
  critical: bell
  volume: 80 # 1 to 100, default 60
```

A rule's own `chime` wins over its severity's sound, and so does `chime` on a Home Assistant `alert` event. An event that repeats the tag of an alert already up updates it without a sound. At most one sound plays per second, so a burst of alerts chimes once. The sounds are short tones generated in the browser; there are no sound files.

Browsers only play sound once someone has tapped the page or pressed a key since it loaded. An alert that fires before that stays silent; it is not played later. When the system takes the audio away, for a call on iOS for example, the next tap brings it back. A wall tablet that reloads overnight needs one tap before it can chime again. Play a test sound under Alert sounds to hear the current choice. A screen can mute every sound under This screen > Mute alert sounds. Edit mode stays silent.

## Home Assistant events

Automations can raise alerts and open or close popups by firing a `HEARTH` event. Event alerts live in the browser's memory only. A screen only receives events fired while it is open and connected, and a reload clears event alerts. Use events for one-shot notices and rules for anything that follows a state.

Home Assistant sends custom events to administrators only. A screen that connects as a regular Home Assistant user, with its own sign-in or with a regular user's stored token, receives no `HEARTH` event: no event alert, popup, page change, sleep or wake command, and no reload. Alert rules are not affected. Settings > Alerts says so on such a screen. To use events on a wall screen, store an administrator's token, and read [access](configuration.md#access) first: every browser that can load Hearth gets that token. A screen reads the token when it loads, so reload screens that were already open; a remote reload does not reach them while they still connect as a regular user.

For example, in an automation:

```yaml
alias: Washer finished
triggers:
  - trigger: state
    entity_id: sensor.washer_status
    to: finished
actions:
  - event: HEARTH
    event_data:
      action: alert
      tag: washer
      title: Washer finished
      message: Move the laundry to the dryer.
```

| `action`        | Fields                                                                                                                                                                                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `alert`         | `title` (required), `tag` (defaults to the title; a new alert with the same tag replaces the old one), `message`, `icon`, `severity` (`info` default, `warning`, `critical`), `popup: false` to only list it, `entity` to add an Open button for that entity's popup, `chime` to pick its [sound](#sounds). |
| `dismiss_alert` | `tag`                                                                                                                                                                                                                                                                                                       |
| `open_popup`    | `entity`, optional `name`. Ignored in edit mode; wakes the sleep screen.                                                                                                                                                                                                                                    |
| `close_popup`   | `entity` (optional). Without it, the open popup closes; with it, only that entity's popup closes.                                                                                                                                                                                                           |
| `navigate`      | `page`: a page id, a page name, or a Lovelace path such as `/lovelace/cameras` whose last part is a page id. Ignored in edit mode and for a page whose visibility conditions hide it.                                                                                                                       |
| `wake`          | No fields. Ends the sleep screen.                                                                                                                                                                                                                                                                           |
| `sleep`         | No fields. Starts the sleep screen now, even when its timeout is off; while a presence sensor reports nobody around, the screen stays black or dimmed until someone arrives. Ignored in edit mode and while an alert pops up, This screen is open or setup runs.                                            |

Every action accepts `device`, a name or a list of names. Without it, every screen acts on the event. With it, only screens whose device name matches exactly act on it; an empty name or list reaches no screen. Set the name under This screen > Device name, which is stored in that browser, or with `?device=<name>` in the URL.

When the doorbell rings, open the camera's live stream as a popup on the hallway tablet, and close it after a minute. A camera's popup takes the shape of its picture and grows as large as the screen allows. `open_popup` wakes the screen by itself:

```yaml
alias: Doorbell camera popup
triggers:
  - trigger: state
    entity_id: binary_sensor.doorbell
    to: 'on'
actions:
  - event: HEARTH
    event_data:
      action: open_popup
      entity: camera.front_door
      device: hallway
  - delay: '00:01:00'
  - event: HEARTH
    event_data:
      action: close_popup
      entity: camera.front_door
      device: hallway
```

A screen that is not connected when the event fires misses it. A [rule](#rules) with `entity` set to the camera does the same without an automation, and also reaches a screen that loads while the doorbell is still on:

```yaml
alerts:
  - id: doorbell
    title: Doorbell
    entity: camera.front_door
    conditions:
      - entity: binary_sensor.doorbell
        state: 'on'
```

Or show the camera page instead of a popup, and wake the screen:

```yaml
alias: Doorbell to hallway tablet
triggers:
  - trigger: state
    entity_id: binary_sensor.doorbell
    to: 'on'
actions:
  - event: HEARTH
    event_data:
      action: navigate
      page: cameras
      device: hallway
  - event: HEARTH
    event_data:
      action: wake
      device: hallway
```

And put every screen to sleep at night:

```yaml
alias: Screens off at night
triggers:
  - trigger: time
    at: '23:30:00'
actions:
  - event: HEARTH
    event_data:
      action: sleep
```

To reload every screen, fire `HEARTH` with `event_data: { event: refresh }`. This ignores `device`. A screen in edit mode reloads once its edits are saved or cancelled.
