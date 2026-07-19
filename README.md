# Gnome Live Wallpaper Extension

A sleek, lightweight, and modern **GNOME Shell Extension** that lets you set any **GIF** or **video (MP4/WebM/MKV)** as a live desktop wallpaper.

Powered by `mpv` under the hood, it features low CPU/GPU usage, GPU acceleration, automatic window layering integration (so it sits behind your app windows and desktop icons), and full click-through (pointer pass-through) support.

## 🚀 Features

*   **GIF & Video Support**: Supports any video format compatible with `mpv` (MP4, WebM, GIF, MKV, AVI, etc.).
*   **Fully Click-Through**: Passes all clicks, drags, and scrolling events directly to your desktop icons or background.
*   **Highly Performant**: Uses `mpv`'s optimized rendering and optional hardware decoding (`hwdec`), consuming very few system resources.
*   **Sleek Libadwaita Preferences**: Native configuration interface inside the GNOME Extension settings.
*   **Optional Audio Muting**: Enable/disable sound for your video wallpapers.
*   **Multi-Monitor Ready**: Aligns automatically with the primary monitor and updates dynamically on monitor configuration changes.
*   **Custom Player Options**: Pass custom parameters straight to `mpv` (e.g., `--video-zoom`, shaders, rotation).

---

## 🛠️ Requirements

Before installing, you must ensure that `mpv` (and optionally `ffmpeg` for codec support) is installed on your Linux system.

### Ubuntu / Debian / Pop!_OS
```bash
sudo apt update
sudo apt install mpv ffmpeg
```

### Fedora
```bash
sudo dnf install mpv ffmpeg
```

### Arch Linux / Manjaro
```bash
sudo pacman -S mpv ffmpeg
```

---

## ⚙️ Installation

To install and build the extension:

1. Copy or clone the `gnome-live-wallpaper` directory to your target machine.
2. Open a terminal in the extension folder and compile/install it:
   ```bash
   make install
   ```
3. Restart GNOME Shell:
   *   **On X11**: Press `Alt + F2`, type `r`, and press `Enter` (or run `make restart`).
   *   **On Wayland**: Log out and log back into your session (this is required because Wayland does not allow in-place compositor restarts).
4. Enable the extension:
   ```bash
   make enable
   ```
   *(Alternatively, open the **Extensions** app or **Extension Manager** and toggle **Gnome Live Wallpaper** to ON).*

---

## 🔧 Configuration

Click the **Settings/Preferences** button inside the Extensions app to open the Libadwaita settings panel:

1.  **Wallpaper File**: Click **Choose Video/GIF...** to select your wallpaper file.
2.  **Mute Audio**: Turn on to ensure video wallpaper audio doesn't play.
3.  **Hardware Decoding**: Choose the acceleration method (default is `auto` for GPU decoding).
4.  **Custom mpv Arguments**: Add custom options like `--video-zoom=0.05` or custom filters.

---

## 🔍 How it Works (Under the Hood)

1.  **Subprocess Spawning**: The extension spawns `mpv` as a borderless window, loop-configured and stripped of keyboard/mouse bindings.
2.  **Window Interception**: The extension listens to GNOME's compositor (Mutter) for the creation of this specific player window.
3.  **Z-Index Reparenting**: It takes the window actor and moves it to `Main.layoutManager._backgroundGroup`. This places the video canvas directly below all application windows and desktop icons.
4.  **Input Masking**: It creates an empty `Cairo.Region` and applies it to the window via `window.set_input_region()`. Combined with `actor.reactive = false`, this completely ignores all pointer interactions, letting you click "through" the video onto your desktop.
5.  **Dynamic Resizing**: The extension monitors resolution and monitor changes, automatically resizing the wallpaper window to match the primary monitor.
