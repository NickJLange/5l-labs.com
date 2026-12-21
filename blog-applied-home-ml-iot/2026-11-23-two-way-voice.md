---
slug: two-way-voice
title: "Talking Back to Hermes - Many Echo Dots, Many Gateways, No Cloud"
authors: [njl]
tags: [hermes, libreecho, voice, speech-recognition, privateai, home-automation, sherpa-onnx]
description: "The plan for turning jailbroken Echo Dot 2nd Gens into two-way, multilingual voice front ends for several Hermes agents, with speech recognition and speaker ID on the device."
---

## Where are we?

A few old Echo Dot 2nd Gens in the house run [LibreEcho](https://github.com/aslater3/LibreEcho) instead of Alexa, and [libreecho-hermes-speaker](https://github.com/5L-Labs/libreecho-hermes-speaker) turns each one into a speaker for [Hermes](https://github.com/NousResearch/hermes-agent). Hermes can already talk *to* the room: replies, cron reminders and `send_message` all come out of the Echo in Hermes's own voice.

What it can't do yet is listen. This post is the plan for the other direction: you say something to any Echo, and the right Hermes answers, in the right language.

**Status: plan.** No device code has changed yet. The first milestone is a benchmark that decides whether the design below survives contact with the hardware.

![Two-way voice: many LibreEchos and many Hermes gateways](./static/two-way-voice.svg)

<!-- truncate -->

## Why more than one Hermes?

[FIXME: 2–3 sentences on why the house runs several gateways — e.g. `hermes-01` as the English household agent and `hermes-03` as the Japanese one, different tools or personas per gateway — and why one wake word should reach all of them.]

The goal is any number of Echos talking with any number of Hermes gateways, or anything else that speaks the [Hermes Gadget protocol](https://github.com/Adolanium/hermes-gadget-sdk/blob/main/docs/protocol.md). Each gateway keeps its own voice and language, and can still speak up on its own without being asked.

## What runs today

Each Echo runs a small client, `dot-gadget`, that holds one gadget WebSocket per Hermes it is paired with. Hermes renders speech with its own TTS settings and streams PCM down that socket. `dot-gadget` is the only writer to LibreEcho's announcement bus, so clips from every gateway play one at a time, in arrival order, ducking any music.

The upstream pieces this relies on (proactive speech, queueing and `gadget_speak`) landed in hermes-gadget-sdk #305, #327 and #331.

## The trick: Hermes already listens

The gadget protocol already carries speech *from* a device, as a `text` message, and Hermes answers it down the same socket. So the reverse path needs **no Hermes changes and no new host service**. It needs a shim inside `dot-gadget` that turns what the Echo heard into a `text` turn on the right socket:

1. **Wake.** LibreEcho's own wake word and voice activity detection run unchanged.
2. **Capture.** LibreEcho's **Custom** voice mode points its Wyoming STT server at `127.0.0.1:10300`, which is the shim. Each utterance arrives as 16 kHz mono audio.
3. **Understand, on the device.** Using [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), the shim runs [SenseVoice-Small](https://github.com/FunAudioLLM/SenseVoice) for speech-to-text in English, Japanese, Chinese, Korean and Cantonese, which also reports the language. A small speaker-embedding model ([CAM++](https://github.com/modelscope/3D-Speaker)) tells the regular voices in the house apart.
4. **Route.** The first rule that matches wins:
   - **Name:** "Hermes one", "Hermes three", ハーミーズ… said right after the wake word.
   - **Speaker:** the enrolled speaker's home gateway. This is personalisation, not authentication. A voice match never unlocks anything.
   - **Language:** the one gateway whose TTS speaks the detected language.
   - **Follow-up:** whoever this Echo talked with in the last 90 seconds, so "give me another one" just works.
   - **Default:** the Echo's default gateway.
5. **Send and play.** The shim sends the text to that gateway and tells LibreEcho's built-in assistant to stay quiet. Hermes answers in its own voice, through the same queue as everything else.

## Why on a 2016 Echo Dot?

Because that's where the microphones are, and because nothing has to leave the room except text.

- **It fits, on paper.** The Dot has four Cortex-A53 cores and about 480 MB of RAM, roughly 317 MB of it free with LibreEcho running. SenseVoice-Small int8 is about 230 MB and benchmarks at a real-time factor of 0.44 on a single Cortex-A55 thread. The speaker model adds 7–30 MB.
- **The runtime is already proven there.** LibreEcho runs sherpa-onnx on the device for its built-in STT.
- **The built-in model can't do this job.** It's English-only. Fed a Japanese sentence, it produced unrelated English (CER 1.87).
- **Privacy by default.** Audio, voiceprints and language detection stay on the Echo. Only the transcript goes to the one gateway the rules picked.

Those numbers are spec sheets and earlier measurements, not results. If SenseVoice doesn't fit next to LibreEcho, or is too slow, the shim falls back to sending audio over Wyoming to a router on a LAN host running Whisper. Routing and playback stay on the device either way.

## What's deliberately out

- **Switching language mid-sentence.** One language per utterance. Running parallel per-language encoders costs more than twice a single encoder, and this device can't afford that.
- **A wake word per Hermes.** LibreEcho loads exactly one wake model. A single custom "Hey Hermes" is possible later.
- **Streaming raw audio to Hermes.** We need the text before we know which Hermes it's for.

## The plan of attack

Every milestone ends with a check on a real Echo Dot 2nd Gen.

0. **Spike:** a throwaway Wyoming server on the device that logs audio and returns nothing. Does the assistant stay silent, and does wake detection survive a reply playing?
1. **Benchmark, go/no-go:** SenseVoice, CAM++ and language detection on the device with LibreEcho running. **Go** means at least 40 MB of memory left free, RTF ≤ 0.5 and Japanese CER ≤ 0.15. **No-go** means the host router.
2. **Gateways current:** each Hermes on the gadget plugin with #327 and #331, answering a typed `text` turn with speech.
3. **Shim:** the Wyoming server and sherpa-onnx calls in `dot-gadget`, with models downloaded to `/data` and checked by SHA-256.
4. **Rules and enrolment:** the routing rules, plus `./setup.sh enroll NAME` to record voiceprints that never leave the device.
5. **Setup:** default gateway, name aliases and the STT fallback as `./setup.sh speaker` options.
6. **Demo.**

## The demo we're aiming for

One Echo, two gateways, `hermes-01` as the default:

| Said | Expect |
|---|---|
| "Alexa, Hermes one, what's a good name for a houseplant?" | `hermes-01` answers in English, in its ElevenLabs voice |
| "Alexa, give me another one." | A follow-up, still `hermes-01` |
| "Alexa, ハーミーズ・スリー、観葉植物の名前を考えてください。" | `hermes-03` answers in Japanese, in Kokoro `jf_alpha` |
| "Alexa, もう一つお願いします。" | A follow-up, still `hermes-03` |

The recording will show the room audio next to the device and gateway logs: detected language, speaker, which rule fired, which gateway got the text, and how long each step took.

## Open questions

- Whether SenseVoice fits in memory beside LibreEcho's own services. Milestone 1 decides.
- How SenseVoice spells "Hermes three" in two languages. The aliases get tuned against real recordings.
- Voiceprints are biometric data. They stay on the device, `./setup.sh enroll --forget NAME` deletes them, and they are never sent to a gateway.
- Everything is plain `ws://` and Wyoming TCP on the LAN, as the speaker path is today.

The full technical plan lives in the repo at [`docs/two-way-voice.md`](https://github.com/5L-Labs/libreecho-hermes-speaker/blob/main/docs/two-way-voice.md). I'll follow up with the benchmark numbers, good or bad.

<!-- *This post was cleaned up with Automation to clarify thoughts for the reader.* -->
