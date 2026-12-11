# GRUB, Plymouth, LightDM and the Xfce locker

These components have separate installation and activation steps. The asset packages place files in shared data directories. Bootloader and display-manager configuration belong to the target machine. The paths below describe an Arch installation using GRUB 2, Plymouth and LightDM. Save the previous theme selection before enabling a component.

## GRUB

Install `brassmoon-grub`. The package stages the theme in `/usr/share/grub/themes/apogee-arc`. Copy this directory to a theme location readable by the target's GRUB, commonly `/boot/grub/themes/apogee-arc`. Select the graphical terminal and the desired theme in the configuration used to generate that machine's GRUB menu.

| Theme file | Use |
| --- | --- |
| `theme-native-labels.txt` | First choice on another computer. Shows that machine's actual entry names in light text, including generated entries and submenus. |
| `theme.txt` | Exact Surface presentation. The large image labels are keyed by GRUB menu classes `apogee-arch`, `apogee-lts` and `apogee-uefi`. Ordinary native text in this variant blends into the rows. |

For example, on a conventional Arch GRUB setup set `GRUB_THEME="/boot/grub/themes/apogee-arc/theme-native-labels.txt"` in `/etc/default/grub` and rebuild the normal configuration using the machine's existing procedure. The five-step arc and digits were designed for a five-second timeout at 2160 × 1440. Check the firmware-supported graphics mode. This is a visual theme. Keep the target's own menu entries, partition identifiers and Secure Boot trust chain. For systems with an embedded or signed menu, use the owner's existing build and signing process.

To revert, restore the previous theme selection and regenerate the configuration through the same process.

## Plymouth

Install `brassmoon-plymouth`. On an existing Plymouth-enabled installation, record the current theme with `plymouth-set-default-theme`, select `apogee` with `sudo plymouth-set-default-theme apogee`, and rebuild the initramfs using the host's usual tool. Arch mkinitcpio systems commonly use `sudo mkinitcpio -P`. A UKI-based installation must also follow its existing image generation and signing procedure. Restore the previous theme and rebuild to undo the change.

The installed script, phase sprites, orbit assets, digit sheet and progress assets live together in `/usr/share/plymouth/themes/apogee`. The animation uses separate sprite layers. No video decoder is needed at boot.

## LightDM greeter

Install `brassmoon-greeter` and the LightDM WebKit2 greeter engine. The artwork lives at `/usr/share/lightdm-webkit/themes/apogee`. In `/etc/lightdm/lightdm-webkit2-greeter.conf`, set `webkit_theme = apogee` under `[greeter]`. For the WebKit greeter, select `greeter-session=lightdm-webkit2-greeter` in the effective LightDM seat configuration. Keep a record of the previous greeter and theme. Apply the change on a planned sign-out and display-manager restart or reboot.

The login design includes a touch keyboard and a power icon. The matching physical/onscreen power menu uses the optional session package below.

## Matched lock screen and greeter power menu

Install `brassmoon-greeter` first. The locker loads that copy of the scene, fonts and keyboard artwork. Its own native authentication controls and lock-specific UI are in [lockscreen/source](../lockscreen/source/). The independent Arch package pins Xfce screensaver 4.20.2 by checksum and builds an X11 native PAM locker plus the greeter power module.

```sh
cd lockscreen/arch
makepkg -si
apogee-session-theme enable
```

Run the selector as the desktop user. It requests sudo for the LightDM seat only and installs two per-user launcher selections for the locker. It expects the explicit line `greeter-session=lightdm-webkit2-greeter` in the `[Seat:*]` section of `/etc/lightdm/lightdm.conf`. If the installation uses a different greeter or drop-in structure, inspect the installed selector and the host's configuration before enabling. Activation takes effect at the next sign-in for the locker and the next LightDM start for the greeter. Verify with a login, lock/unlock and a power-menu cancellation while you have local access.

Use `apogee-session-theme restore` as the desktop user before removing the package. Restore the previous WebKit theme if the greeter assets will also be removed.

The build consumes `lockscreen/arch/apogee-overlay.tar.gz`, the same overlay used on the reference system. Its editable contents are in `lockscreen/source/`. After editing the source, run `lockscreen/refresh-overlay` from the checkout to regenerate the archive and its checksum.
