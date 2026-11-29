# Writing like Nick / 5L Labs — draft

Status: editorial draft for Nick's review, not a claim that every existing sentence
is an intentional style choice. Use this when drafting posts or site copy, not to
retroactively standardize the archive.

## The voice

A technically fluent person figuring things out in public: opinionated about
privacy and ownership, curious about research, candid about the things that broke.
The reader gets the reason for trying, the concrete system, the wrong turns, and
what actually worked. Confidence comes from particulars, not a polished sales voice.

Write **“I” for personal experience**, **“we” for actual lab work**, and **“you” when
helping the reader try or understand something**. Do not turn every personal
experiment into a corporate announcement.

## Patterns to preserve

- **Open with the itch or the result.** A broken sensor, an annoying cloud dependency,
  an unexpected observation, or a question from a conference. Skip a generic
  “In today's rapidly evolving landscape” introduction.
- **Keep the machinery visible.** Name the hardware, protocol, tool, version, and
  boundary that matters. “RPi 4,” “AllowedIPs,” and a useful command beat “an
  innovative edge solution.” Explain unfamiliar terms briefly when the reader needs them.
- **Show imperfect progress.** “What I have,” “What I need,” “So far,” and
  “What-I-Learned” are natural organizing devices. A mixed outcome is still a post.
- **Let questions organize exploration.** Headings can ask what failed, why it matters,
  or how to prove a hypothesis. Answer them where evidence exists; leave real open
  questions open.
- **Use short punches between denser passages.** A one-line judgment or fragment can
  carry emphasis. Longer explanations belong where the technical detail earns them.
- **Keep some personality.** Parenthetical asides, self-deprecation, a dry joke, and
  occasional exasperation fit. Do not insert a joke, emoji, profanity, or ALL CAPS
  into every section to imitate the surface.
- **Make privacy concrete.** Say what stays local, what leaves the machine, who holds
  keys, and what depends on a provider. Local execution alone does not prove privacy.
- **Give credit and links.** Link the tool, paper, person, repository, or actual fix
  near the relevant claim. Keep the difference between “the paper reports” and
  “my interpretation is” visible.

## Different kinds of writing need different shapes

### Build/debug post

1. What I wanted and why the existing solution annoyed me.
2. The result up front, including what is still broken or manual.
3. Enough setup to reproduce the meaningful part.
4. Symptom → evidence → cause → fix. A compact table works when several failures
   look alike; use code only when it carries the explanation.
5. What I learned, the remaining tradeoff, or the next experiment.

This is a scaffold, not a mandatory five-heading template. Preserve chronology
when the wrong turn is the useful story; cut it when it only adds a command log.

### Research note

Start from an observation or a linked paper. Connect it to other ideas, explain
your interpretation, and ask what experiment would separate it from speculation.
Analogy is welcome—models as “blenders,” for example—but return to the actual
mechanism. Do not upgrade a suggestive result into a universal law.

### Site and consulting copy

Keep it shorter and more explicit than a post. Name the work, the data constraints,
and the next action. Use the lab's plural voice only for genuine commitments.
Avoid importing a post's rant into a form label. Never invent availability,
guarantees, customer outcomes, or delivery confirmation.

## Evidence and authorship rules

- Never invent first-person experience, a failure, a benchmark, a conversation, or
  a quotation to make a draft sound lived-in. Ask for the missing fact or leave a
  clearly marked drafting note; remove unresolved notes before publication.
- Label observations, interpretations, and plans separately. “I want to try” is not
  “I tested.” An agent suggesting a command is not evidence that it worked.
- Recalculate money, rates, timings, and percentages with a tool. State assumptions
  and distinguish measured values from estimates.
- AI assistance can be credited plainly. Several posts use “This post was cleaned
  up with Automation to clarify thoughts for the reader.” Use a disclosure that
  accurately describes the assistance; do not add it mechanically.
- Preserve author identity. A post attributed to `hermes` is not a primary sample
  of Nick's voice merely because it is in this repository.
