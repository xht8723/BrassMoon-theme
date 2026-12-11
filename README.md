# BrassMoon-theme

A lunar theme for Arch Linux and Xfce, from GRUB to the desktop. The wallpaper and sign-in screen use elevation data from Tycho Crater. Built for the Surface Pro 3 at 2160 × 1440.

[Showcase](#showcase) · [Installation](#install-the-desktop) · [Packages](#choose-components) · [Editable artwork](#customize-the-artwork)

## Showcase

[![Animated preview of GRUB, Plymouth, LightDM and the Xfce desktop](docs/showcase/brassmoon-preview.gif)](docs/showcase/brassmoon-tour.mp4)

[Watch the 20-second tour (MP4)](docs/showcase/brassmoon-tour.mp4) · [Desktop wallpaper (MP4, 32 s)](wallpaper/apogee-tycho.mp4) · [Greeter and locker background (WebM, 28.8 s)](greeter/apogee/assets/terrain/tycho-30.webm)

| GRUB | Plymouth |
| --- | --- |
| [![Orbital countdown and boot entries](docs/showcase/grub.webp)](docs/showcase/grub.webp) | [![Lunar splash and boot progress bar](docs/showcase/plymouth.webp)](docs/showcase/plymouth.webp) |

| LightDM | Xfce desktop |
| --- | --- |
| [![Sign-in panel above Tycho Central Peak](docs/showcase/greeter.webp)](docs/showcase/greeter.webp) | [![Desktop with telemetry, top panel and dock](docs/showcase/desktop.webp)](docs/showcase/desktop.webp) |

<details>
<summary>Settings, icons, keyboard and input method</summary>

| Settings Manager | Application icons |
| --- | --- |
| [![Themed Xfce Settings Manager](docs/showcase/settings.webp)](docs/showcase/settings.webp) | [![Application icon set](icons/Apogee/preview.png)](icons/Apogee/preview.png) |

| Onboard | Fcitx 5 |
| --- | --- |
| [![Onboard compact keyboard](docs/showcase/onboard.webp)](docs/showcase/onboard.webp) | [![Pinyin candidates with 月亮 selected](docs/showcase/fcitx5.webp)](docs/showcase/fcitx5.webp) |

</details>

## Install the desktop

The packages target **Arch Linux x86_64 and Xfce 4.20**. The wallpaper integration, telemetry widget and locker require **X11**.

1. Install the build tools and build the packages as your regular user.

   ```sh
   sudo pacman -S --needed base-devel git
   git clone https://github.com/xht8723/BrassMoon-theme.git
   cd BrassMoon-theme
   makepkg -s
   ```

2. Install the desktop theme and icons. If you use a custom package destination, find the paths with `makepkg --packagelist`.

   ```sh
   sudo pacman -U ./brassmoon-desktop-0.1.0-1-any.pkg.tar.zst \
                  ./brassmoon-icons-0.1.0-1-any.pkg.tar.zst
   ```

3. Select **Apogee** in **Appearance → Style**, **Appearance → Icons** and **Window Manager → Style**. To use the 44 px top panel and 70 px dock, back up your panel configuration and import the preset. [Panel setup](docs/DESKTOP.md#gtk-icons-and-panels)

## Choose components

Install the packages you want with `pacman -U`. Pass dependent local packages together. Presets are in `/usr/share/brassmoon/presets/`.

| Package | Contents or setup |
| --- | --- |
| `brassmoon-desktop` | GTK theme, Xfwm window frames, application menu and panel preset |
| `brassmoon-icons` | Application, panel and tray icons |
| `brassmoon-wallpaper` | Standalone 30 fps wallpaper at `/usr/share/backgrounds/brassmoon/apogee-tycho.mp4` |
| `brassmoon-wallpaper-x11` | Xfce playback with desktop shortcuts. Requires Xfwm compositing and the wallpaper package. [Setup](docs/DESKTOP.md#animated-wallpaper-and-telemetry) |
| `brassmoon-telemetry` | CPU, memory, disk, battery and temperature widget. [Autostart](docs/DESKTOP.md#animated-wallpaper-and-telemetry) |
| `brassmoon-fcitx5` | Select **apogee** for both themes in **Classic User Interface**. [Tray and input setup](docs/DESKTOP.md#fcitx-5) |
| `brassmoon-onboard` | Select the **Apogee Compact** layout and **Apogee** theme in Onboard Preferences. [Keyboard setup](docs/DESKTOP.md#onboard) |
| `brassmoon-grub` | GRUB menu and countdown. [Boot menu setup](docs/BOOT-AND-LOGIN.md#grub) |
| `brassmoon-plymouth` | Boot splash and progress bar. [Splash setup](docs/BOOT-AND-LOGIN.md#plymouth) |
| `brassmoon-greeter` | LightDM WebKit2 sign-in screen and touch keyboard. [Greeter setup](docs/BOOT-AND-LOGIN.md#lightdm-greeter) |
| `apogee-session` | Matching native Xfce locker and power menu. Build separately from `lockscreen/arch/`. [Session setup](docs/BOOT-AND-LOGIN.md#matched-lock-screen-and-greeter-power-menu) |
| `brassmoon-power` | Desktop **Lock** action and optional idle/display-off locking. [Power settings](docs/DESKTOP.md#optional-desktop-power-controls) |
| `brassmoon-artwork` | Editable SVGs, Tycho source site and video converters in `/usr/share/brassmoon/artwork/` |

### Boot, login and lock screen

Save your current theme selections before switching. On another machine, use GRUB’s `theme-native-labels.txt` to display its actual boot entries. For Plymouth, rebuild the boot image using your existing initramfs or UKI and signing procedure. Install the greeter assets before enabling the locker. [Activation and rollback](docs/BOOT-AND-LOGIN.md)

## Customize the artwork

| Component | Source |
| --- | --- |
| Wallpaper and greeter video | [Wallpaper SVG](artwork/video/wallpaper.svg) · [Greeter SVG](artwork/video/greeter.svg) · [Export to PNG, MP4 or WebM](artwork/video/README.md) |
| Original interactive scene and terrain data | [Tycho site and generators](artwork/tycho-site/README.md) |
| Desktop and icons | [GTK and Xfwm theme](desktop/Apogee/) · [Palette](desktop/Apogee/palette.css) · [Icon sources](icons/Apogee/) |
| Telemetry | [Widget layout](telemetry/apogee-telemetry/widget.py) · [Sensor readings](telemetry/apogee-telemetry/readings.py) |
| Boot | [GRUB menu](grub/apogee-arc/) · [Plymouth script and sprites](plymouth/apogee/) |
| Login and lock | [Greeter UI](greeter/apogee/) · [Locker overlay](lockscreen/source/). Run `lockscreen/refresh-overlay` after editing the locker. |

## Troubleshooting and removal

- **Black wallpaper.** Play the MP4 directly with mpv. If it plays, check Xfwm compositing, the xfdesktop wrapper and autostart. [Desktop setup and recovery](docs/DESKTOP.md#animated-wallpaper-and-telemetry)
- **Stock lock screen.** Check that the greeter assets are installed and sign in again after enabling the session theme. [Locker setup](docs/BOOT-AND-LOGIN.md#matched-lock-screen-and-greeter-power-menu)
- **Removal.** Restore your previous desktop presets and boot selections before removing their packages. Run `apogee-session-theme restore` before removing the locker. [Desktop guide](docs/DESKTOP.md) · [Boot and login guide](docs/BOOT-AND-LOGIN.md)

## Package a release

From a committed checkout, archive the sources and icon symlinks together.

```sh
mkdir -p dist
git archive --format=tar.gz --prefix=BrassMoon-theme-0.1.0/ \
    --output=dist/BrassMoon-theme-0.1.0-source.tar.gz HEAD
(cd dist && sha256sum BrassMoon-theme-0.1.0-source.tar.gz > SHA256SUMS)
```

## License

Original BrassMoon code, documentation and artwork use Apache 2.0. Bundled fonts, upstream components and terrain data have separate terms. [License](LICENSE) · [Credits and third-party terms](CREDITS.md)
