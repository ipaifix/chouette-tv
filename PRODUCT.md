# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are people in a household watching on a Samsung Smart TV in the living room, using the TV remote (not a mouse or touchscreen).

Two jobs share equal priority:

1. **First-time / occasional setup** — connect their own IPTV source (Xtream account or M3U playlist), choose interface language, and create a local viewing profile so the TV is ready to watch.
2. **Daily viewing** — switch between local profiles, adjust audio/subtitle preferences, and change source or privacy settings when needed without relearning a dense form.

Other audiences (developers packaging a white-label build, store reviewers) exist but are secondary to living-room remote use.

## Product Purpose

Chouette TV is an IPTV player for Samsung Tizen TVs. It ships with no channels, playlists, subscriptions, or source accounts. The product exists so a household can bring its own compatible source and browse live TV, movies, series, and a programme guide with remote-first navigation and separate local viewing histories.

Success means: a source is connected with clear feedback; catalogue and playback are usable with the remote; each profile keeps its own history and track preferences; data stays on the device.

## Positioning

- **Bring your own source** — Xtream Codes and M3U/M3U8; no bundled catalogue.
- **Remote-first 10-foot UI** — directional pad, OK, Back, channel keys; designed for TV distance, not desktop density.
- **Local profiles** — people share a provider account, not watch history or language presets.
- **Separable identity** — public Chouette branding in Git; private white-label name and artwork stay outside Git and build from the same application sources.

A generic mobile IPTV client or a provider-locked app cannot truthfully claim this combination of Tizen remote-first UX, BYO source, and private branding without shipping content.

## Operating Context

- Runs as a Tizen Web application on Samsung TVs; browser preview (`tests/preview.js`) is for local smoke tests only (fictional demo credentials, no real provider).
- Target layout assumes large TV viewports (project screenshots and preview use 1920×1080).
- Input model: remote arrows, OK/Enter, Back/Escape, Channel Up/Down; on-screen focus must stay obvious.
- Install paths: Apps2Samsung / signed `.wgt`, or build from source with Samsung certificates (see `docs/INSTALLATION.md`).
- Settings, credentials, profiles, and caches live on the device; there is no Chouette cloud account or project telemetry service.

## Capabilities and Constraints

Confirmed functionality:

- First-launch setup wizard (language → source kind → credentials → profile), then Settings for later edits.
- Sources: Xtream (live + VOD + series when the account provides them) or M3U (live only); Xtream takes priority when complete credentials are stored; M3U `get.php?username=&password=` URLs are treated as Xtream.
- Optional EPG URL; otherwise use the source-provided guide when available.
- Live browse, favourites, now/next, paginated guide; movies/series search, details, resume, followed series, optional autoplay next episode (off by default).
- Interface languages: French, English, Dutch.
- Privacy: confirmed local data erasure in Settings; credentials are stored on device and are **not encrypted by the application**.

Constraints and non-goals:

- Catch-up / replay is not included.
- Playback formats and track behaviour depend on TV model/firmware (AVPlay on device; HTML5 video in browser preview).
- Private branding, real playlists, certificates, and credentials must never enter Git.
- Undecided for product record: formal WCAG conformance level (not declared); uninstall residual data behaviour still needs validation on target TVs.

## Brand Commitments

- Public product name and assets: **Chouette TV**, configured by `branding/public.json` and `branding/chouette/`.
- White-label builds use ignored `private/` config and assets via `tools/build-variant.js`; private commercial identity must not be committed.
- Voice in UI: practical French source strings with EN/NL tables. The interface omits remote-control instructions in every language.
- Settings and Profiles information architecture must remain usable under white-label identity (name/logo swap), not Chouette-only copy or layout.
- Visual craft bar (category standard): sit alongside **Plex**, **Netflix**, and **Apple TV** — dense, polished 10-foot media UI (clear focus, poster rails, quiet chrome). No ironic “anti-streaming” costume; conventions played straight.

## Evidence on Hand

- Product and feature description: `README.md`
- Install and first-run notes: `docs/INSTALLATION.md`
- Privacy (FR/EN/KO docs under `docs/`)
- Demo screenshots with fictional catalogue art: `docs/screenshots/`
- Local fixture server: `tests/preview.js` (demo/demo against the printed origin; no real IPTV account)
- Public branding pack: `branding/public.json`, `branding/chouette/`

Do not invent testimonials, provider partnerships, store rankings, or performance benchmarks not present in the repo.

## Product Principles

1. **Remote before form density** — every Settings/Profiles path must be completable with arrows and OK; never rely on pointer precision.
2. **One job per screen** — setup, source edit, profile switch, and privacy confirmation are separate, scannable steps, not one endless panel.
3. **Own-source honesty** — always make clear that content comes from the user’s Xtream or M3U; optional fields (e.g. EPG) stay labeled optional.
4. **Identity is swappable** — structure and flows work for Chouette and private variants; brand enters through naming and assets, not hardcoded IA.

## Accessibility & Inclusion

Designed for 10-foot viewing: large type, high-contrast focus rings, and predictable focus order for remote users. No separate WCAG target is committed in this record. Interface language can follow the TV or an explicit user choice (FR/EN/NL).
