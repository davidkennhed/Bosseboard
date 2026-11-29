(() => {
    const { createStorage, createPlayback, createSettingsPanel, createSoundboard, setupBackup } = window.Bosseboard;

    const globalSettingsButton = document.getElementById("globalSettingsButton");
    const globalSettings = document.getElementById("globalSettings");
    const polyMode = document.getElementById("polyMode");
    const compactMode = document.getElementById("compactMode");

    function setGlobalSettingsOpen(open) {
        globalSettings.hidden = !open;
        globalSettingsButton.setAttribute("aria-expanded", String(open));
    }

    globalSettingsButton.addEventListener("click", () => {
        setGlobalSettingsOpen(globalSettings.hidden);
    });
    document.addEventListener("click", (event) => {
        if (!document.getElementById("globalSettingsContainer").contains(event.target)) {
            setGlobalSettingsOpen(false);
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !globalSettings.hidden) {
            setGlobalSettingsOpen(false);
            globalSettingsButton.focus();
        }
    });
    document.getElementById("playbackMode").addEventListener("change", () => {
        if (!polyMode.checked) {
            const keep = playback.playingSounds.has(playback.activeSound)
                ? playback.activeSound : [...playback.playingSounds].at(-1);
            playback.stopOtherSounds(keep);
        }
    });
    document.getElementById("viewMode").addEventListener("change", () => {
        document.getElementById("soundboard").classList.toggle("compact", compactMode.checked);
    });

    function showError(message) {
        const notification = document.createElement("div");
        notification.className = "error-notification";
        notification.setAttribute("role", "alert");
        const text = document.createElement("span");
        text.textContent = message;
        const close = document.createElement("button");
        close.type = "button";
        close.setAttribute("aria-label", "Dismiss error");
        close.textContent = "×";
        notification.append(text, close);
        document.getElementById("errorNotifications").appendChild(notification);
        const timer = setTimeout(() => notification.remove(), 3000);
        close.addEventListener("click", () => {
            clearTimeout(timer);
            notification.remove();
        });
    }

    // Spacebar always toggles the current sound, no matter what's focused.
    document.addEventListener("keydown", (event) => {
        if (event.code !== "Space") return;

        // Don't hijack space while typing a name or in a text field
        const t = event.target;
        if (globalSettings.contains(t) || t === globalSettingsButton || t.classList.contains("sound-editor")) return;
        if (t.isContentEditable || t.tagName === "TEXTAREA" ||
            (t.tagName === "INPUT" && t.type !== "range")) return;

        event.preventDefault();   // stop page scroll + activating whatever button is focused
        playback.togglePlayPause(playback.activeSound);
    });

    const storage = createStorage(showError);
    let settings;
    let soundboard;
    const playback = createPlayback({ showError, getSettings: () => settings });
    settings = createSettingsPanel({ playback, storage, showError, getSoundboard: () => soundboard });
    soundboard = createSoundboard({ playback, storage, showError, getSettings: () => settings });
    setupBackup({ storage, showError });
    storage.open(soundboard.loadSounds);
})();