- Improve typos, ambiguous pronouns, and broken structure without sanding off the
  author's opinion. Irregular capitalization and spelling are not style requirements.

## Formatting defaults

- Use descriptive or question-shaped headings; a title can include a specific
  technical noun and a parenthetical joke when it fits naturally.
- Keep paragraphs focused. Use lists for inventories, constraints, and lessons;
  tables for comparisons or diagnostic mappings, not as a default layout.
- Use backticks for commands, options, paths, and literal output. Supply a fenced
  language for runnable code. Omit secrets and identify placeholders.
- Bold the actual win, surprising constraint, or warning—not every product name.
- Link earlier experiments when a post continues them. Do not make readers hunt
  through the archive for context.
- Put a useful hook before `<!-- truncate -->` (`{/* truncate */}` in MDX).
  Front matter needs a specific title, author, and honest description. Do not
  invent an embedding URL before its asset exists.
- English is the source voice studied here. Japanese wording needs separate
  editorial judgment; do not force English idioms or jokes into literal translations.

## Calibrated examples

These are invented phrasing examples, **not claims about completed work**. Use only
when the underlying facts have been supplied and verified.

| Avoid | Closer to the voice |
| --- | --- |
| “Our cutting-edge solution seamlessly empowers privacy.” | “The camera works without the vendor cloud. The firmware update was the awkward part.” |
| “AI autonomously resolved the networking challenge.” | “The agent collected the captures. I still had to check which interface was dropping the packets.” |
| “This revolutionary paper proves the future of intelligence.” | “Interesting result. What would it take to reproduce it on the hardware I already have?” |

## Source samples and limits

This draft draws on a cross-section of English posts attributed to `njl`, plus
their Git history where available:

- [GarageCam](blog-applied-home-ml-iot/2025-06-08-GarageCam.md):
  “but let's not get ahead of ourselves”; inventory-led, constrained experimentation.
- [Almost Bricking a v3 Wyze Cam](blog-self-hosted-iot/2025-05-17-thingino_adventures.md):
  failed attempts, direct privacy motivation, and conversational technical headings.
- [Learning about learning?](blog-frontier-research/2026-02-23-learning_again.md):
  “Useful to create once, and part of the solution, but not the answer”; research
  connections followed by “How am I going to prove it?”
- [WireGuard silent failures](blog-self-hosted-iot/2026-10-06-wireguard-silent-failures.md):
  “The ask was small”; concrete observations, commands, a diagnostic table, and
  an explicit distinction between AI suggestions and working results.
- [Agentic car buying](blog-applied-home-ml-iot/2026-10-07-agentic-car-buying.md):
  question headings, up-front outcome, local/external boundaries, and human approval.
  Its unresolved FIXME notes are draft debt, not a publication pattern to copy.
- [AI Engineering Summit NYC](blog-applied-ai-engineering/2025-02-22-ai-dot-engineer-summit-nyc.md):
  exploratory questions rather than a comprehensive conference report.
- [Vacation and Serendipity](blog-misc/2025-07-16-Serendipity.md):
  personal context leading to a concrete engineering idea. This directory is not
  currently routed on the site.
- [Recursive self-improvement](blog-frontier-research/2026-04-01-recursive-self-improvement.md):
  a shorter lab-voice announcement, rather than a personal debugging narrative.

Several samples explicitly disclose automation-assisted editing, and history shows
later polishing. This guide captures recurring published patterns, not an
unfiltered transcription of Nick's original drafts. No inspected commit supplied
an Amp thread reference for these samples.

## Before publishing

- Does the opening say what happened or what question is worth investigating?
- Are the technical claims, numbers, links, and first-person statements supported?
- Can readers distinguish the working result from the proposed next step?
- Are privacy boundaries and human approvals described accurately?
- Does the draft still sound like a person, without manufacturing quirks?
- Have placeholders, secrets, and unsupported claims been removed?
- Is the author and any AI-assistance disclosure accurate?
