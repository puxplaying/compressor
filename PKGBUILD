# Maintainer: puxplaying <puxplaying@gmail.com>
pkgname=gnome-shell-extension-compressor
pkgver=1.0
pkgrel=1
pkgdesc="GNOME Shell extension to switch the PipeWire SC4 compressor from the top bar"
arch=('any')
url="https://github.com/puxplaying/compressor"
license=('GPL-3.0-or-later')
depends=('gnome-shell' 'pipewire' 'wireplumber' 'python3' 'swh-plugins')
source=("${pkgname}-${pkgver}.tar.gz::${url}/archive/refs/tags/${pkgver}.tar.gz")
sha256sums=('2d2fb8078de7a1f8a601f61617486b9b64f11e1cc8ad03de3a5edb5cc5e16492')

package() {
  local _ext="$pkgdir/usr/share/gnome-shell/extensions/compressor@geggo"
  install -d "$_ext"
  cd "$srcdir/compressor-$pkgver/compressor-extension"
  install -m755 sc4 "$_ext/sc4"
  install -m644 extension.js metadata.json "$_ext/"
  cp -a icons locale pipewire "$_ext/"
}
