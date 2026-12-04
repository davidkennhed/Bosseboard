const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("renaming selects the title only when editing begins", () => {
    const elements = new Map();
    const canvasContext = {
        setTransform() {}, clearRect() {}, beginPath() {}, stroke() {}
    };
    const element = () => {
        const listeners = {};
        return {
            listeners,
            style: { setProperty() {} },
            addEventListener(type, handler) { listeners[type] = handler; },
            setAttribute() {},
            querySelectorAll() { return []; },
            getBoundingClientRect() { return { width: 100, height: 50 }; },
            getContext() { return canvasContext; },
            replaceChildren() {},
            appendChild() {},
            focus() {},
            blur() { listeners.blur(); }
        };
    };
    const document = {
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, element());
            return elements.get(id);
        },
        createElementNS() { return element(); }
    };
    let selections = 0;
    let saves = 0;
    const cardName = {};
    const context = {
        document,
        window: { Bosseboard: { language: { t: text => text, bind() {} } }, addEventListener() {} },
        ResizeObserver: class { observe() {} },
        getSelection: () => ({ selectAllChildren() { selections++; } }),
        getComputedStyle: () => ({ color: "white" })
    };
    vm.runInNewContext(fs.readFileSync("js/settings-panel.js", "utf8"), context);
    const panel = context.window.Bosseboard.createSettingsPanel({
        playback: { playingSounds: new Set() },
        storage: { saveSound() { saves++; } },
        getSoundboard: () => ({ updateSoundVisibility() {} })
    });
    const sound = {
        name: "Original name", color: "swatch0", volume: 1, startTime: 0,
        audio: { duration: 10, currentTime: 0 },
        waveform: [],
        button: { querySelector: () => cardName }
    };
    panel.openSettings(sound);
    const title = elements.get("settingsTitle");

    title.listeners.click();
    assert.equal(title.contentEditable, "true");
    assert.equal(selections, 1);
    title.listeners.click();
    assert.equal(selections, 1);

    title.textContent = "Renamed";
    title.listeners.keydown({ key: "Enter", preventDefault() {} });
    assert.equal(sound.name, "Renamed");
    assert.equal(cardName.textContent, "Renamed");
    assert.equal(saves, 1);

    title.listeners.click();
    assert.equal(selections, 2);
    title.textContent = "Discarded";
    title.listeners.keydown({ key: "Escape", preventDefault() {} });
    assert.equal(sound.name, "Renamed");
});
