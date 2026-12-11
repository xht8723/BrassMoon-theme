# Build from the BrassMoon checkout. Every package can be installed independently.
pkgbase=brassmoon
pkgname=(brassmoon-artwork brassmoon-desktop brassmoon-icons brassmoon-fcitx5 brassmoon-onboard
         brassmoon-wallpaper brassmoon-wallpaper-x11 brassmoon-telemetry
         brassmoon-grub brassmoon-plymouth brassmoon-greeter brassmoon-power)
pkgver=0.1.0
pkgrel=1
arch=(x86_64)
license=(Apache-2.0)
makedepends=(gcc pkgconf gtk3 libx11 libxcb libxext libxrender libxss libxtst)
options=(!debug !lto)
# Local checkout recipe. The editable assets live alongside this file.

_copy_tree() {
    install -d "$pkgdir/$2"
    cp -dR --preserve=mode,timestamps -- "$startdir/$1/." "$pkgdir/$2/"
}

_preset() {
    install -Dm644 "$startdir/$1" "$pkgdir/usr/share/brassmoon/presets/$2"
}

_notice() {
    install -Dm644 "$startdir/LICENSE" "$pkgdir/usr/share/licenses/$pkgname/LICENSE"
    install -Dm644 "$startdir/CREDITS.md" "$pkgdir/usr/share/licenses/$pkgname/CREDITS.md"
}

