# Contributing to PokéTale

[English overview](README.md) · [한국어 소개](README.ko.md) · [Changelog](CHANGELOG.md)

## Report a bug

Search [existing issues](https://github.com/TodayIto/poketale/issues) for the same problem. If you open a new one, include the plugin version, the device and browser, the steps you took, what you expected and what happened. For battle reports, the Pokémon, moves and generation often help reproduce the result.

한국어로 제보하셔도 됩니다. 사용 중인 버전과 기기, 문제가 생기기 직전의 상황을 알려 주십시오. 채팅을 통째로 올리는 대신 문제가 발생한 부분만 발췌하고 개인정보와 API 키는 지워 주십시오.

## Build from source

Install **Node.js 24 or later**, npm, Git and Corepack. The vendor scripts use Corepack to run the pinned version of pnpm. On Linux and macOS, make sure `curl`, `tar` and `sha256sum` are available. Run the commands below from the repository root.

**Windows (PowerShell)**

```powershell
powershell -ExecutionPolicy Bypass -File tools/fetch-vendor.ps1
npm run build
```

**Linux and macOS**

```sh
bash tools/fetch-vendor.sh
npm run build
```

The fetch script downloads pinned upstream sources and installs dependencies. Once the vendor sources are available, `npm ci` reinstalls the project's locked dependencies. The build generates the data tables and writes [dist/poke-battle.js](dist/poke-battle.js). Import that file in RisuAI to try your changes.

Only changes to the included font subsets require Python with `fonttools` and `brotli`.

## Working on maps

PokéTale’s map display and route planning code is part of the AGPL-3.0-only project. The plugin reads the download address and checksums in `data/map-files.json` and loads the artwork and data at runtime. Keep those files out of commits. For bug reports, share a gameplay screenshot and the names of the starting point and destination.

Read the [map terms](https://poke-region-maps.pages.dev/) before distributing a modified plugin. A fork that uses these map assets needs [prior written approval](https://github.com/marv435624q/poke-region-maps/issues) before you share it with others.

## Send a change

1. Start a branch from the latest `main`. Keep the change focused on one feature or fix.
2. Edit the source and rebuild. If you change a menu label, check both [English](story/screen-text-en.mjs) and [Korean](story/screen-text-ko.mjs).
3. Describe how to reproduce the old behavior and what changed. Include screenshots for visual changes and mention any effect on existing chats or saved battles.
4. Open a [pull request](https://github.com/TodayIto/poketale/compare). English and Korean are both welcome.

When adding third-party material, include its source and license in the [third-party notices](THIRD-PARTY-NOTICES.md). Version history lives in the [changelog](CHANGELOG.md). Keep the two READMEs and [player guides](docs/guide.md) focused on the current version.
