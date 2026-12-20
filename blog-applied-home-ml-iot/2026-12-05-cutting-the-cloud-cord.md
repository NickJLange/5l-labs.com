---
slug: cutting-the-cloud-cord
title: "Cutting the Cloud Cord - Freeing a Smart Lamp and Fan (Mostly)"
authors: [njl]
tags: [tuya, cloudcutter, esphome, openbeken, podman, rootless, home-ops, right-to-repair]
description: "Taking a cloud-dependent smart lamp and fan to local control: a rootless cloudcutter, a bricked lamp rescued without wires, and a chip that wasn't what the internet said it was."
---

## tldr; Why?

A "smart" ceiling light that stops working when a vendor's server sneezes isn't smart - it's a rental. I bought two cloud-only devices and decided they should answer to my network, not somebody else's:

1. Two cloud-only devices - a ceiling lamp and a fan - now have a path to local control. The lamp has been **cloud-free and fully working since December 3**.
2. I got [tuya-cloudcutter](https://github.com/tuya-cloudcutter/tuya-cloudcutter) running **rootless** on a Pi - four sudo commands total, everything else unprivileged - and [upstreamed it](https://github.com/tuya-cloudcutter/tuya-cloudcutter/pull/932).
3. The classic flash exploit refused to crash my devices, so I flashed through a different Tuya OTA door instead.
4. A buggy custom component **bricked the lamp**. I rescued it with zero wires, twelve feet up a ladder-avoidance plan, via ESPHome safe mode.
5. The LED driver turned out to be a **SM2335**, not the BP5758D the internet promised me. The fix is now [ESPHome PR #23939](https://github.com/esphome/esphome/pull/23939).
6. The fan is still parked: not exploitable over the air, queued for a bench UART dump and an ESP32-S3 replacement board.

<!-- truncate -->

## The devices

| Device | Wi-Fi module | Chip | Cloud it phones home to |
|---|---|---|---|
| Globe Electric Bree 15" Smart Flush Mount ([model #66000164](https://www.lowes.com/pd/5015723891), RGB + tunable white, 25 W / 1800 lm) | Tuya T1-U-HL | Beken BK7238 | Tuya (Globe Suite app) |
| Omnibreeze tower fan | UAM086 | Beken BK7238 | Uascent / uHome+ (speaks Tuya's MCU protocol, but isn't on Tuya's cloud) |

FIXME: one plain-English paragraph on what "cloud-dependent" means for a lamp - pair it with the vendor's app, and every on/off, dim, and color command takes a round trip through someone else's server, which is also the only thing that can ever revoke the whole arrangement.

One constraint shaped the whole project: the lamp is mounted ~12 feet up, and it was not coming down. Everything - flashing, bricking, rescuing, debugging - had to happen over Wi-Fi, with power cycled remotely from the floor through the smart plug on its socket when asked.

## The path

```mermaid
flowchart LR
    A["Cloud-only device"] --> B{"cloudcutter<br/>exploit works?"}
    B -->|no| C["UnTuyaOS3<br/>OTA flash"]
    C --> D["ESPHome Kickstart<br/>AP-only firmware"]
    D --> E["First real config<br/>bricks the lamp 😬"]
    E --> F["Safe mode rescue<br/>zero wires, 12 ft up"]
    F --> G["Flash dump +<br/>decrypt factory config"]
    G --> H["SM2335 driver hunt<br/>→ ACK fix"]
    H --> I["Lamp: done, cloud-free<br/>Dec 3"]
    A --> J{"Fan: exploitable?"}
    J -->|no| K["Parked → bench UART dump<br/>→ ESP32-S3 board"]
```

## Win: cloudcutter without root

tuya-cloudcutter wants to own your Wi-Fi radio: it runs hostapd, beacon-spoofs the device off its network, and catches it on a rogue AP. The conventional setup is a rootful container, or rootless Podman with the `podman-docker` shim faking Docker. I wanted none of that.

The insight that made it work: once the host moves the radio into the container's network namespace (`iw phy phy0 set netns <pid>`), the **rootless** container fully controls that radio - hostapd came up, no permission errors anywhere. My first claim that rootless was a no-go was wrong, and the experiment proved it in about ten minutes.

The result is a fork where the privileged surface is exactly four host-side operations:

1. `rfkill unblock wifi`
2. `nmcli device set … managed no` (and the matching `yes` to give it back)
3. `iw phy … set netns` - the radio handoff above

Everything else - hostapd, the DHCP trickery, the exploit itself - runs unprivileged. Upstreamed as [tuya-cloudcutter PR #932](https://github.com/tuya-cloudcutter/tuya-cloudcutter/pull/932), still awaiting review as of this writing.

## The exploit that wouldn't fire (and the one that did)

Cloudcutter's stock path leans on the classic 2021 Tuya config-parser overflow. Before trusting it, I ran their own proof-of-concept test against both devices: the payload went out byte-exact, CRC-correct, zero packet loss - and **nothing crashed**. Both devices run newer BK7238-era firmware where that door is patched. (Side gotcha for anyone doing the same: the test script hardcodes its victim's gateway address, which silently misfires on any device that presents a different subnet. Read the script before trusting its silence.)

What worked instead: [UnTuyaOS3](https://github.com/tuya-cloudcutter/UnTuyaOS3) - join the device's own setup access point and push a Tuya-format firmware image straight through its OTA channel. On November 28 that meant watching blocks go out one ACK at a time, then "Reported OTA finished!" and the lamp rebooted, broadcasting an access point for ESPHome's Kickstart firmware: a tiny AP-only build whose whole job is to scan the board's pins and wait for a real configuration.

FIXME: how it felt when the lamp went dark.

## The brick

That evening, the first real configuration OTA - which included a buggy custom component - put the lamp into a crash loop with no Wi-Fi. Twelve feet up, no UART, no button.

Here's the thing about ESPHome: it has a rescue hatch, and it doesn't need wires. Reboot the device enough times in a row and it decides something is badly wrong and enters **safe mode** - a minimal build that keeps Wi-Fi and the OTA port alive and waits for help. So: power-cycle the lamp eleven or twelve times, fifteen to twenty seconds of off each round, each failed boot eating itself within a minute. Leave it powered. Safe mode takes the door, holding it open for about five minutes. Upload a known-good rescue image. Lamp alive again, zero wires touched.

A safety note before anyone tries this at home: **never cycle a ceiling fixture while standing at height.** I did every one of those power cycles from the floor, because the lamp sits behind a remotely controlled circuit - a Tasmota smart plug on its socket - which doubled as the safe switching method. If your fixture isn't on a switch or plug you can control remotely, use a properly rated remote switch or get qualified help; a crashed lamp is replaceable, you are not.

What the brick bought, besides adrenaline: a discipline. From then on, every firmware write went through an explicit approval that named the build's hash, the hash was re-verified seconds before upload, and a second AI reviewed each diff against ESPHome's source before anything touched the device. Also: credentials that appear in a working transcript are burned credentials - the IoT network's password got rotated the same night.

FIXME: photos of the board and chip markings, if you can get them.

## The detective story: which chip drives the LEDs?

Kickstart's pin scan showed the lamp never reacts to direct PWM on any of its five real PWM-capable pins. Something between the chip and the LEDs wasn't PWM. So I dumped the flash.

A small custom component streamed the factory partition out over the ESPHome logs (button-triggered, one line per 4 KiB sector, with per-sector CRCs so I could tell a clean dump from a corrupted one). Then `bk7231tools` decrypted it offline - Tuya's key-value store is AES-ECB - and the factory configuration named the truth:

- The LED driver is a **SM2335**, a two-wire bus driver: one data pin, one clock pin (P24 and P9 in this layout).
- It's current-controlled: 55 mA on the white channels, with the color channels unused in this fixture.
- Warm white lives on driver channel 4, cold white on channel 5, and the factory default color temperature is ~3000 K.

Community precedent said otherwise. The same Tuya module ships in a near-twin Feit product widely documented as using a **BP5758D** driver, on the same pins, with the same two-wire protocol family - and for days I chased that lead, including a stock ESPHome BP5758D build that the lamp acknowledged politely and refused to light. The clue that broke the tie was delightfully illegal: my open-drain test probe lit the lamp with data and clock **in either pin order**. A real two-wire chip cannot do that. Either the drive style was wrong, or the config was lying - and when I finally trusted the device's own factory config over the internet's consensus, everything snapped into place. Same module, different driver per product. The chip says what it is; you just have to read its own paperwork.

The last mile was a one-root-cause bug in ESPHome's generic 10-bit two-wire driver: it toggles the data pin to input around the ninth clock pulse to sample an ACK, and this chip doesn't assert ACKs - it accepts a frame, then goes deaf. The fix was to keep the data pin an output through the ACK clock. Twenty-four consecutive on/off transitions, verified two ways (the device's own API state, and a camera pointed at the lamp - with the gotcha that auto night mode changes a camera's exposure and makes "is it brighter" ambiguous; demand settled captures). Timing tweaks turned out to be unnecessary; the ACK change alone took it from dead to 24/24.

That three-line fix is [ESPHome PR #23939](https://github.com/esphome/esphome/pull/23939), under review - it lives in the shared 10-bit two-wire driver on the LibreTiny (Beken-family) path, so other SM2335-based Tuya lights on those chips benefit, not just mine. One distinction worth keeping straight: the chip has RGB channels, but this fixture only wires up its two white channels (cold and warm) - the color channels are unused in this product, which is why the final config is a plain cold/warm-white light.

## Guardrails: two AIs and a hash

Worth spelling out, because this project had real stakes (a ceiling fixture on mains power) and an AI in the loop:

- **Every firmware write** went through an approval step that named the exact build hash. No hash named, no flash.
- **Hash what you actually upload.** The OTA artifact is regenerated at upload time, so hashing the compiler output isn't enough - I hash the `.ota.uf2` that's really transferred.
- **A second AI** audited each change against ESPHome's own source before it went anywhere near the device. It caught a stack-buffer mistake in my flash-dump component, the dangerous part of my UART plan (do **not** tie a USB-serial adapter's ground to a mains-powered board - UART work means mains off and a separate 3.3 V supply), and, most valuably, its own earlier wrong claims.
- **Verify against an instrument you don't control.** The camera was the independent witness for every lit/unlit test; the device's own logs are written by the thing you're testing.

## Where it stands

- **Lamp: done.** ESPHome on the BK7238, native API plus a small web server, on an isolated IoT network. `ALWAYS_ON` restore behavior means a power cut and a wall-switch cycle come back deterministic: mains on → light on. The driver runs in constant-brightness mode to match the factory's current limit, with one honest consequence: brightness is color-temperature-dependent, and full output happens at the ends of the range.
- **ESPHome PR #23939** (the SM2335 ACK fix) is under review; my local probe and diagnostic components stay out of upstream.
- **Fan: parked, on purpose.** Its cloud (Uascent/uHome+) speaks Tuya's MCU protocol but isn't on Tuya's cloud, and no over-the-air door opened. Next step is a bench UART flash dump with `bk7231tools` to extract its data-point schema, then an ESP32-S3 replacement board - planned, not yet started.
- **tuya-cloudcutter PR #932** (rootless Podman) still awaiting review.

## Lessons

- **Trust the device's own factory config over community precedent.** The internet's collective memory of "what chip this uses" is about other products that share a module.
- **ACK is not a liveness signal.** A silent bus can mean "listening happily," and a fix that changes timing when the real bug is pin direction will send you down days of rabbit holes.
- **Safe mode is a real rescue plan** - design your first OTA so a crash loop is survivable without physical access, because "I'll just take it down" doesn't survive contact with a 12-foot ceiling.
- **A hung app is worse than a reboot loop** for recoverability: without repeated reboots, safe-mode counters never accumulate. (ESPHome's `ota:` config auto-includes safe mode; know before your first flash, not after.)
- **Exploit tooling with hardcoded assumptions fails silently.** A test that can't fire reports "not exploitable" either way.
- **Credentials typed into any transcript are burned.** Rotate them; the convenience was never worth it.
- The cloud cut both ways: the same OTA mechanism that makes these devices depend on a vendor also made liberation possible - no soldering iron, no fixture removal, just a radio and a protocol that will carry whatever you hand it.

FIXME: closing - what a general reader should take away / call to action.
