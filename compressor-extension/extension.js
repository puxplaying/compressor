import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {Extension, gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {
    PopupMenuItem,
    PopupSeparatorMenuItem,
    PopupSwitchMenuItem,
} from 'resource:///org/gnome/shell/ui/popupMenu.js';

// the bundled sc4 script is the only way this extension touches audio
const POLL_SECONDS = 5;
const CONFIG_NAME = '50-sc4-compressor.conf';
const STATE_RE = /Kompressor:\s*(AN|AUS|unklar)/;
const NODE_RE = /id (\d+)/;
const LINKS_RE = /Verbindungen ueber den Kompressor: (\d+)/;

// async child io: communicate_utf8_finish returns (ok, stdout, stderr)
function communicate(proc) {
    return new Promise((resolve, reject) => {
        proc.communicate_utf8_async(null, null, (obj, res) => {
            try {
                const [ok, stdout, stderr] = proc.communicate_utf8_finish(res);
                if (!ok)
                    reject(new Error(stderr || _('sc4 failed')));
                else
                    resolve({code: proc.get_exit_status(), stdout, stderr});
            } catch (e) {
                reject(e);
            }
        });
    });
}

async function runSc4(script, action) {
    const proc = Gio.Subprocess.new(
        ['python3', script, action],
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
    const {code, stdout, stderr} = await communicate(proc);
    if (code !== 0) {
        const message = (stdout || '').trim() || (stderr || '').trim() ||
            `sc4 exit ${code}`;
        throw new Error(message);
    }
    return stdout ?? '';
}

function fileIcon(dirPath, name) {
    return new Gio.FileIcon({
        file: Gio.File.new_for_path(GLib.build_filenamev([dirPath, 'icons', name])),
    });
}

// what the compressor needs on this machine, checked without running anything
function checkPrerequisites() {
    const missing = [];

    const conf = GLib.build_filenamev([GLib.get_home_dir(), '.config', 'pipewire',
        'pipewire.conf.d', CONFIG_NAME]);
    if (!GLib.file_test(conf, GLib.FileTest.EXISTS))
        missing.push(_('PipeWire config missing: ~/.config/pipewire/pipewire.conf.d/%s')
            .format(CONFIG_NAME));

    const ladspa = ['/usr/lib/ladspa/sc4_1882.so', '/usr/lib64/ladspa/sc4_1882.so']
        .some(path => GLib.file_test(path, GLib.FileTest.EXISTS));
    if (!ladspa)
        missing.push(_('LADSPA plugin sc4_1882 missing, the swh-plugins package is needed'));

    if (!GLib.file_test('/usr/lib/pipewire-0.3/libpipewire-module-filter-chain.so',
        GLib.FileTest.EXISTS))
        missing.push(_('libpipewire-module-filter-chain missing, the pipewire package is needed'));

    return missing;
}

// write the bundled template when the machine has no config, never overwrite
function ensureConfig(templatePath) {
    const dir = GLib.build_filenamev([GLib.get_home_dir(), '.config', 'pipewire',
        'pipewire.conf.d']);
    const target = GLib.build_filenamev([dir, CONFIG_NAME]);
    if (GLib.file_test(target, GLib.FileTest.EXISTS))
        return null;

    if (!GLib.file_test(templatePath, GLib.FileTest.EXISTS))
        return _('Bundled template pipewire/%s is missing').format(CONFIG_NAME);

    try {
        GLib.mkdir_with_parents(dir, 0o700);
        Gio.File.new_for_path(templatePath).copy(
            Gio.File.new_for_path(target), Gio.FileCopyFlags.NONE, null, null);
    } catch (e) {
        return _('Config could not be written: %s').format(e.message);
    }
    return _('Config written, it takes effect after PipeWire restarts.');
}

const CompressorIndicator = GObject.registerClass(
class CompressorIndicator extends PanelMenu.Button {
    _init(dirPath) {
        super._init(0.0, _('Compressor'), false);

        this._script = GLib.build_filenamev([dirPath, 'sc4']);
        this._configNote = ensureConfig(
            GLib.build_filenamev([dirPath, 'pipewire', CONFIG_NAME]));

        this._iconOn = fileIcon(dirPath, 'compressor-on-symbolic.svg');
        this._iconOff = fileIcon(dirPath, 'compressor-off-symbolic.svg');
        this._iconError = fileIcon(dirPath, 'compressor-error-symbolic.svg');

        this._icon = new St.Icon({
            style_class: 'system-status-icon',
            gicon: this._iconOff,
        });
        this.add_child(this._icon);

        this._switch = new PopupSwitchMenuItem(_('Compressor'), false);
        this._switch.connect('toggled', (item, state) => {
            if (!this._syncing)
                this._apply(state);
        });
        this.menu.addMenuItem(this._switch);

        this.menu.addMenuItem(new PopupSeparatorMenuItem());

        this._info = new PopupMenuItem(_('Reading compressor state...'));
        this._info.setSensitive(false);
        this.menu.addMenuItem(this._info);

        this._preItem = new PopupMenuItem('');
        this._preItem.setSensitive(false);
        this.menu.addMenuItem(this._preItem);

        this._syncing = false;
        this._busy = false;
        this._refreshing = false;

        this.menu.connect('open-state-changed', (menu, open) => {
            if (open)
                this._refresh();
        });

        this._timerId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT, POLL_SECONDS, () => {
                this._refresh();
                return GLib.SOURCE_CONTINUE;
            });

        this.connect('destroy', () => {
            if (this._timerId !== 0)
                GLib.Source.remove(this._timerId);
            this._timerId = 0;
        });

        this._refresh();
    }

    // write the switch state through sc4, then re-read it
    async _apply(state) {
        if (this._busy)
            return;
        this._busy = true;
        try {
            await runSc4(this._script, state ? 'on' : 'off');
        } catch (e) {
            this._showError(e.message);
        } finally {
            this._busy = false;
        }
        await this._refresh();
    }

    async _refresh() {
        if (this._refreshing)
            return;
        this._refreshing = true;

        const missing = checkPrerequisites();
        if (missing.length > 0) {
            const lines = missing.slice();
            if (this._configNote)
                lines.push(this._configNote);
            this._preItem.label.set_text(lines.join('\n'));
            this._showError(lines[0]);
            return;
        }
        this._preItem.label.set_text(_('Requirements: all present'));

        try {
            const text = await runSc4(this._script, 'status');
            const state = STATE_RE.exec(text);
            if (state === null) {
                this._showError(_('sc4 reported no compressor state'));
                return;
            }

            const on = state[1] === 'AN';
            const nodeId = (NODE_RE.exec(text) ?? [])[1] ?? '?';
            const links = (LINKS_RE.exec(text) ?? [])[1] ?? '?';

            this._icon.gicon = on ? this._iconOn : this._iconOff;
            this._switch.setSensitive(true);
            this._syncing = true;
            this._switch.setToggleState(on);
            this._syncing = false;
            this._info.label.set_text(
                _('Node %s, filter links: %s').format(nodeId, links));
            this.accessible_name = on ? _('Compressor on') : _('Compressor off');
        } catch (e) {
            this._showError(e.message);
        } finally {
            this._refreshing = false;
        }
    }

    _showError(message) {
        this._icon.gicon = this._iconError;
        this._switch.setSensitive(false);
        this._syncing = true;
        this._switch.setToggleState(false);
        this._syncing = false;
        this._info.label.set_text(message.split('\n')[0]);
        this.accessible_name = _('Compressor: error');
    }
});

export default class CompressorExtension extends Extension {
    enable() {
        this._indicator = new CompressorIndicator(this.dir.get_path());
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
