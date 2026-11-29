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
        const closeIcon = document.createElement("img");
        closeIcon.src = "icons/soundwave/Exit.svg";
        closeIcon.alt = "";
        closeIcon.setAttribute("aria-hidden", "true");
        close.appendChild(closeIcon);
        notification.append(text, close);
        document.getElementById("errorNotifications").appendChild(notification);
        const timer = setTimeout(() => notification.remove(), 3000);
        close.addEventListener("click", () => {
            clearTimeout(timer);
            notification.remove();
        });
    }

    const editorSwatches = [...document.querySelectorAll("#swatches .swatch")];
    const colorContext = document.createElement("canvas").getContext("2d");
    const originalColors = editorSwatches.map(swatch => {
        colorContext.fillStyle = getComputedStyle(swatch).backgroundColor;
        return colorContext.fillStyle;
    });
    const palettes = {
        Original: originalColors,
        Vibrant: ["#34343a", "#fbe65e", "#9de451", "#5addc3", "#5f75da", "#f45fc8", "#f28b54"],
        Pastel: ["#49454f", "#f4d58d", "#efa6ad", "#f5bd95", "#b2bff2", "#a5dce5", "#b9dfc2"]
    };
    const settingsKey = "bosseboard-global-settings";
    let savedSettings = {};
    try {
        const stored = localStorage.getItem(settingsKey);
        if (stored) {
            savedSettings = JSON.parse(stored);
            if (!savedSettings || typeof savedSettings !== "object" || Array.isArray(savedSettings)) {
                throw new Error("Invalid settings format");
            }
        }
    } catch (error) {
        console.error("Could not load global settings:", error);
        showError("Could not load global settings.");
        savedSettings = {};
    }

    function saveGlobalSettings() {
        try {
            localStorage.setItem(settingsKey, JSON.stringify(savedSettings));
        } catch (error) {
            console.error("Could not save global settings:", error);
            showError("Could not save global settings.");
        }
    }

    const fadeOut = document.getElementById("fadeOut");
    const fadeOutValue = document.getElementById("fadeOutValue");
    if (typeof savedSettings.fadeOut === "number" && savedSettings.fadeOut >= 0 && savedSettings.fadeOut <= 3) {
        fadeOut.value = savedSettings.fadeOut;
    }
    function updateFadeOut() {
        fadeOutValue.textContent = Number(fadeOut.value).toFixed(1) + " s";
    }
    updateFadeOut();
    fadeOut.addEventListener("input", () => {
        updateFadeOut();
        savedSettings.fadeOut = Number(fadeOut.value);
        saveGlobalSettings();
    });

    const paletteSelect = document.getElementById("paletteSelect");
    const paletteSwatches = document.getElementById("paletteSwatches");
    for (const name of Object.keys(palettes)) {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        paletteSelect.appendChild(option);
    }
    if (Object.hasOwn(palettes, savedSettings.palette)) paletteSelect.value = savedSettings.palette;
    if (!savedSettings.labels || typeof savedSettings.labels !== "object" || Array.isArray(savedSettings.labels)) {
        savedSettings.labels = {};
    }

    function updatePalette() {
        const name = paletteSelect.value;
        const labels = Array.isArray(savedSettings.labels[name]) ? savedSettings.labels[name] : [];
        paletteSwatches.replaceChildren();
        palettes[name].forEach((color, index) => {
            document.documentElement.style.setProperty(`--swatch${index}`, color);
            const row = document.createElement("div");
            row.className = "palette-row";
            const swatch = document.createElement("div");
            swatch.className = "swatch";
            swatch.style.backgroundColor = `var(--swatch${index})`;
            const hex = document.createElement("span");
            hex.className = "palette-hex";
            hex.textContent = color.toUpperCase();
            const input = document.createElement("input");
            input.className = "palette-label";
            input.type = "text";
            input.placeholder = "Category";
            input.setAttribute("aria-label", `Category for ${color}`);
            input.value = typeof labels[index] === "string" ? labels[index] : "";
            editorSwatches[index].title = input.value || color.toUpperCase();
            input.addEventListener("input", () => {
                labels[index] = input.value;
                savedSettings.labels[name] = labels;
                editorSwatches[index].title = input.value || color.toUpperCase();
                saveGlobalSettings();
            });
            row.append(swatch, hex, input);
            paletteSwatches.appendChild(row);
        });
        if (soundboard) {
            for (const button of document.querySelectorAll("#soundboard .sound-button")) {
                soundboard.updateTextColor(button);
            }
        }
    }

    paletteSelect.addEventListener("change", () => {
        savedSettings.palette = paletteSelect.value;
        updatePalette();
        saveGlobalSettings();
    });

    // Spacebar always toggles the current sound, no matter what's focused.
    document.addEventListener("keydown", (event) => {
        if (event.code !== "Space") return;

        // Don't hijack space while typing a name or in a text field
        const t = event.target;
        if (globalSettings.contains(t) || t === globalSettingsButton || t.id === "searchButton" || t.classList.contains("sound-editor")) return;
        if (t.isContentEditable || t.tagName === "TEXTAREA" ||
            (t.tagName === "INPUT" && t.type !== "range")) return;

        event.preventDefault();   // stop page scroll + activating whatever button is focused
        playback.togglePlayPause(playback.activeSound);
    });

    const storage = createStorage(showError);
    let settings;
    let soundboard;
    updatePalette();
    const playback = createPlayback({ showError, getSettings: () => settings });
    settings = createSettingsPanel({ playback, storage, showError, getSoundboard: () => soundboard });
    soundboard = createSoundboard({ playback, storage, showError, originalColors, getSettings: () => settings });
    setupBackup({ storage, showError });
    storage.open(soundboard.loadSounds);
})();
