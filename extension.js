import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Cairo from 'gi://cairo';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class LiveWallpaperExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._proc = null;
        this._wallpaperWindow = null;
        this._windowCreatedId = null;
        this._monitorsChangedId = null;
        this._settingsId = null;
        this._setupTimeoutId = null;

        // 1. Check if mpv is installed
        let mpvPath = GLib.find_program_in_path('mpv');
        if (!mpvPath) {
            Main.notify('Gnome Live Wallpaper', 'mpv player is not installed. Please install it to use this extension.');
            console.error('[Live Wallpaper] mpv player not found on system path');
            return;
        }

        // 2. Monitor settings changes
        this._settingsId = this._settings.connect('changed::wallpaper-path', () => {
            this._restartWallpaper();
        });
        this._settings.connect('changed::mute-audio', () => this._restartWallpaper());
        this._settings.connect('changed::hwdec', () => this._restartWallpaper());
        this._settings.connect('changed::custom-args', () => this._restartWallpaper());

        // 3. Monitor screen/monitor changes
        this._monitorsChangedId = global.display.connect('monitors-changed', () => {
            this._resizeWallpaper();
        });

        // 4. Listen for the mpv window creation
        this._windowCreatedId = global.display.connect('window-created', (display, window) => {
            this._handleWindowCreated(window);
        });

        // 5. Start the wallpaper
        let wallpaperPath = this._settings.get_string('wallpaper-path');
        if (wallpaperPath) {
            this._startWallpaper(wallpaperPath);
        } else {
            Main.notify('Gnome Live Wallpaper', 'No wallpaper file selected. Open settings to pick a video or GIF.');
        }
    }

    disable() {
        // Clear timeout if running
        if (this._setupTimeoutId) {
            GLib.Source.remove(this._setupTimeoutId);
            this._setupTimeoutId = null;
        }

        // Disconnect settings
        if (this._settings && this._settingsId) {
            this._settings.disconnect(this._settingsId);
            this._settingsId = null;
        }

        // Disconnect display signals
        if (this._windowCreatedId) {
            global.display.disconnect(this._windowCreatedId);
            this._windowCreatedId = null;
        }
        if (this._monitorsChangedId) {
            global.display.disconnect(this._monitorsChangedId);
            this._monitorsChangedId = null;
        }

        // Stop mpv process
        this._stopWallpaper();

        this._settings = null;
        this._proc = null;
        this._wallpaperWindow = null;
    }

    _startWallpaper(path) {
        if (this._proc) {
            this._stopWallpaper();
        }

        if (!path || path.trim() === '') {
            return;
        }

        // Expand ~ to user home directory if present
        if (path.startsWith('~/')) {
            path = GLib.get_home_dir() + path.slice(1);
        }

        // Check if file exists
        if (!GLib.file_test(path, GLib.FileTest.EXISTS)) {
            Main.notify('Gnome Live Wallpaper', `File not found: ${path}`);
            console.error(`[Live Wallpaper] File does not exist: ${path}`);
            return;
        }

        let mute = this._settings.get_boolean('mute-audio');
        let hwdec = this._settings.get_string('hwdec') || 'auto';
        let customArgsStr = this._settings.get_string('custom-args') || '';

        // Base mpv command to render borderless, loop, and handle focus correctly
        let command = [
            'mpv',
            '--loop-file=inf',
            '--border=no',
            '--title=GnomeLiveWallpaperWindow',
            '--class=gnome-live-wallpaper-win',
            '--input-default-bindings=no',
            '--input-ar-delay=0',
            '--input-ar-rate=0',
            '--input-terminal=no',
            '--osc=no',
            `--hwdec=${hwdec}`
        ];

        if (mute) {
            command.push('--no-audio');
        }

        // Add custom arguments if any
        if (customArgsStr.trim() !== '') {
            let customArgs = customArgsStr.split(/\s+/);
            command = command.concat(customArgs);
        }

        command.push(path);

        console.log(`[Live Wallpaper] Spawning: ${command.join(' ')}`);

        try {
            this._proc = Gio.Subprocess.new(command, Gio.SubprocessFlags.NONE);
            
            // Watch for exit
            this._proc.wait_async(null, (proc, result) => {
                try {
                    proc.wait_finish(result);
                } catch (e) {
                    console.error('[Live Wallpaper] mpv process exited with error: ' + e);
                }
                
                // If it exited but we still expect it to run, clean references
                if (this._proc === proc) {
                    console.log('[Live Wallpaper] mpv process stopped');
                    this._proc = null;
                    this._wallpaperWindow = null;
                }
            });

            // Immediately scan existing windows to catch it in case it loads instantly
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
                this._scanExistingWindows();
                return GLib.SOURCE_REMOVE;
            });

        } catch (e) {
            Main.notify('Gnome Live Wallpaper', 'Failed to start mpv player.');
            console.error('[Live Wallpaper] Error starting mpv: ' + e);
        }
    }

    _stopWallpaper() {
        if (this._proc) {
            try {
                this._proc.force_exit();
            } catch (e) {
                // Ignore error if already dead
            }
            this._proc = null;
        }

        // Clean window actors if we reparented
        if (this._wallpaperWindow) {
            let actor = this._wallpaperWindow.get_compositor_private();
            if (actor) {
                let parent = actor.get_parent();
                if (parent === Main.layoutManager._backgroundGroup) {
                    parent.remove_child(actor);
                }
            }
            this._wallpaperWindow = null;
        }
    }

    _restartWallpaper() {
        console.log('[Live Wallpaper] Restarting wallpaper due to settings change');
        let path = this._settings.get_string('wallpaper-path');
        this._startWallpaper(path);
    }

    _scanExistingWindows() {
        let workspaceManager = global.workspace_manager;
        let numWorkspaces = workspaceManager.n_workspaces;
        for (let i = 0; i < numWorkspaces; i++) {
            let workspace = workspaceManager.get_workspace_by_index(i);
            let windows = workspace.list_windows();
            for (let w of windows) {
                this._handleWindowCreated(w);
            }
        }
    }

    _handleWindowCreated(window) {
        if (!window || this._wallpaperWindow === window) return;

        let title = window.get_title();
        let wmClass = window.get_wm_class();

        if (title === 'GnomeLiveWallpaperWindow' || wmClass === 'gnome-live-wallpaper-win') {
            console.log('[Live Wallpaper] Found wallpaper window');
            this._wallpaperWindow = window;
            this._setupWallpaperWindow(window);
        }
    }

    _setupWallpaperWindow(window) {
        let retries = 0;
        
        const trySetup = () => {
            if (!this._proc || this._wallpaperWindow !== window) {
                return GLib.SOURCE_REMOVE;
            }

            let actor = window.get_compositor_private();
            if (actor) {
                this._setupWallpaperActor(window, actor);
                return GLib.SOURCE_REMOVE;
            }

            retries++;
            if (retries > 40) { // Timeout after 2 seconds
                console.error('[Live Wallpaper] Timeout waiting for window compositor actor');
                return GLib.SOURCE_REMOVE;
            }

            return GLib.SOURCE_CONTINUE;
        };

        this._setupTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, trySetup);
    }

    _setupWallpaperActor(window, actor) {
        console.log('[Live Wallpaper] Setting up wallpaper window actor');

        // 1. Set actor non-reactive (clicks pass through inside Clutter)
        actor.reactive = false;

        // 2. Put window in lowered stack position
        window.lower();

        // 3. Pin to all workspaces
        window.stick();

        // 4. Skip window manager lists
        window.set_skip_taskbar(true);

        // 5. Apply empty input region in Mutter so clicks pass through Wayland/X11
        try {
            let emptyRegion = new Cairo.Region();
            window.set_input_region(emptyRegion);
        } catch (e) {
            console.error('[Live Wallpaper] Failed to set input region: ' + e);
        }

        // 6. Set initial size based on screen
        this._resizeWallpaper();

        // 7. Reparent the actor to backgroundGroup so it stays below app windows
        try {
            let parent = actor.get_parent();
            if (parent && parent !== Main.layoutManager._backgroundGroup) {
                parent.remove_child(actor);
                Main.layoutManager._backgroundGroup.add_child(actor);
                console.log('[Live Wallpaper] Reparented wallpaper actor to backgroundGroup');
            }
        } catch (e) {
            console.error('[Live Wallpaper] Failed to reparent window actor: ' + e);
        }
    }

    _resizeWallpaper() {
        if (!this._wallpaperWindow) return;

        let monitor = Main.layoutManager.primaryMonitor;
        console.log(`[Live Wallpaper] Resizing window to primary monitor: ${monitor.width}x${monitor.height} at ${monitor.x},${monitor.y}`);
        
        try {
            this._wallpaperWindow.move_resize_frame(true, monitor.x, monitor.y, monitor.width, monitor.height);
        } catch (e) {
            console.error('[Live Wallpaper] Failed to resize window: ' + e);
        }
    }
}
