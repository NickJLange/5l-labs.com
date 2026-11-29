---
slug: cutting-the-cloud-cord
title: "Cutting the Cloud Cord - Freeing a Smart Lamp and Fan (Mostly)"
authors: [njl]
tags: [tuya, cloudcutter, esphome, openbeken, podman, rootless, home-ops, right-to-repair]
description: "Taking a cloud-dependent smart lamp and fan to local control: a rootless cloudcutter, a bricked lamp rescued without wires, and a chip that may not be what it claims."
---

## tldr; Why?

[FIXME: your voice — why "smart" devices that stop working when a vendor's server does are worth fighting, for non-home-automation readers]

1. Two cloud-only devices → local control
2. A rootless way to run tuya-cloudcutter, now upstream ([PR #932](https://github.com/tuya-cloudcutter/tuya-cloudcutter/pull/932))
3. Partial success: honest about what broke

<!-- truncate -->

## The devices

| Device | Module | Chip | Cloud |
|---|---|---|---|
| Ceiling lamp (Globe Suite) | Tuya T1-U-HL | Beken BK7238 | Tuya |
| Fan (Omnibreeze) | UAM086 | Beken BK7238 | Uascent / uHome+ (Tuya MCU protocol, not Tuya cloud) |

[FIXME: one plain-English paragraph on what "cloud-dependent" means for a lamp]

## The path

```mermaid
flowchart LR
    A["Cloud-only device"] --> B{"cloudcutter<br/>exploit works?"}
    B -->|yes| C["Flash local firmware"]
    B -->|"no (our case)"| D["Custom firmware over OTA"]
    D --> E["Lamp bricked 😬"]
    E --> F["ESPHome safe mode<br/>re-flash, no wires"]
    F --> G["Hunt the LED driver chip"]
    G --> H["Open: is it really a BP5758D?"]
```

## Win: cloudcutter without root

- Rootless Podman on a Raspberry Pi (Debian)
- Only four host steps need sudo: `rfkill unblock`, two `nmcli` (un)manage calls, one `iw phy … set netns`
- Everything else unprivileged; upstream PR #932 awaiting review

## What didn't work (and why it's worth reading)

- **Exploit test didn't crash our BK7238s.** Upstream issues suggest that's expected on some chip revisions.
- **Pivot: custom firmware over OTA.** A buggy custom component bricked the lamp.
- **Rescue, zero wires:** reboot loop → ESPHome safe mode keeps Wi-Fi + OTA alive → re-flash.

[FIXME: how it felt when the lamp went dark]

## The detective story: which chip drives the LEDs?

- Flash dump via an audited custom component
- Decrypted the factory Tuya config (AES-ECB key-value store) with bk7231tools → named the I2C pins and "BP5758D"
- Stock driver still won't light it
- Clue: our probe lit the lamp with data and clock **in either order**. A real two-wire chip can't do that → either the drive style is wrong, or the config is lying about the chip

[FIXME: photos of the board / chip markings if you can get them]

## Guardrails: two AIs and a hash

- Every firmware write behind an explicit approval naming the build's hash
- Build re-hashed seconds before upload
- A second AI reviewed each diff against ESPHome source before it touched the device

[FIXME: your take on why this discipline mattered after the brick]

## Where it stands

- Lamp: runs ESPHome (OpenBeken also loads); blocker is the LED driver
- Fan: queued for a bench UART dump
- Goal: two-way local control for both

[FIXME: closing — what a general reader should take away / call to action]
