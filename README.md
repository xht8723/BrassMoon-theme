# BrassMoon-theme

BrassMoon brings the same lunar instrument design to GRUB, Plymouth, LightDM and the Xfce desktop. The gold lines on the wallpaper trace real elevation contours around the central peak of Tycho Crater. That same peak becomes the target on the sign-in screen. The theme was built on a Surface Pro 3 running Arch Linux. Look for **Apogee** in theme pickers.

[Showcase](#showcase) · [Install the desktop](#install-the-desktop) · [Choose components](#choose-components) · [Boot, login and lock screen](#boot-login-and-lock-screen) · [Customize the artwork](#customize-the-artwork) · [License](#license)

## Showcase

[![Animated excerpts of the orbital boot menu, lunar splash, LightDM sign-in and Tycho desktop. Select to open the full video.](docs/showcase/brassmoon-preview.gif)](docs/showcase/brassmoon-tour.mp4)

**[Watch the 20-second tour (MP4)](docs/showcase/brassmoon-tour.mp4)** · 1080 × 720 · silent. The chapters start at **0:00** for GRUB, **0:03** for Plymouth, **0:08** for LightDM and **0:14** for the desktop.

| GRUB boot menu | Plymouth boot splash |
| --- | --- |
| [![The gold orbital countdown beside Arch Linux, Arch Linux LTS and UEFI Settings](docs/showcase/grub.webp)](docs/showcase/grub.webp) | [![A crescent moon with an orbiting marker, phase scale and progress bar](docs/showcase/plymouth.webp)](docs/showcase/plymouth.webp) |
| The countdown arc recedes around the moon. A brass arrow marks the selected boot entry. | The moon changes phase as the satellite travels along its orbit. The progress bar advances independently. |

| LightDM sign-in | Xfce desktop |
| --- | --- |
| [![Contour map with the account and password panel above the Tycho Central Peak reticle](docs/showcase/greeter.webp)](docs/showcase/greeter.webp) | [![The Xfce desktop with its telemetry rings at upper left, top panel and icon dock](docs/showcase/desktop.webp)](docs/showcase/desktop.webp) |
| The opening scan finds the summit and unfolds the login panel above it. The matching Xfce locker shares the terrain movie. | The wallpaper keeps the pulse and moving reticle. The telemetry rings leave the center of the map clear. |

The boot scenes were rendered from the packaged GRUB graphics and Plymouth sprites with sample boot progress. The sign-in preview uses a sample account. The desktop shows the packaged Xfce panels and telemetry widget with example readings.

### Full-length animations

Both originals run at **2160 × 1440 and 30 fps**. The 32-second desktop loop contains the wallpaper by itself. The 28.8-second greeter movie contains the scan and terrain underneath the live sign-in controls.

[Desktop wallpaper (MP4)](wallpaper/apogee-tycho.mp4) · [Wallpaper still](docs/tycho-wallpaper.webp) · [Greeter and locker background (WebM)](greeter/apogee/assets/terrain/tycho-30.webm)

To change the contours, colors or timing, edit one of the standalone SVGs and export it to PNG, MP4 or WebM. You can also open the original Tycho site locally to explore the interactive design. [Wallpaper SVG](artwork/video/wallpaper.svg) · [Greeter SVG](artwork/video/greeter.svg) · [Conversion guide](artwork/video/README.md) · [Original Tycho site](artwork/tycho-site/index.html)

## Install the desktop

The reference machine is a Surface Pro 3 with 4 GB RAM, Intel HD Graphics 4400 and a 2160 × 1440 landscape display. The packaged desktop integrations target **Arch x86_64, Xfce 4.20 and X11**. The GTK theme, icons, input skins and video can also be used individually wherever their formats are supported. The Xfce wallpaper adapter, click-through widget and native locker require X11. Check your desktop session with `echo "$XDG_SESSION_TYPE"` if you plan to use those components.

1. Clone the repository from GitHub’s **Code** menu or extract the source archive. Open a terminal in the directory containing the top-level `PKGBUILD`. Install Arch’s build tools if needed.

   ```sh
   sudo pacman -S --needed base-devel
   ```

2. Run the build as your ordinary user. The root recipe builds twelve local packages, including the optional compiled X11 helpers. `-s` lets makepkg ask pacman for missing build dependencies. The matching locker has a separate recipe.

   ```sh
   makepkg -s
   makepkg --packagelist
   ```

3. Start with the desktop and icons. These filenames match version 0.1.0 and the default Arch package format. If you set a custom package destination or compression format, use the paths printed above. On an existing manual Apogee installation, check any conflicting path with `pacman -Qo /path/to/file` before replacing it.

   ```sh
   sudo pacman -U ./brassmoon-desktop-0.1.0-1-any.pkg.tar.zst \
                  ./brassmoon-icons-0.1.0-1-any.pkg.tar.zst
   ```

4. Open **Settings → Appearance**. Select **Apogee** under both **Style** and **Icons**. Then open **Window Manager → Style** and select **Apogee** for the window frames. The reference desktop uses JetBrainsMono Nerd Font 10 for applications and the bold face for window titles. The GTK theme inherits from adw-gtk3-dark and the icon theme falls back to Papirus Dark and hicolor.

This gives an existing desktop the themed controls, icons, window frames and application menu. To reproduce the panel geometry too, use the optional preset. It contains the **44 px top panel**, **70 px dock** and their launchers. Back up the current panel configuration before importing it. [Panel setup and backup locations](docs/DESKTOP.md#gtk-icons-and-panels)

| Xfce Settings Manager | Application icons |
| --- | --- |
| [![Settings Manager with the graphite GTK controls, brass focus outline and matching Xfwm title bar](docs/showcase/settings.webp)](docs/showcase/settings.webp) | [![A selection of the BrassMoon graphite and brass application icons](icons/Apogee/preview.png)](icons/Apogee/preview.png) |

## Choose components

Use `pacman -U` with the package files you want. If a component depends on another local BrassMoon package, pass both paths in the same command. Optional user presets are installed in `/usr/share/brassmoon/presets/`.

| Package | What it provides | Where to enable it |
| --- | --- | --- |
| `brassmoon-artwork` | Editable SVGs, original Tycho artwork and video conversion tools | Open the sources in `/usr/share/brassmoon/artwork/` |
| `brassmoon-desktop` | GTK 3/4 controls, Xfwm frames, panel and application-menu styles | Xfce Appearance and Window Manager |
| `brassmoon-icons` | Scalable, symbolic and raster icons for applications, panels, tray and power actions | Xfce Appearance → Icons |
| `brassmoon-wallpaper` | The desktop MP4 at `/usr/share/backgrounds/brassmoon/apogee-tycho.mp4` | A video wallpaper player of your choice |
| `brassmoon-wallpaper-x11` | Xfce desktop integration for the MP4, with clickable shortcuts and playback pause on lock/display sleep | Xfce session desktop client and wallpaper autostart |
| `brassmoon-telemetry` | Click-through GTK/Cairo widget for CPU, memory, root filesystem usage, battery and temperature | Telemetry autostart |
| `brassmoon-fcitx5` | Candidate window, language-switch popup and optional EN / 拼 tray artwork | Fcitx 5 Classic User Interface |
| `brassmoon-onboard` | Compact touch keyboard, key artwork, move handle and optional tray launcher | Onboard Preferences |
| `brassmoon-grub` | Beveled boot menu, selection arrow and lunar countdown | GRUB theme selection |
| `brassmoon-plymouth` | Sprite-based lunar boot animation with an independent progress bar | Plymouth theme selection and initramfs rebuild |
| `brassmoon-greeter` | LightDM sign-in scene with account recall and touch keyboard | LightDM WebKit2 greeter |
| `apogee-session` | Matching native Xfce locker and the power menu for the greeter and locker | Separate Arch build and session selector |
| `brassmoon-power` | Extra Lock action in the desktop power menu and optional idle/display-off lock helper | Per-user Xfce startup configuration |

### Wallpaper and telemetry

For the reference desktop, install the video, X11 integration and widget together. The player needs Xfwm compositing and a working mpv X11/EGL output. It requests VA-API decoding. The standalone MP4 is also useful on a machine with its own wallpaper player.

```sh
sudo pacman -U ./brassmoon-wallpaper-0.1.0-1-any.pkg.tar.zst \
               ./brassmoon-wallpaper-x11-0.1.0-1-x86_64.pkg.tar.zst \
               ./brassmoon-telemetry-0.1.0-1-any.pkg.tar.zst
```

Set the Xfce backdrop to **solid black** for each workspace. The video player waits for xfdesktop and a presented frame before revealing the animation. Xfce continues to own the shortcuts and their mouse input. Enable the desktop client and autostart entries as the user who runs the graphical session. The same guide gives the command to restore the stock desktop. [Wallpaper and telemetry setup](docs/DESKTOP.md#animated-wallpaper-and-telemetry)

The widget draws live readings over a cached overlay. It updates once per second while active and uses a 40% dark backing to keep the map visible. Its reference position is (64, 64) and its size is 567 × 420 px. Battery and temperature readings depend on the hardware sensors exposed by the kernel.

### Keyboard, input method and power controls

**Onboard.** Select **Apogee Compact** for the layout and **Apogee** for the theme in Onboard Preferences. On the Surface, the keyboard fills the bottom 40% of the display. Adjust the geometry for your screen and enable **Start minimized** to keep the keyboard in the tray at sign-in. [Onboard setup](docs/DESKTOP.md#onboard)

[![Onboard’s graphite landscape keyboard with brass accents, a move handle and an Apogee modifier key](docs/showcase/onboard.webp)](docs/showcase/onboard.webp)

**Fcitx 5.** In **Classic User Interface**, select **apogee** for both light and dark themes. The first Pinyin candidate is highlighted in brass. Here, typing `yueliang` offers 月亮 (“moon”). The Fcitx wrapper supplies the matching tray artwork. [Fcitx setup](docs/DESKTOP.md#fcitx-5)

[![Fcitx Pinyin candidate window below a text field, with 月亮 selected](docs/showcase/fcitx5.webp)](docs/showcase/fcitx5.webp)

The optional desktop power-menu extension adds a **Lock** action. A separate helper locks the session after 20 minutes idle or when the display enters the **Off** state. Xfce Power Manager controls dimming, display sleep and system suspend. Enable these integrations independently to suit your own idle policy. [Power menu and the reference battery/AC settings](docs/DESKTOP.md#optional-desktop-power-controls)

## Boot, login and lock screen

These components affect different stages. Save the current theme and greeter selections first so you can restore them from a local console. [Activation and rollback guide](docs/BOOT-AND-LOGIN.md)

| Stage | How it works | First setup |
| --- | --- | --- |
| GRUB | The bootloader draws a five-step arc, countdown digits and menu rows from PNGs. | On a new machine, start with `theme-native-labels.txt` so its actual entry names remain readable. The Surface’s `theme.txt` uses image labels keyed to three custom menu classes. Keep the target’s own boot entries and Secure Boot signing procedure. |
| Plymouth | The script positions orbital sprites, switches small lunar phase images and advances the progress fill from boot progress. | Select `apogee` and rebuild the boot image using the host’s existing initramfs or UKI procedure. |
| LightDM | The contour animation is baked into the WebM. The credential fields, panel rails and main marker remain live. A remembered account puts focus on the password field. | Select the LightDM WebKit2 greeter and set its `webkit_theme` to `apogee`. |
| Xfce lock screen | A native PAM dialog unlocks the existing session while sharing the greeter’s visual assets. The session package also connects on-screen and physical power controls to the menu. | Install the greeter assets first, then build the pinned Xfce screensaver integration from `lockscreen/arch/`. |

For the matching locker, install the WebKit2 greeter engine and follow the guide’s LightDM seat configuration first. From the repository root, install the artwork and build the separate package.

```sh
sudo pacman -U ./brassmoon-greeter-0.1.0-1-any.pkg.tar.zst
(cd lockscreen/arch && makepkg -si)
apogee-session-theme enable
```

Run the selector as the desktop user. Apply it at a planned sign-in and LightDM restart or reboot. Test a local login, lock/unlock and power-menu cancellation. Use `apogee-session-theme restore` before removing the session package. [Selector requirements and recovery](docs/BOOT-AND-LOGIN.md#matched-lock-screen-and-greeter-power-menu)

## Customize the artwork

| To change | Start here |
| --- | --- |
| GTK colors, buttons, window borders or panel styles | [Theme and assets](desktop/Apogee/) and [shared GTK palette](desktop/Apogee/palette.css) |
| An application or tray icon | [Scalable and symbolic icon sources](icons/Apogee/). Preserve relative aliases when copying the icon tree. |
| Widget position, live labels or sensor readings | [Widget geometry and drawing](telemetry/apogee-telemetry/widget.py) and [sensor readers](telemetry/apogee-telemetry/readings.py) |
| Boot animation or menu layout | [Plymouth script and sprites](plymouth/apogee/) and [GRUB theme files](grub/apogee-arc/) |
| Live greeter UI or lock controls | [Greeter source](greeter/apogee/) and [editable locker overlay](lockscreen/source/). After editing the locker, run `lockscreen/refresh-overlay` before rebuilding its package. |
| Desktop wallpaper or greeter background video | [Editable scenes and conversion instructions](artwork/video/README.md). To reproduce the production greeter drawing passes, use the [native greeter bake](artwork/video/greeter-bake/). |
| Terrain data and the interactive design before video rendering | [Original SVG-generating site and instructions](artwork/tycho-site/README.md). |

| Background | Surface | Borders | Accent | Active |
| --- | --- | --- | --- | --- |
| `#000000` | `#141414` | `#343434` | `#B99A59` | `#E7CB90` |

## Troubleshooting and removal

| Symptom | What to check |
| --- | --- |
| Controls changed, but title bars or icons look familiar | GTK style, Xfwm theme and icon theme have separate selectors. Check all three. |
| Wallpaper is black after sign-in | First play the installed MP4 directly with mpv. If it plays, check X11, Xfwm compositing, the xfdesktop wrapper and the wallpaper autostart entry. A saved Xfce session can override the failsafe desktop client. |
| Terrain or telemetry sits too close to an edge | The artwork was composed at 3:2. Check the player’s crop and the widget’s fixed coordinates on the target monitor. |
| The locker still shows the stock dialog | Verify that the greeter artwork is installed, the selector completed and a fresh Xfce sign-in has run the new locker. |
| Custom GRUB rows are hard to read | Select the native-label variant and check that the firmware supports the chosen graphics mode. |

To remove a component, first select its replacement in the same settings tool. Restore any per-user autostart, panel, D-Bus or session entries you installed, then remove the selected package with `sudo pacman -R package-name`. For GRUB and Plymouth, restore the old theme selection and regenerate the relevant boot files. [Desktop rollback details](docs/DESKTOP.md) · [Boot and login rollback details](docs/BOOT-AND-LOGIN.md)

## Package a release

The root recipe reads assets directly from the checkout. Keep the directory structure and symbolic icon aliases intact when sharing the source. To create a source archive of a committed revision, run these commands from the repository root. The prefix gives the extracted files their own directory. The checksum lets recipients verify the download.

```sh
mkdir -p dist
git archive --format=tar.gz --prefix=BrassMoon-theme-0.1.0/ \
    --output=dist/BrassMoon-theme-0.1.0-source.tar.gz HEAD
(cd dist && sha256sum BrassMoon-theme-0.1.0-source.tar.gz > SHA256SUMS)
```

For binary releases, build from the same revision in a clean Arch build environment and publish the selected package files alongside the corresponding source. The session package also requires its pinned upstream Xfce source, identified by URL and SHA-256 in the recipe. Keep source archives, built packages and checksum files under `dist/` or attach them to the release.

## License

Original BrassMoon code, documentation and artwork are available under Apache License 2.0. The bundled fonts, upstream-derived components and underlying terrain data have their own notices and attribution. [License](LICENSE) · [Credits and component terms](CREDITS.md)
