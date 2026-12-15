# Maintainer: puxplaying <puxplaying@gmail.com>
pkgname=gnome-shell-extension-compressor
pkgver=1.0
pkgrel=1
pkgdesc="GNOME Shell extension to switch the PipeWire SC4 compressor from the top bar"
arch=('any')
url="https://github.com/puxplaying/compressor"
license=('GPL-3.0-or-later')
depends=('gnome-shell' 'pipewire' 'wireplumber' 'python3' 'swh-plugins' 'ladspa')
source=("${pkgname}-${pkgver}.tar.gz::${url}/archive/refs/tags/${pkgver}.tar.gz")
sha256sums=('2338a873a607c617a1ba15d009ae9546bc8977c7f06178578f4e00894333ad94')

package() {
  local _ext="$pkgdir/usr/share/gnome-shell/extensions/compressor@geggo"
  install -d "$_ext"
  cd "$srcdir/compressor-$pkgver/compressor-extension"
  install -m755 sc4 "$_ext/sc4"
  install -m644 extension.js metadata.json "$_ext/"
  cp -a icons locale pipewire "$_ext/"
}
