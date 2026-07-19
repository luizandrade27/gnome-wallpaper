UUID = gnome-live-wallpaper@antigravity.coder
DEST = $(HOME)/.local/share/gnome-shell/extensions/$(UUID)

.PHONY: all compile install clean uninstall enable disable restart

all: compile

compile:
	glib-compile-schemas schemas/

install: compile
	mkdir -p $(DEST)
	cp -r metadata.json extension.js prefs.js schemas/ $(DEST)/
	@echo "Extension installed to $(DEST)"
	@echo "Please restart GNOME Shell (Alt+F2, 'r' on X11, or log out/in on Wayland) and enable the extension."

uninstall:
	rm -rf $(DEST)
	@echo "Extension uninstalled."

enable:
	gnome-extensions enable $(UUID)

disable:
	gnome-extensions disable $(UUID)

restart:
	@echo "Attempting to restart GNOME Shell (X11 only)..."
	busctl --user call org.gnome.Shell /org/gnome/Shell org.gnome.Shell Eval s "global.reexec_self()"
