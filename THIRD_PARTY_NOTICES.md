# Third-party notices

Application code, SQLite policy, UI, tests and synthetic recordings are original
reference work. Upstream libraries keep their own licenses and are not represented
as independently implemented here.

| Dependency            | Version | License    | Use                                                |
| --------------------- | ------- | ---------- | -------------------------------------------------- |
| @js-temporal/polyfill | 0.5.1   | ISC        | IANA wall-time / instant conversions               |
| Nodemailer            | 10.6.6  | MIT-0      | Actual loopback SMTP sender                        |
| smtp-server           | 3.21.11 | MIT-0      | Separate local SMTP capture process                |
| React / React DOM     | 19.3.1  | MIT        | Browser interface                                  |
| @phosphor-icons/react | 2.1.10 | MIT | Calendar and booking controls |
| Vite                  | 8.4.2   | MIT        | Build                                              |
| TypeScript            | 5.9.3   | Apache-2.0 | Type checks                                        |
| Playwright            | 1.64.1  | Apache-2.0 | Chromium verification / actual recording           |
| ical.js               | 2.2.1   | MPL-2.0    | Independent parsing of calendar snapshots in tests |

See the [complete locked-package inventory](docs/DEPENDENCY_LICENSES.json) for transitive
and optional platform packages. No node_modules, binaries, generated bundles or
third-party source trees are published. MPL-licensed test dependencies are used
as installed packages without vendored modifications.

Upstream: [Temporal](https://github.com/js-temporal/temporal-polyfill),
[Nodemailer](https://github.com/nodemailer/nodemailer),
[smtp-server](https://github.com/nodemailer/smtp-server),
[ical.js](https://github.com/kewisch/ical.js),
[React](https://github.com/facebook/react), [Vite](https://github.com/vitejs/vite),
[TypeScript](https://github.com/microsoft/TypeScript),
[Playwright](https://github.com/microsoft/playwright).

The interface uses system fonts, CSS, text and original geometric marks. No paid
fonts, stock media, fabricated customer reviews or unlicensed brand assets are used.
Public recordings show the actual reference with synthetic names and addresses.

Calendar and booking controls use the MIT-licensed [Phosphor React icons](https://github.com/phosphor-icons/react), installed as pinned packages rather than vendored artwork.

## Current 1.2 presentation

Current product screenshots are actual captures of original synthetic local workflows. Generated images under docs/design are labelled visual targets and are not product screenshots or browser evidence. System fonts are not redistributed. The only added locked package relative to the previous main release is Phosphor React 2.1.10 (MIT); other package versions remain unchanged. Original dependency licenses and notices remain applicable.
