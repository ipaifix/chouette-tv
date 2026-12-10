# Chouette TV

<img src="branding/chouette/logo.svg" alt="Chouette TV logo" width="128">

An IPTV player for **Samsung Smart TVs running Tizen** and **Android TV / Google TV**, designed for remote-control navigation. Browse live TV, movies and series, explore the programme guide, and keep separate local viewing profiles.

Chouette TV includes **no channels, playlists, subscriptions or source accounts**. A setup wizard on first launch asks for the interface language, source type (Xtream or M3U), credentials and a local profile name. You can change these later in Settings. The interface is available in French, English and Dutch.

[Install on your Samsung TV](docs/INSTALLATION.md) · [Install on Android TV](docs/ANDROID.md) · [Screenshots](#screenshots) · [Build and customize](#development-and-customization)

![Chouette TV movie catalogue with fictional films and demonstration artwork](docs/screenshots/movies.png)

## Features

- **Your own sources.** Connect an Xtream Codes account or an M3U/M3U8 playlist through the first-run wizard.
- **Live TV and guide.** Browse category rows, see current and upcoming programmes, and find favourites at the top of the guide.
- **Movies and series.** Search across the catalogue, browse details and seasons, resume playback, and follow series.
- **Local profiles.** Keep viewing history, favourites and track preferences separate. Name and avatar changes save automatically.
- **TV playback controls.** Switch channels within the current category, seek, change aspect ratio, or select audio and subtitles.
- **Custom branding.** Build from the same sources with your own identity and keep private assets outside Git.

## Install on a Samsung TV

Get the unsigned Samsung Tizen WGT from [GitHub Releases](https://github.com/ipaifix/chouette-tv/releases). In Apps2Samsung, choose **Custom WGT/TPK** and select the file. Apps2Samsung signs the package for your TV. See the [Apps2Samsung instructions](docs/INSTALLATION.md#install-with-apps2samsung).

The [source installation guide](docs/INSTALLATION.md#install-from-source-with-vs-code) covers the Samsung Tizen TV extension, Developer Mode, certificates, signing and deployment from VS Code. Playback formats and compatibility depend on the TV model and firmware.

## Install on Android TV or Google TV

Download the signed `chouette-tv.apk` from [GitHub Releases](https://github.com/ipaifix/chouette-tv/releases) and follow the [Android installation guide](docs/ANDROID.md). The app uses the native LibVLC player on Android.

## Screenshots

The 1920 × 1080 captures show the current interface with fictional channels, programmes, films and series. The [screenshots guide](docs/screenshots/README.md) explains how to reproduce them with the local demo.

**Live TV** with the guide entry and favourites.

![Live TV category rows with fictional channels](docs/screenshots/live-tv.png)

**Movies** with a watch-later row and category posters, shown at the top of this page.

**Series** with favourite series and category rows.

![Series category rows with fictional titles and demonstration artwork](docs/screenshots/series.png)

**TV guide** with favourites, filters and a programme timeline.

![TV guide with fictional channels and programmes](docs/screenshots/tv-guide.png)

## Remote controls

- **Browse.** When focus moves across Home, Live TV, Movies or Series, the catalogue updates immediately. Down enters the catalogue. In Search, Up returns to the navigation bar.
- **While watching.** OK opens playback controls. Use the controls for aspect ratio, audio, subtitles and live favourites.
- **Live TV.** CH+/CH− switches channels within the current category or favourites list. The Guide TV action opens the guide on the current channel.
- **Movies and episodes.** Use the media keys to pause or resume. Back closes the controls, then returns to browsing.
- **Guide.** Use the filters to narrow the channel list. Left/Right moves through the schedule when a channel is focused. OK starts that channel.

Automatic next episodes are off by default and configurable per profile. Catch-up/replay is not included.

## Sources and local data

Xtream takes priority over a playlist. The app displays a compatible saved catalogue at startup, or loads from the source when no cache is available. **Réglages → Actualiser la source enregistrée** refreshes it manually. Failed requests preserve available data where possible; unavailable Xtream sections can leave a partial catalogue.

Settings, credentials, profiles and viewing data stay on the device. **Credentials are not encrypted by the application**. Files now use app-private storage. **Réglages → Données et confidentialité** provides a confirmed data-erasure action, including known shared files from older development versions. Uninstall behaviour still requires validation on target TVs. See [privacy](docs/PRIVACY.md) (French). No Chouette TV account or project telemetry service is included.

## Development and customization

Node.js 18+ and Bash are sufficient for offline builds and checks; no npm installation is needed:

```sh
git clone https://github.com/ipaifix/chouette-tv.git
cd chouette-tv
bash tools/build-bundle.sh
bash tools/check.sh
node tools/build-variant.js
```

The unsigned project is generated in `dist/chouette-tv/app/`. Open that folder in VS Code for signing and deployment. The output must not already exist; choose a fresh directory for another build.

`branding/public.json` defines the public name, icons, Tizen identity and storage namespace. Copy `branding/custom.example.json` to `private/personal.json` and keep custom assets in the ignored `private/` folder. Build the same sources with another identity:

```sh
node tools/build-variant.js private/personal.json dist/personal/app
```

See [building and branding](docs/BUILDING.md) and [development tools](tools/README.md) (French). Edit `app/js/` modules, then rebuild `app/js/app.bundle.js`. Playback uses AVPlay on Samsung, LibVLC on Android and HTML5 video in the development browser.

To explore without a provider:

```sh
node tests/preview.js
```

Open the printed local URL and use that URL as the Xtream server with fictional credentials `demo` / `demo`. The demo provides local metadata, artwork and generated clips for browser testing.

## Testing and limitations

Offline tests simulate Tizen/AVPlay. They do not qualify codecs, tracks, standby/resume or full storage on TVs. Incremental catalogue/guide loading and bounded caches limit retained data; actual memory use also depends on the video engine and artwork. Playlist User-Agent overrides are TV-only; M3U Referrer values are not applied by AVPlay.

## Contributing

See [contributing](CONTRIBUTING.md), [security](SECURITY.md) and the [publication checklist](docs/PUBLICATION.md). Keep accounts, private playlists, certificates and device state outside Git. Before sharing sources:

```sh
node tools/privacy-audit.js --history
node tools/prepare-public.js
node tools/privacy-audit.js --tree dist/public-source
```

These tools inspect an explicit public file list. They do not publish or sign packages. Images and documents also require visual review.

## License

[MIT](LICENSE).
