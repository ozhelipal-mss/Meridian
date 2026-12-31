# Meridian

A colorful, animated theme for [Webmin](https://github.com/webmin/webmin) and [Usermin](https://github.com/webmin/usermin), with light and dark modes.

Meridian is based on **[Authentic Theme](https://github.com/webmin/authentic-theme)** by **[Ilia Rostovtsev](https://github.com/iliajie)** and contributors. It keeps the original's features and gives them a new look. See [Credits](#credits).

**[⬇ Download meridian.wbt.gz](https://github.com/ozhelipal-mss/meridian/raw/main/dist/meridian.wbt.gz)**, the file Webmin installs. See [Install](#install).

![Meridian in use: the dashboard, module tiles, the command palette and dark mode](screenshots/demo.gif)

| Light | Dark |
| --- | --- |
| ![Dashboard in light mode](screenshots/dashboard-light.webp) | ![Dashboard in dark mode](screenshots/dashboard-dark.webp) |
| ![A table of virtual hosts in light mode](screenshots/tables-light.webp) | ![The same table in dark mode](screenshots/tables-dark.webp) |
| ![The Help panel beside a page in light mode](screenshots/help-light.webp) | ![The Help panel in dark mode](screenshots/help-dark.webp) |
| ![Warning before a domain is deleted in light mode](screenshots/warning-light.webp) | ![Warning before a disk is formatted in dark mode](screenshots/warning-dark.webp) |
| ![Help beside a field in light mode](screenshots/field-help-light.webp) | ![Help beside a field in dark mode](screenshots/field-help-dark.webp) |
| ![The Help Center in light mode](screenshots/help-center-light.webp) | ![The Help Center in dark mode](screenshots/help-center-dark.webp) |
| ![The AWStats report in light mode](screenshots/stats-light.webp) | ![The AWStats report in dark mode](screenshots/stats-dark.webp) |
| ![The schedule planner in light mode](screenshots/schedule-light.webp) | ![The schedule planner in dark mode](screenshots/schedule-dark.webp) |
| ![System Time in light mode](screenshots/time-light.webp) | ![System Time in dark mode](screenshots/time-dark.webp) |
| ![Hardware details in light mode](screenshots/facts-light.webp) | ![Hardware details in dark mode](screenshots/facts-dark.webp) |
| ![Module tiles in light mode](screenshots/tiles-light.webp) | ![Module tiles in dark mode](screenshots/tiles-dark.webp) |
| ![File Manager in light mode](screenshots/files-light.webp) | ![File Manager in dark mode](screenshots/files-dark.webp) |
| ![Login page in light mode](screenshots/login-light.webp) | ![Login page in dark mode](screenshots/login-dark.webp) |

## What's new compared with Authentic Theme

* **Command palette.** Press `Ctrl+K` (`⌘K` on a Mac) and type to open any module or action.
* **Tiles with color and motion.** Color follows meaning: security is red, networking blue, storage amber, users violet.
* **Working pages with color.** Tables get colored name letters, status labels and small meters. Details become cards, and simple choices become switches. Only the look changes: sorting, filtering and selecting work as before.
* **Dashboard.** A header that shows the server's own time of day, with live meters for CPU, memory and disk.
* **Needs attention.** One list on the dashboard of what is wrong or soon will be: a full disk, a server that is down, a certificate or domain name about to expire, a failed backup, security updates. Each comes with a plain explanation, a button to the right page and a guide.
* **Domain Health.** Checks one domain, or all of them, as visitors and mail servers see it: the name, the website, the certificate, MX, SPF, DKIM, DMARC, reverse DNS and the backup. Each problem comes with the steps to put it right, and the DNS record to copy.
* **Warnings before risky actions.** Before something is deleted, stopped or changed in a way that could lock you out, the panel says what is lost, what stays, whether there is a recent backup and how to put it right. The most serious ones ask you to type the name first.
* **Back to the top.** A round button takes you back up on long pages.
* **Help beside each field.** A small "?" after the name of a field says what it is for and what to put there, without leaving the form.
* **Help for every page.** The question mark in the top bar, or the `?` key, explains the page you are on and its fields. The Help Center holds step-by-step guides and, for every module, common jobs in numbered steps, the words explained and what to do when something goes wrong, together with all of Webmin's own help and one search. The guides are in English; Webmin's own help is in your language where it has been translated.
* **Help from your own modules.** Do you write Webmin modules? Put a `help/guide.txt` in your module, and its pages get the same help. The format is described at the top of [`help-lib.pl`](extensions/help/help-lib.pl).
* **App layout.** Top bar, breadcrumbs, and an icon for every module in the menu.
* **Light and dark**, each in 12 colors. Switch with the button in the top bar, or let it follow your system.
* **Dates and times that are easy to set.** Cron schedules become a planner that you click or drag across, with the result in plain words. Dates open a calendar, and *System Time* has a calendar and a clock. Webmin's own fields still hold the values, so saving works as before.
* **Tables that fit.** Wide tables tighten and wrap to the page instead of scrolling sideways, and become cards on phones.
* **A new AWStats report.** If you use Virtualmin's *AWStats Reporting* plugin, its reports open in a modern page: key numbers against the month before, charts, a world map, pages, sources and problems, with search and CSV downloads. It comes with the theme, reads the data AWStats already has, and changes nothing in the plugin. The classic report is one click away.
* **Two switches.** *Modern look* and *Animations* are in the theme options. With *Modern look* off you get the original Authentic Theme layout.

Animations stop by themselves for people whose system asks for reduced motion, and the new look is not used in high contrast mode.

## Requirements

Webmin 2.690 or later, or Usermin 2.590 or later. A browser from 2024 or later is recommended.

## Install

1. Download [`meridian.wbt.gz`](https://github.com/ozhelipal-mss/meridian/raw/main/dist/meridian.wbt.gz). Do not unpack it. (It is also in the [`dist`](dist) folder.)
2. In Webmin, go to **Webmin → Webmin Configuration → Webmin Themes → Install theme** and upload the file.
3. On the **Change theme** tab, choose **Meridian**.

Meridian installs beside Authentic Theme in its own folder, so Webmin upgrades do not overwrite it and you can switch back at any time. It starts with default settings and does not read the ones you saved in Authentic Theme.

To update, press `Ctrl+K` and open **Meridian Updates**: it shows what changed and installs the new version with one click. The dashboard also tells you when there is one. Nothing is installed without your click, and one click goes back to the version before. Versions before 26.90-15 cannot do this yet, so install the newer file once in the way described above. If Usermin uses Meridian too, install the file there as well.

Every release is signed. The panel only installs what is signed with the key in [`extensions/update/keys`](extensions/update/keys), complete, and newer than what it has. Once a day, when the dashboard is opened, it asks GitHub for [`dist/release.txt`](dist/release.txt); nothing about your server is sent, and it can be switched off.

## Building

The new look is in `unauthenticated/css/modern*.src.css` and `unauthenticated/js/modern.src.js`. The AWStats report is in `awstats.src.css`, `awstats.src.js` and `extensions/awstats`. After changing them:

```bash
cd tools
npm install
npm run build -- /path/to/webmin
npm run pack
perl release.pl /path/to/private-key.pem
```

The last line signs the release. Without it, no panel offers the new version. The private key is not in this repository; in a copy of your own, put your own public key in `extensions/update/keys` and change the address in `extensions/update/update-lib.pl`.

The path is a Webmin source checkout, used to list its modules and icons. `tools/world.js` makes the dots of the AWStats map, which are kept in `awstats.src.js`.

## Credits

Meridian exists because of Authentic Theme. Thank you to **Ilia Rostovtsev**, its lead developer, to **Jamie Cameron** and **Joe Cooper**, and to all the translators. Everyone is named in **[CREDITS.md](CREDITS.md)**.

To support the original developers, see [Authentic Theme's donation page](https://github.com/webmin/authentic-theme#donate).

Meridian is an independent project. It is not affiliated with or endorsed by the Authentic Theme or Webmin projects, so please report problems with Meridian [here](https://github.com/ozhelipal-mss/Meridian/issues), not to them.

## License

[MIT](LICENSE), the same as Authentic Theme. The original copyright notice is kept.
