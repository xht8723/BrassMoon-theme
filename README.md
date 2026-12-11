# BrassMoon-theme

BrassMoon is a lunar theme collection for Arch Linux and Xfce. The boot menu uses an orbital countdown, Plymouth animates a moon against black, and the login screen and desktop share contour lines drawn from elevation data around Tycho Crater. The desktop leaves the terrain visible behind brass-edged controls and a small instrument panel.

![Frame from the shipped desktop wallpaper, with Tycho’s contours, survey markers and corner marks](docs/tycho-wallpaper.webp)

**BrassMoon** is the theme collection, and **BrassMoon-theme** is its source repository. **Apogee** is the name to select in most theme pickers. Each component can be installed for the part of the system you want to theme.

[Install the desktop](#install-the-desktop) · [Choose components](#choose-components) · [Boot and login](#boot-login-and-lock-screen) · [Customize the artwork](#customize-the-artwork) · [License](#license)

## Try the artwork

From a checkout, play the actual desktop loop with `mpv --no-audio wallpaper/apogee-tycho.mp4`. Press **q** to close it. The desktop loop is 32 seconds of H.264 at 2160 × 1440 and 30 fps. The greeter uses a separate 28.8-second VP8 WebM at the same resolution and frame rate. Its baked markers line up with the live login panel. The locker reads that same WebM from the installed greeter.

For editable versions of both videos, open the [wallpaper SVG](artwork/video/wallpaper.svg) or the [greeter background SVG](artwork/video/greeter.svg). Both include the paths and textures. You can export an edited scene to PNG, MP4 or WebM, or rebuild the greeter using its original WebKit/Cairo drawing passes. [Conversion guide](artwork/video/README.md)

For an interactive look at the original design, open `artwork/tycho-site/index.html` locally in a browser. It runs offline and simulates a sign-in with a placeholder key field. The packaged greeter authenticates through LightDM.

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

![BrassMoon desktop icon designs](icons/Apogee/preview.png)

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

In **Fcitx 5 → Classic User Interface**, select **apogee** for the light and dark themes. The Fcitx-only wrapper supplies the matching tray artwork. In **Onboard Preferences**, select the **Apogee Compact** layout and **Apogee** theme. On the Surface, the keyboard fills the bottom 40% of the display. Set the geometry for your own screen and enable **Start minimized** if you want the tray at sign-in. [Fcitx setup](docs/DESKTOP.md#fcitx-5) · [Onboard setup](docs/DESKTOP.md#onboard)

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
