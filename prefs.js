import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/prefs.js';

export default class LiveWallpaperPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        
        // 1. Create a Preferences Page
        const page = new Adw.PreferencesPage();
        window.add(page);

        // 2. Main Config Group
        const group = new Adw.PreferencesGroup({
            title: 'Wallpaper Configuration',
            description: 'Set up your animated wallpaper source'
        });
        page.add(group);

        // --- Wallpaper File Row ---
        const fileRow = new Adw.ActionRow({
            title: 'Wallpaper File',
            subtitle: settings.get_string('wallpaper-path') || 'No file selected'
        });
        
        const chooseBtn = new Gtk.Button({
            label: 'Choose Video/GIF...',
            valign: Gtk.Align.CENTER
        });
        
        chooseBtn.connect('clicked', () => {
            const dialog = new Gtk.FileDialog({
                title: 'Select Live Wallpaper (Video/GIF)',
                modal: true
            });

            // Filter for media types
            const filter = new Gtk.FileFilter({ name: 'Videos and GIFs' });
            filter.add_mime_type('video/mp4');
            filter.add_mime_type('video/webm');
            filter.add_mime_type('image/gif');
            filter.add_suffix('mp4');
            filter.add_suffix('webm');
            filter.add_suffix('gif');

            const listStore = new Gio.ListStore({ item_type: Gtk.FileFilter });
            listStore.append(filter);
            dialog.set_filters(listStore);

            dialog.open(window, null, (dlg, res) => {
                try {
                    const file = dlg.open_finish(res);
                    if (file) {
                        const path = file.get_path();
                        settings.set_string('wallpaper-path', path);
                        fileRow.set_subtitle(path);
                    }
                } catch (e) {
                    console.error('[Live Wallpaper] File selection failed: ' + e);
                }
            });
        });
        
        fileRow.add_suffix(chooseBtn);
        group.add(fileRow);

        // 3. Player Options Group
        const optionsGroup = new Adw.PreferencesGroup({
            title: 'Player Options',
            description: 'Fine-tune video playback parameters'
        });
        page.add(optionsGroup);

        // --- Mute Audio Row ---
        const muteRow = new Adw.SwitchRow({
            title: 'Mute Audio',
            subtitle: 'Disable audio playback from video files'
        });
        settings.bind('mute-audio', muteRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        optionsGroup.add(muteRow);

        // --- Hardware Decoding Row ---
        const hwdecRow = new Adw.ComboRow({
            title: 'Hardware Decoding',
            subtitle: 'Select hardware acceleration method for player decoding',
            model: new Gtk.StringList({
                strings: ['auto', 'no', 'vaapi', 'nvdec', 'cuda']
            })
        });
        
        // Find current setting index to select it
        let currentHwdec = settings.get_string('hwdec') || 'auto';
        let hwdecOptions = ['auto', 'no', 'vaapi', 'nvdec', 'cuda'];
        let selectedIndex = hwdecOptions.indexOf(currentHwdec);
        if (selectedIndex !== -1) {
            hwdecRow.set_selected(selectedIndex);
        }
        
        hwdecRow.connect('notify::selected', () => {
            let idx = hwdecRow.get_selected();
            if (idx >= 0 && idx < hwdecOptions.length) {
                settings.set_string('hwdec', hwdecOptions[idx]);
            }
        });
        optionsGroup.add(hwdecRow);

        // --- Custom Arguments Row ---
        const customArgsRow = new Adw.EntryRow({
            title: 'Custom mpv Arguments',
            subtitle: 'Provide additional CLI flags (e.g. --video-zoom=0.1)'
        });
        settings.bind('custom-args', customArgsRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        optionsGroup.add(customArgsRow);
    }
}
