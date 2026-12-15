# compressor

GNOME Shell extension (`compressor@geggo`): a top-bar switch for the SC4 LADSPA
compressor that runs as a PipeWire filter-chain (`compressor-stereo`).

The panel icon shows the state: arrows inward = on, arrows outward = off, ring
with `!` = missing prerequisites. Clicking the icon opens a menu with an on/off
switch. State is read and changed through the `sc4` helper script bundled in the
extension directory, so no separate tooling is needed.

![Panel state icons: on, off, error](docs/icons.svg)

## Requirements

- GNOME Shell 51
- PipeWire + WirePlumber (smart-filter mode, the filter-chain config must exist)
- `swh-plugins` (LADSPA plugin `sc4_1882`), `python3`

The extension copies `compressor-extension/pipewire/50-sc4-compressor.conf` to
`~/.config/pipewire/pipewire.conf.d/` only if that file does not exist yet,
never overwriting an existing config. A newly written config needs a PipeWire
restart to take effect.

## Install (Arch)

```
makepkg -si
```

Then log out and in, and enable it:

```
gnome-extensions enable compressor@geggo
```

(GNOME Shell only sees a new extension at shell start.)

## Install from source (any GNOME)

```
cd compressor-extension
gnome-extensions pack . -f --podir=po \
  --extra-source=sc4 --extra-source=icons --extra-source=pipewire
gnome-extensions install compressor@geggo.shell-extension.zip
```

Then re-login and `gnome-extensions enable compressor@geggo`.

## Behaviour

On/off is stored in WirePlumber's `filters` metadata, which lives only for the
current session: after a reboot the compressor is off again (that is the
configured default). Loudness belongs on the device volume, not on the filter
sink.

Menu strings are English by default, German when the session locale is
`de_DE.UTF-8` (compiled catalogs ship in `locale/`).

## License

GPL-3.0-or-later, see `LICENSE`.
