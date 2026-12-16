---
slug: cutting-the-cloud-cord-lighting
title: "Cutting the Cloud Cord - Freeing a Smart Lamp and Fan (Mostly)"
authors: [njl]
tags: [tuya, cloudcutter, esphome, openbeken, podman, rootless, home-ops, right-to-repair]
description: "Taking a cloud-dependent smart lamp and fan to local control: a rootless cloudcutter, a bricked lamp rescued without wires, and a chip that wasn't what the internet said it was."
---

## tldr; Why? What?
- No one has flashed this particular light fixture before
- Asking AI to "help" initially hurt
- Teaching the AI to "watch" its work with Thinginio and MQTT (to power on /off the fixture's power) allowed AI to work independently 
- While the solution worked, the maintainer correclty pointed out this vibe coded solution was over-engineered - 5-lines was all that was needed!

```mermaid
flowchart TB
    H["Harness (Agent)"]

    subgraph S["Light socket"]
        P["Tasmota plug<br/>(mains power)"]
        L["Lamp firmware<br/>(ESPHome, BK7238)"]
    end

    C["Thingino camera<br/>(independent witness)"]

    H -- "MQTT: POWER ON / OFF" --> P
    P -- "mains" --> L
    L -- "light state: lit / dark" --> C
    C -- "sees the result<br/>(settled captures only)" --> H
    H -- "adjust: OTA flash<br/>(hash-approved build)" --> L
```
    

## The tale of the Bree Lighting Fixture

It's sort of creepy that Tuya would want to phone-home when I turn on/off the lights. Yet, that's what people are setting up. I've been lucky that other brave explorers pioneered ESP32 based devices with Tasmota (too many awesome people to thank.) As manufacturers locked down OTA firmware and my soldering skills failed to improve - I've been in a rut. 

### Enter a new challenger:

 Globe Electric Bree 15" Smart Flush Mount ([model #66000164](https://www.lowes.com/pd/Globe-SMART-15-In-Flush-Matte-Black-RGBTW-2000-5000K-1800Lm-25W-50K-Hrs-3XQuick-Connect-Damp-Rated/5015723891), RGB + tunable white, 25 W / 1800 lm)

![Bree!!!](image.png)

### Why was this hard?
- Installing lights / ceiling-fans in America is generally painful, not like the screw-on light terminals in Japan.
- I don't have a "local" mains to power-the board without mounting to the ceiling
- Soldering and flashing upside down (while mounted to the ceiling) is insane

## Thankfully others kept plowing forward.

* [tuya-cloudcutter](https://github.com/tuya-cloudcutter/tuya-cloudcutter), was created to exploit a timing / race condition in BK* chips. [I then patched to rootless with a single-sudo command](https://github.com/tuya-cloudcutter/tuya-cloudcutter/pull/932).
   * Network Namespace management outside of containers is a lost art of the possible, bless the maintainer for using them to move the wifi ap into a container.
* Unfortunately this light had been patched - requiring a more modern / sophisticated touch via a newer exploit.
  * Enter: [UnTuyaOS3](https://github.com/tuya-cloudcutter/UnTuyaOS3)

### What the What? A naked esphome/openbekken access point.

It seems no one else has severed this particular light before, so I was left with a fairly [empty openBeken ](https://openbekeniot.github.io) with ESPHome's Kickstart firmware: a tiny AP-only build whose whole job is to scan the board's pins and wait for a real configuration.
As I'm not an EE, I decided to point GLM5.3 at the device and asked for help...

## I should have known better than to trust the Clanker blindly

GLMs initial modified payload bricked the light. The thought of having to get on the ladder, figure out flashing via gatorclips, and remounting was discouraging.

The LED driver turned out to be a **SM2335**, not the BP5758D the internet promised me. The fix is now [ESPHome PR #23939](https://github.com/esphome/esphome/pull/23939).

## What did I learn?

1. Spend more time learning about new areas before jumping in - AI still makes a lot of mistakes.
2. OpenBeken is cool.
3. Tuya CloudCutter and friends are cool.


## Next Up: 
| Device | Wi-Fi module | Chip | Cloud it phones home to |
|---|---|---|---|
| Omnibreeze tower fan | UAM086 | Beken BK7238 | Uascent / uHome+ (speaks Tuya's MCU protocol, but isn't on Tuya's cloud) |
| Globe Electric Bree 15" Smart Flush Mount ([model #66000164](https://www.lowes.com/pd/5015723891), RGB + tunable white, 25 W / 1800 lm) | Tuya T1-U-HL | Beken BK7238 | Tuya (Globe Suite app) |

![Photo 1](Circuit_Board_1.jpeg)
![Photo 2](Circuit_Board_2.jpeg)
![Photo 3](Circuit_Board_3.jpeg)

<!-- truncate -->
## From the LLM: The detective story: which chip drives the LEDs?

Kickstart's pin scan showed the lamp never reacts to direct PWM on any of its five real PWM-capable pins. Something between the chip and the LEDs wasn't PWM. So I dumped the flash.

A small custom component streamed the factory partition out over the ESPHome logs (button-triggered, one line per 4 KiB sector, with per-sector CRCs so I could tell a clean dump from a corrupted one). Then `bk7231tools` decrypted it offline - Tuya's key-value store is AES-ECB - and the factory configuration named the truth:

- The LED driver is a **SM2335**, a two-wire bus driver: one data pin, one clock pin (P24 and P9 in this layout).
- It's current-controlled: 55 mA on the white channels, with the color channels unused in this fixture.
- Warm white lives on driver channel 4, cold white on channel 5, and the factory default color temperature is ~3000 K.

Community precedent said otherwise. The same Tuya module ships in a near-twin Feit product widely documented as using a **BP5758D** driver, on the same pins, with the same two-wire protocol family - and for days I chased that lead, including a stock ESPHome BP5758D build that the lamp acknowledged politely and refused to light. The clue that broke the tie was delightfully illegal: my open-drain test probe lit the lamp with data and clock **in either pin order**. A real two-wire chip cannot do that. Either the drive style was wrong, or the config was lying - and when I finally trusted the device's own factory config over the internet's consensus, everything snapped into place. Same module, different driver per product. The chip says what it is; you just have to read its own paperwork.

The last mile was a one-root-cause bug in ESPHome's generic 10-bit two-wire driver: it toggles the data pin to input around the ninth clock pulse to sample an ACK, and this chip doesn't assert ACKs - it accepts a frame, then goes deaf. The fix was to keep the data pin an output through the ACK clock. Twenty-four consecutive on/off transitions, verified two ways (the device's own API state, and a camera pointed at the lamp - with the gotcha that auto night mode changes a camera's exposure and makes "is it brighter" ambiguous; demand settled captures). Timing tweaks turned out to be unnecessary; the ACK change alone took it from dead to 24/24.

That three-line fix is [ESPHome PR #23939](https://github.com/esphome/esphome/pull/23939), under review. The RGB+CCT side of the final build needed no changes at all - stock ESPHome drove it fine once it knew the right driver.

## Guardrails: two AIs and a hash

Worth spelling out, because this project had real stakes (a ceiling fixture on mains power) and an AI in the loop:

- **Every firmware write** went through an approval step that named the exact build hash. No hash named, no flash.
- **Hash what you actually upload.** The OTA artifact is regenerated at upload time, so hashing the compiler output isn't enough - I hash the `.ota.uf2` that's really transferred.
- **A second AI** audited each change against ESPHome's own source before it went anywhere near the device. It caught a stack-buffer mistake in my flash-dump component, the dangerous part of my UART plan (do **not** tie a USB-serial adapter's ground to a mains-powered board - UART work means mains off and a separate 3.3 V supply), and, most valuably, its own earlier wrong claims.
- **Verify against an instrument you don't control.** The camera was the independent witness for every lit/unlit test; the device's own logs are written by the thing you're testing.

## Where it stands

- **Lamp: done.** ESPHome on the BK7238, native API plus a small web server, on an isolated IoT network. `ALWAYS_ON` restore behavior means a power cut and a wall-switch cycle come back deterministic: mains on → light on. The driver runs in constant-brightness mode to match the factory's current limit, with one honest consequence: brightness is color-temperature-dependent, and full output happens at the ends of the range.
- **ESPHome PR #23939** (the SM2335 ACK fix) is under review; my local probe and diagnostic components stay out of upstream.
- **tuya-cloudcutter PR #932** (rootless Podman) merged.

## Lessons
- **Still dont' trust the AI** - Flashing a ceiling-light upside down, not a great idea... 
- **Trust the device's own factory config over community precedent.** The internet's collective memory of "what chip this uses" is about other products that share a module.
- **ACK is not a liveness signal.** A silent bus can mean "listening happily," and a fix that changes timing when the real bug is pin direction will send you down days of rabbit holes.
- **Safe mode is a real rescue plan** - design your first OTA so a crash loop is survivable without physical access, because "I'll just take it down" doesn't survive contact with a 12-foot ceiling.
- **A hung app is worse than a reboot loop** for recoverability: without repeated reboots, safe-mode counters never accumulate. (ESPHome's `ota:` config auto-includes safe mode; know before your first flash, not after.)
- **Exploit tooling with hardcoded assumptions fails silently.** A test that can't fire reports "not exploitable" either way.
- **Credentials typed into any transcript are burned.** Rotate them; the convenience was never worth it.
- The cloud cut both ways: the same OTA mechanism that makes these devices depend on a vendor also made liberation possible - no soldering iron, no fixture removal, just a radio and a protocol that will carry whatever you hand it.
