const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function createLanguage() {
    const elements = new Map();
    const bound = [];
    function element() {
        const attributes = new Map();
        return {
            textContent: "",
            setAttribute(name, value) { attributes.set(name, value); },
            getAttribute(name) { return attributes.get(name) ?? null; },
        };
    }
    const document = {
        documentElement: {},
        querySelector(selector) {
            if (!elements.has(selector)) {
                const node = element();
                node.parentElement = { lastChild: { textContent: "" } };
                elements.set(selector, node);
            }
            return elements.get(selector);
        },
        querySelectorAll(selector) {
            if (selector.startsWith("[data-language-")) return bound;
            return [this.querySelector(selector)];
        },
    };
    const context = { window: { Bosseboard: {} }, document };
    vm.runInNewContext(fs.readFileSync("js/language.js", "utf8"), context);
    return { language: context.window.Bosseboard.language, document, bound, element };
}

test("language switching updates static text, accessible labels and dynamic text", () => {
    const { language, document, bound, element } = createLanguage();
    const category = element();
    bound.push(category);
    language.bind(category, "aria-label", "Rename category {0}", "Music");
    language.bind(category, "placeholder", "Category");

    language.apply("sv");
    assert.equal(document.documentElement.lang, "sv");
    assert.equal(document.querySelector("#addSoundButton span:last-child").textContent, "Lägg till ljud");
    assert.equal(document.querySelector("#soundSearch").getAttribute("aria-label"), "Sök ljud");
    assert.equal(category.getAttribute("aria-label"), "Byt namn på kategorin Music");
    assert.equal(category.getAttribute("placeholder"), "Kategori");
    assert.equal(language.t("Selected length: {0} s", "1.234"), "Vald längd: 1.234 s");

    language.apply("en");
    assert.equal(document.documentElement.lang, "en");
    assert.equal(category.getAttribute("aria-label"), "Rename category Music");
    assert.equal(category.getAttribute("placeholder"), "Category");
    assert.equal(document.querySelector("#soundSearch").getAttribute("aria-label"), "Search sounds");
});

test("dynamic bindings use the currently selected language", () => {
    const { language, element } = createLanguage();
    language.apply("sv");
    const editor = element();
    language.bind(editor, "aria-label", "Open waveform editor");
    assert.equal(editor.getAttribute("aria-label"), "Öppna vågformsredigeraren");
    assert.equal(language.t("File can't be read: {0}", "ljud.wav"), "Filen kan inte läsas: ljud.wav");
    assert.throws(() => language.t("Missing translation"), /Missing Swedish translation/);
});