package_brassmoon-artwork() {
    _notice
    pkgdesc='Editable BrassMoon SVGs, original Tycho site and video conversion sources'
    arch=(any)
    license=(Apache-2.0 OFL-1.1)
    optdepends=('python: video exporters' 'chromium: standalone SVG rendering' 'ffmpeg: video encoding'
                'python-cairo: native greeter compositor' 'python-gobject: native greeter compositor'
                'webkit2gtk-4.1: original greeter drawing engine' 'librsvg: native contour rasterization'
                'xorg-server-xvfb: private X11 bake display' 'xorg-xauth: private X11 bake display')
    local dest="$pkgdir/usr/share/brassmoon/artwork"
    install -d "$dest"
    cd "$startdir/artwork"
    cp -dR --preserve=mode,timestamps --parents -- \
        grub/{build_assets.py,layout.json,preview.html,reference.png,svg} plymouth/*.svg \
        telemetry/{layout.json,preview.html,reference.png,reference.svg,transparent.svg} \
        tycho-site/{README.md,*.html,*.css,*.js,assets,data} tycho-site/scripts/*.{cjs,js,json,py,txt} \
        video/{README.md,wallpaper.svg,greeter.svg,render.py} video/greeter-bake/*.{html,css,js,py} "$dest"
    install -m644 tycho-site/assets/fonts/*-LICENSE.txt "$pkgdir/usr/share/licenses/$pkgname/"
}

package_brassmoon-desktop() {
    _notice
    pkgdesc='BrassMoon GTK, Xfwm, applications menu and Xfce panel styling'
    arch=(any)
    license=(Apache-2.0 GPL-2.0-or-later)
    depends=(adw-gtk-theme)
    optdepends=('xfwm4: window frames' 'xfce4-panel: panel layout' 'brassmoon-icons: matching icons'
                'xfce4-pulseaudio-plugin: volume control in the panel preset' 'ttf-jetbrains-mono-nerd: original desktop typography')
    _copy_tree desktop/Apogee usr/share/themes/Apogee
    _copy_tree desktop/panel usr/share/brassmoon/presets/panel
    install -m644 "$startdir/licenses/GPL-2.0-or-later.txt" "$pkgdir/usr/share/licenses/$pkgname/"
}

package_brassmoon-icons() {
    _notice
    pkgdesc='BrassMoon graphite and brass desktop and symbolic icons'
    arch=(any)
    depends=(papirus-icon-theme hicolor-icon-theme)
    _copy_tree icons/Apogee usr/share/icons/Apogee
}

package_brassmoon-fcitx5() {
    _notice
    pkgdesc='BrassMoon Fcitx 5 Classic UI, candidate and language switch indicators'
    arch=(any)
    license=(Apache-2.0 LGPL-2.1-or-later)
    depends=(fcitx5)
    optdepends=('noto-fonts-cjk: CJK labels' 'brassmoon-icons: matching desktop icons')
    _copy_tree fcitx5/apogee usr/share/fcitx5/themes/apogee
    install -m644 "$startdir/licenses/LGPL-2.1-or-later.txt" "$pkgdir/usr/share/licenses/$pkgname/"
    _preset fcitx5/presets/classicui.conf fcitx5/classicui.conf
    _preset fcitx5/integration/org.fcitx.Fcitx5.desktop fcitx5/org.fcitx.Fcitx5.desktop
    _preset fcitx5/integration/org.fcitx.Fcitx5.service fcitx5/org.fcitx.Fcitx5.service
    install -Dm755 "$startdir/fcitx5/integration/fcitx5-apogee" "$pkgdir/usr/lib/brassmoon-fcitx5/fcitx5-apogee"
}

package_brassmoon-onboard() {
    _notice
    pkgdesc='BrassMoon compact Onboard keyboard, palette and optional tray launcher'
    arch=(any)
    depends=(onboard)
    license=(GPL-3.0-or-later Apache-2.0)
    optdepends=('ttf-jetbrains-mono-nerd: original key labels' 'brassmoon-icons: matching tray icon')
    _copy_tree onboard/assets usr/share/onboard
    install -Dm755 "$startdir/onboard/integration/onboard" "$pkgdir/usr/lib/brassmoon-onboard/onboard"
    for file in org.onboard.Onboard.service apogee-onboard-tray.desktop onboard.desktop; do
        _preset "onboard/integration/$file" "onboard/$file"
    done
    install -Dm644 "$startdir/licenses/GPL-3.0-or-later.txt" "$pkgdir/usr/share/licenses/$pkgname/GPL"
}

package_brassmoon-wallpaper() {
    _notice
    pkgdesc='BrassMoon Tycho contour video wallpaper'
    arch=(any)
    install -Dm644 "$startdir/wallpaper/apogee-tycho.mp4" "$pkgdir/usr/share/backgrounds/brassmoon/apogee-tycho.mp4"
}

package_brassmoon-wallpaper-x11() {
    _notice
    pkgdesc='BrassMoon optional Xfce X11 wallpaper player and desktop icon adapter'
    depends=(brassmoon-wallpaper xfdesktop xfwm4 mpv xorg-xprop python-gobject libxcb gtk3 libxrender libxext)
    license=(Apache-2.0 LicenseRef-xwinwrap)
    local helper="$pkgdir/usr/lib/brassmoon-wallpaper"
    local src="$startdir/wallpaper/xfce-x11"
    install -d "$helper"
    cc $CFLAGS $LDFLAGS -shared -fPIC "$src/libexec/dpms.c" -o "$helper/dpms.so" $(pkg-config --cflags --libs xcb xcb-dpms xcb-screensaver)
    cc $CFLAGS $LDFLAGS -shared -fPIC "$src/libexec/xfdesktop-icons.c" -o "$helper/xfdesktop-icons.so" $(pkg-config --cflags --libs gtk+-3.0 gdk-x11-3.0 x11) -ldl
    cc $CFLAGS $LDFLAGS "$src/libexec/xwinwrap-underlay.c" -o "$helper/xwinwrap-underlay" -lX11 -lXext -lXrender
    install -m755 "$src/libexec/xfdesktop" "$helper/"
    install -m644 "$src/libexec/visibility.py" "$helper/"
    install -Dm755 "$src/bin/apogee-wallpaper" "$pkgdir/usr/bin/apogee-wallpaper"
    _preset wallpaper/xfce-x11/apogee-wallpaper.desktop wallpaper/apogee-wallpaper.desktop
    install -Dm644 "$startdir/licenses/xwinwrap.txt" "$pkgdir/usr/share/licenses/$pkgname/xwinwrap"
}

package_brassmoon-telemetry() {
    _notice
    pkgdesc='BrassMoon click-through GTK/Cairo desktop telemetry for X11'
    arch=(any)
    depends=(gtk3 python-cairo python-gobject util-linux)
    optdepends=('ttf-jetbrains-mono-nerd: original label typography')
    _copy_tree telemetry/apogee-telemetry usr/lib/brassmoon-telemetry
    _preset telemetry/apogee-telemetry.desktop telemetry/apogee-telemetry.desktop
}

package_brassmoon-grub() {
    _notice
    pkgdesc='BrassMoon GRUB graphical menu artwork with lunar countdown'
    arch=(any)
    optdepends=('grub: use the graphical theme')
    # Stage on the root filesystem so installing the package never writes to /boot.
    _copy_tree grub/apogee-arc usr/share/grub/themes/apogee-arc
}

package_brassmoon-plymouth() {
    _notice
    pkgdesc='BrassMoon lunar Plymouth splash with native sprites and progress bar'
    arch=(any)
    depends=(plymouth)
    _copy_tree plymouth/apogee usr/share/plymouth/themes/apogee
}

package_brassmoon-greeter() {
    _notice
    pkgdesc='BrassMoon Tycho LightDM WebKit greeter, touch keyboard and 30 fps video'
    arch=(any)
    optdepends=('lightdm-webkit2-greeter: LightDM WebKit theme engine')
    license=(Apache-2.0 OFL-1.1)
    _copy_tree greeter/apogee usr/share/lightdm-webkit/themes/apogee
    install -d "$pkgdir/usr/share/licenses/$pkgname"
    install -m644 "$startdir"/greeter/apogee/assets/fonts/*-LICENSE.txt "$pkgdir/usr/share/licenses/$pkgname/"
}

package_brassmoon-power() {
    _notice
    pkgdesc='BrassMoon optional Xfce X11 power-menu lock button and idle lock helper'
    depends=(xfce4-session xfce4-screensaver gtk3 libxss libxtst)
    local out="$pkgdir/usr/lib/brassmoon-power"
    install -d "$out"
    cc $CFLAGS $LDFLAGS -fPIC -shared "$startdir/extras/power-menu/power-menu.c" -o "$out/power-menu.so" $(pkg-config --cflags --libs gtk+-3.0 gmodule-2.0)
    cc $CFLAGS $LDFLAGS "$startdir/extras/display-lock/display-lock.c" -o "$out/display-lock" $(pkg-config --cflags --libs gio-2.0 x11 xext xscrnsaver xtst)
    install -m755 "$startdir/extras/power-menu/xfce4-session" "$out/"
    _preset extras/power-menu/xinitrc power/xinitrc
    _preset extras/display-lock/apogee-display-lock.desktop power/apogee-display-lock.desktop
}
