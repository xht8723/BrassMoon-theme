# Desktop components

Install the desired packages from the root build with `pacman -U`. When a component depends on another BrassMoon package, pass both files to the same command. Optional session presets are installed under `/usr/share/brassmoon/presets`. Apply them as the target desktop user. Save existing files and setting values before selecting a preset. To undo a preset, restore those selections before removing its package.

## GTK, icons and panels

Select **Apogee** in the GTK, icon and Xfwm theme pickers. On the reference display, the application font is **JetBrainsMono Nerd Font 10**, the title font is **JetBrainsMono Nerd Font Bold 10**, title alignment is left, the button layout is `O|SHMC` and font DPI is 112. The GTK styles import the system **adw-gtk3-dark** base. Panel and application menu styling are part of the GTK theme.

The optional panel preset includes the dock launchers and the Xfce PulseAudio plugin. Its Discord shortcut requires Discord and can be removed in panel preferences. For a fresh Xfce account, sign out, then copy the preset from a console logged in as that user while their graphical session is stopped. On an existing account, back up the channel XML and the launcher directory first.

```sh
preset=/usr/share/brassmoon/presets/panel
config=${XDG_CONFIG_HOME:-"$HOME/.config"}/xfce4
install -Dm644 "$preset/xfce4-panel.xml" "$config/xfconf/xfce-perchannel-xml/xfce4-panel.xml"
mkdir -p "$config/panel"
cp -R "$preset"/launcher-* "$config/panel/"
```

The top panel is 44 px and the dock is 70 px. Adjust positions in Panel Preferences on a different display.

## Animated wallpaper and telemetry

The portable video is `/usr/share/backgrounds/brassmoon/apogee-tycho.mp4`. A video wallpaper player can use it directly. The optional `brassmoon-wallpaper-x11` player specifically integrates with Xfce 4.20 on X11, a compositing Xfwm and mpv’s X11/EGL output. It requests VA-API decoding and inherits the graphics driver environment. Intel Haswell systems can select the installed i965 VA-API driver if autodetection fails.

For the integrated player, enable **Window Manager Tweaks → Compositor**. In **Desktop Settings → Background**, select a solid black color and image style **None** for the target monitor and workspaces. This supplies the fallback during transitions. Check the failsafe desktop client before selecting the adapter. Use this setting when client 4 belongs to xfdesktop. A saved session that specifies a different desktop command can take precedence. Select an empty session for the first launch.

```sh
xfconf-query -c xfce4-session -p /sessions/Failsafe/Client4_Command
xfconf-query -c xfce4-session -p /sessions/Failsafe/Client4_Command -n -a -t string -s /usr/lib/brassmoon-wallpaper/xfdesktop
config=${XDG_CONFIG_HOME:-"$HOME/.config"}
install -Dm644 /usr/share/brassmoon/presets/wallpaper/apogee-wallpaper.desktop "$config/autostart/apogee-wallpaper.desktop"
```

Sign out and back in. The launcher waits for xfdesktop and a presented video frame before enabling the transparent backdrop. The adapter runs only in xfdesktop. Desktop shortcuts remain managed by Xfce. To restore the stock desktop, remove the wallpaper autostart file and restore the previous desktop client. If the original setting was inherited, reset the override with `xfconf-query -c xfce4-session -p /sessions/Failsafe/Client4_Command -r`, then sign in again.

For the separate desktop instrument, install `brassmoon-telemetry` and copy its autostart preset. Run `/usr/lib/brassmoon-telemetry/start` in the X11 session for an immediate preview. The reference layout occupies 567 × 420 px at (64, 64), with 40% dark panel opacity. Battery and temperature depend on sensors available on the host.

```sh
config=${XDG_CONFIG_HOME:-"$HOME/.config"}
install -Dm644 /usr/share/brassmoon/presets/telemetry/apogee-telemetry.desktop "$config/autostart/apogee-telemetry.desktop"
```

## Fcitx 5

In Fcitx Configuration, choose **apogee** for both the light and dark themes under **Classic User Interface**. The reference font, candidate window and accent options are in `/usr/share/brassmoon/presets/fcitx5/classicui.conf`. Merge the desired keys into the user's `fcitx5/conf/classicui.conf` with Fcitx stopped. The language-switch popup uses Fcitx’s **Show Input Method Information when switching** option. Install the input methods you intend to use separately.

For the EN / 拼 artwork, select the Apogee icon theme and use the supplied Fcitx wrapper for startup and D-Bus activation. On Xfce systems using desktop autostart, copy these as the desktop user, saving any existing overrides first. Restart the session to apply them. If another service starts Fcitx, configure that service to use the same wrapper and use only one startup mechanism.

```sh
preset=/usr/share/brassmoon/presets/fcitx5
data=${XDG_DATA_HOME:-"$HOME/.local/share"}
config=${XDG_CONFIG_HOME:-"$HOME/.config"}
install -Dm644 "$preset/org.fcitx.Fcitx5.service" "$data/dbus-1/services/org.fcitx.Fcitx5.service"
install -Dm644 "$preset/org.fcitx.Fcitx5.desktop" "$data/applications/org.fcitx.Fcitx5.desktop"
install -Dm644 "$preset/org.fcitx.Fcitx5.desktop" "$config/autostart/org.fcitx.Fcitx5.desktop"
```

## Onboard

Select **Apogee Compact** for the layout and **Apogee** for the theme in Onboard Preferences. Select Apogee's color scheme. The design uses the JetBrainsMono Nerd Font Mono key labels. The Surface landscape geometry was **2160 × 576 at (0, 864)**. For another landscape display, use its full usable width and approximately 40% of its height. Geometry is a user preference.

For the custom pointer feedback and a tray icon at sign-in, turn on **Show status icon** and **Start minimized**. The desktop shortcut opens the keyboard. The autostart entry starts the tray service. Back up any existing overrides, then copy the three presets and sign in again.

```sh
preset=/usr/share/brassmoon/presets/onboard
data=${XDG_DATA_HOME:-"$HOME/.local/share"}
config=${XDG_CONFIG_HOME:-"$HOME/.config"}
install -Dm644 "$preset/org.onboard.Onboard.service" "$data/dbus-1/services/org.onboard.Onboard.service"
install -Dm644 "$preset/onboard.desktop" "$data/applications/onboard.desktop"
install -Dm644 "$preset/apogee-onboard-tray.desktop" "$config/autostart/apogee-onboard-tray.desktop"
```

## Optional desktop power controls

The power-menu artwork is included in the icon pack. The additional `brassmoon-power` package provides two independent integrations. For the **Lock** action, merge the `PATH` setup from `/usr/share/brassmoon/presets/power/xinitrc` into the user's Xfce xinitrc before the distribution starts the session. A fresh Xfce profile can copy that file to `~/.config/xfce4/xinitrc` with mode 755. Choose **Ask** for the power button in Xfce Power Manager. The menu uses the Xfce screensaver lock service.

For the Surface-style lock timing, copy `/usr/share/brassmoon/presets/power/apogee-display-lock.desktop` to the user's autostart directory. The helper implements a 20-minute idle lock and locks at display **Off**. Configure display and system timers separately in Power Manager and enable locking on suspend. On the reference system, the screensaver animation is disabled and sleep-activation locking is enabled.

| Idle stage | Battery | AC |
| --- | --- | --- |
| 5 min | Dim | Display stays on |
| 10 min | Display sleep, wake unlocked | Display stays on |
| 20 min | Display off, wake locked | Lock with display on |
| 30 min | Suspend, wake locked | System stays awake |

Confirm the lock and suspend paths interactively after enabling them on different hardware.
