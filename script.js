const audioContext = new AudioContext();
let currentlyPlaying = null;
let activeSound = null;   // last sound played — what the spacebar toggles

let sounds = [];
let db;

const settingsPanel = document.getElementById("settingsPanel");
const settingsTitle = document.getElementById("settingsTitle");
const closeSettings = document.getElementById("closeSettings");

const startHandle = document.getElementById("startHandle");
const endHandle   = document.getElementById("endHandle");
const trimRegion  = document.getElementById("trimRegion");
const playhead    = document.getElementById("playhead");

const swatches = document.getElementById("swatches");

let settingsSound = null;   // the sound whose waveform is currently shown
let playheadFrame = null;   // active requestAnimationFrame id
let playheadWidth = 0;      // cached waveform width, set when the waveform is drawn

const dbRequest = indexedDB.open("SoundboardDB", 1);

dbRequest.onupgradeneeded = (event) => {
    db = event.target.result;

    db.createObjectStore("sounds", {
        keyPath: "id"
    });
};

dbRequest.onsuccess = (event) => {
    db = event.target.result;
    console.log("Database ready");
    loadSounds();
};

dbRequest.onerror = (event) => {
    console.error("Database error:", event.target.error);
};


swatches.addEventListener("click", (event) => {
    const swatch = event.target.closest(".swatch");
    if (!swatch || !settingsSound) return;

    const color = swatch.dataset.color;
    settingsSound.color = color;
    settingsSound.button.querySelector("#color-panel").style.backgroundColor = color;

    saveSound(settingsSound);
});


function saveSound(sound) {
    const record = {
        id: sound.id,
        name: sound.name,
        file: sound.file,
        volume: sound.volume,
        startTime: sound.startTime,
        endTime: sound.endTime,
        waveform: sound.waveform,
        color: sound.color,
        order: sound.order
    };

    const transaction = db.transaction("sounds", "readwrite");
    transaction.objectStore("sounds").put(record);
}

// Renumber sounds by their current on-screen position and save any that moved.
function saveOrder() {
    [...soundboard.children].forEach((el, index) => {
        const rec = el.record;
        if (!rec || rec.order === index) return;
        rec.order = index;
        if (rec.type === "divider") {
            db.transaction("sounds", "readwrite").objectStore("sounds").put(rec);
        } else {
            saveSound(rec);   // strips the non-cloneable audio/gainNode fields
        }
    });
}

async function loadSounds() {
    const transaction = db.transaction("sounds", "readonly");
    const store = transaction.objectStore("sounds");

    const request = store.getAll();

    request.onsuccess = async () => {
        // Show them in saved order. Sounds without an order (older ones) fall to
        // the end and keep their getAll() order among themselves.
        request.result.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));

        for (const soundData of request.result) {

            if (soundData.type === "divider") {
                soundboard.appendChild(createDivider(soundData));
                continue;
            }

            // Generate waveform if this is an older sound
            if (!soundData.waveform) {
                soundData.waveform = await getWaveformData(soundData.file);
                saveSound(soundData);
            }

            const audio = new Audio(URL.createObjectURL(soundData.file));

            const source = audioContext.createMediaElementSource(audio);
            const gainNode = audioContext.createGain();
            source.connect(gainNode);
            gainNode.connect(audioContext.destination);
            gainNode.gain.value = soundData.volume ?? 1;

            const sound = {
                id: soundData.id,
                name: soundData.name,
                file: soundData.file,
                volume: soundData.volume ?? 1,
                startTime: soundData.startTime,
                endTime: soundData.endTime,
                waveform: soundData.waveform,
                audio: audio,
                source: source,
                gainNode: gainNode,
                color: soundData.color,
                order: soundData.order,
            };

            const button = createSoundButton(sound);

            soundboard.appendChild(button);
        }

        saveOrder(); // give any orderless (older) sounds a stable order; no-op otherwise
    };
}

// Make any grid child draggable + reorderable (works for sound cards and dividers).
function makeReorderable(el) {
    el.draggable = true;

    el.addEventListener("dragstart", (event) => {
        event.dataTransfer.effectAllowed = "move";
        el.classList.add("dragging");
    });

    el.addEventListener("dragend", () => {
        el.classList.remove("dragging");
        saveOrder();
    });

    el.addEventListener("dragover", (event) => {
        event.preventDefault();
        const dragging = document.querySelector(".dragging");
        if (!dragging || dragging === el) return;

        const rect = el.getBoundingClientRect();
        const after = event.clientX > rect.left + rect.width / 2;
        const referenceNode = after ? el.nextSibling : el;

        if (referenceNode === dragging) return;             // dropping onto itself
        if (dragging.nextSibling === referenceNode) return; // already in that slot

        animateReorder(dragging, referenceNode);
    });
}

// A full-width row break. Draggable and persisted just like a sound card.
function createDivider(record) {
    const divider = document.createElement("div");
    divider.className = "divider";
    divider.record = record;          // reverse link, used by saveOrder()
    makeReorderable(divider);

    divider.addEventListener("dblclick", () => {   // double-click removes it
        db.transaction("sounds", "readwrite").objectStore("sounds").delete(record.id);
        divider.remove();
    });

    return divider;
}

function createSoundButton(sound) {
    const button = document.createElement("button");

    button.className = "sound-button";
    makeReorderable(button);

    button.innerHTML = `
        <div id="color-panel"></div>
        <span class="sound-name">${sound.name}</span>
        <span class="settings-icon">⚙</span>
    `;

    sound.button = button;
    button.record = sound;   // reverse link, used by saveOrder()
    if (sound.color) {
        button.querySelector("#color-panel").style.backgroundColor = sound.color; // apply saved colour
    }
    const playIcon = button.querySelector(".play-icon");
    const settingsIcon = button.querySelector(".settings-icon");

    sound.audio.addEventListener("timeupdate", () => {
    if (sound.endTime != null &&
        sound.audio.currentTime >= sound.endTime &&
        !sound.fading) {                    // ← don't re-trigger mid-fade
        fadeOutAndStop(sound, sound.startTime ?? 0);
        button.classList.remove("playing");
        currentlyPlaying = null;
        updatePlayPauseIcon();
        }
    });

    sound.audio.addEventListener("ended", () => {
        button.classList.remove("playing");
        currentlyPlaying = null;
        updatePlayPauseIcon();
    });

    settingsIcon.addEventListener("click", (event) => {
        event.stopPropagation();
        const openForThisSound = !settingsPanel.hidden && settingsSound === sound;

        if (openForThisSound) {
            // Already showing this sound → close it.
            settingsPanel.hidden = true;
            stopPlayheadLoop();
            settingsSound = null;
        } else {
            // Closed, or showing another sound → open/switch to this one.
            openSettings(sound);
        }
    });

    button.addEventListener("click", () => {

        // Clicking the sound that is currently playing
        if (currentlyPlaying && currentlyPlaying.audio === sound.audio) {
            fadeOutAndStop(sound, sound.startTime ?? 0);
            button.classList.remove("playing");
            currentlyPlaying = null;
            updatePlayPauseIcon();
            return;
        }

        // A different sound is currently playing
        if (currentlyPlaying) {
            fadeOutAndStop(currentlyPlaying.sound, currentlyPlaying.sound.startTime ?? 0);
            currentlyPlaying.button.classList.remove("playing");
        }

        if (audioContext.state === "suspended") {
            audioContext.resume();
        }

        // Play the new sound
        playSound(sound, sound.startTime ?? 0);
        if (!settingsPanel.hidden) openSettings(sound);
    });

    return button;
}

async function getWaveformData(file) {
    const arrayBuffer = await file.arrayBuffer();

    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

    const samples = audioBuffer.getChannelData(0);

    const numberOfPoints = 1000;
    const samplesPerPoint = Math.ceil(samples.length / numberOfPoints);

    const waveform = [];

    for (let i = 0; i < numberOfPoints; i++) {
        const start = i * samplesPerPoint;
        const end = Math.min(start + samplesPerPoint, samples.length);

        let min = 1;
        let max = -1;

        for (let j = start; j < end; j++) {
            const sample = samples[j];

            if (sample < min) min = sample;
            if (sample > max) max = sample;
        }

        waveform.push({
            min: min,
            max: max
        });
    }

    return waveform;
}

function drawWaveform(sound) {
    const canvas = document.getElementById("waveform");
    const ctx = canvas.getContext("2d");

    // Match the canvas's internal resolution to its on-screen size in real
    // device pixels, so it stays sharp instead of being upscaled/blurred.
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    // Only reallocate the backing store when the size actually changed —
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // draw in CSS-pixel coordinates

    ctx.clearRect(0, 0, width, height);

    // --- waveform (static — drawn once, not every frame) ---
    ctx.strokeStyle = "#f7add8";
    ctx.lineWidth = 1;
    ctx.beginPath();

    const centerY = height / 2;
    const waveform = sound.waveform;
    const scale = sound.volume ?? 1;   // volume stretches the waveform vertically

    waveform.forEach((point, i) => {
        const x = (i / waveform.length) * width;

        // Not clamped on purpose: bars taller than the box run off the top/bottom
        // and get cut by the canvas edges — our "too loud / may clip" indicator.
        const yMin = centerY - point.max * centerY * scale;
        const yMax = centerY - point.min * centerY * scale;

        ctx.moveTo(x, yMin);
        ctx.lineTo(x, yMax);
    });

    ctx.stroke();

    playheadWidth = width; // cache for the (much cheaper) playhead element
}

// Move the playhead element via a CSS transform — compositor-only, so it costs
// nothing like redrawing the canvas did.
function updatePlayheadPosition(sound) {
    if (!sound.audio.duration) return;
    const x = (sound.audio.currentTime / sound.audio.duration) * playheadWidth;
    playhead.style.transform = `translateX(${x}px)`;
}

function startPlayheadLoop() {
    stopPlayheadLoop();
    const tick = () => {
        if (!settingsSound) return;           // panel closed
        updatePlayheadPosition(settingsSound); // cheap: just moves the element
        // Keep animating only while the sound on screen is the one playing.
        // (Don't trust audio.paused — a naturally-ended element leaves it false.)
        if (!currentlyPlaying || currentlyPlaying.sound !== settingsSound) {
            playheadFrame = null;
            return;
        }
        playheadFrame = requestAnimationFrame(tick);
    };
    tick();
}

function stopPlayheadLoop() {
    if (playheadFrame) cancelAnimationFrame(playheadFrame);
    playheadFrame = null;
}

// Draw the waveform for the open sound, and only spin the rAF loop if it's
// actually playing. When paused, we draw a single static frame and stop.
function refreshPlayhead() {
    if (!settingsSound) return;
    drawWaveform(settingsSound);              // draw the static waveform once
    updatePlayheadPosition(settingsSound);    // place the playhead at the current time
    if (currentlyPlaying && currentlyPlaying.sound === settingsSound) {
        startPlayheadLoop();                  // animate the playhead element while playing
    } else {
        stopPlayheadLoop();
    }
    updatePlayPauseIcon();
}

// The ⏯ button shows ⏸ while the shown sound is playing, ▶ otherwise.
function updatePlayPauseIcon() {
    const playing = currentlyPlaying && currentlyPlaying.sound === settingsSound;
    playPauseButton.textContent = playing ? "⏸" : "▶";
}

function playSound(sound, fromTime) {
    // stop anything else that's playing
    if (currentlyPlaying && currentlyPlaying.sound !== sound) {
        fadeOutAndStop(currentlyPlaying.sound, currentlyPlaying.sound.startTime ?? 0);
        currentlyPlaying.button.classList.remove("playing");
    }
    if (audioContext.state === "suspended") audioContext.resume();

    sound.audio.currentTime = fromTime;
    sound.audio.play();
    fadeIn(sound);
    sound.button.classList.add("playing");
    currentlyPlaying = { audio: sound.audio, button: sound.button, sound: sound };
    activeSound = sound;   // remember it for the spacebar toggle

    refreshPlayhead(); // start animating if this is the sound shown in settings
}

function openSettings(sound) {
    settingsSound = sound;
    settingsTitle.textContent = sound.name;
    settingsPanel.hidden = false; // must be visible before measuring the canvas
    volumeSlider.value = sound.volume;
    layoutHandles(sound);
    updateLabels(sound);   // otherwise the labels keep the previous sound's values
    refreshPlayhead();
}

function timeToX(time, duration, width) {
    return (time / duration) * width;
}

function xToTime(x, duration, width) {
    return (x / width) * duration;
}

function layoutHandles(sound) {
    const wrapper = document.getElementById("waveformWrapper");
    const width = wrapper.getBoundingClientRect().width;
    const duration = sound.audio.duration;

    const end = sound.endTime ?? duration;   // null → full length

    startHandle.style.left = timeToX(sound.startTime, duration, width) + "px";
    endHandle.style.left   = timeToX(end, duration, width) + "px";

    // stretch the shaded region between the two
    trimRegion.style.left  = startHandle.style.left;
    trimRegion.style.width = timeToX(end - sound.startTime, duration, width) + "px";
}

function makeDraggable(handle, isStart) {
    handle.addEventListener("pointerdown", (event) => {
        const sound = settingsSound;          // whichever sound is open right now
        if (!sound) return;

        handle.setPointerCapture(event.pointerId);

        const onMove = (e) => {
            const rect = document.getElementById("waveformWrapper").getBoundingClientRect();
            const duration = sound.audio.duration;

            let x = e.clientX - rect.left;
            x = Math.max(0, Math.min(x, rect.width));

            let time = xToTime(x, duration, rect.width);

            if (isStart) {
                sound.startTime = Math.min(time, sound.endTime ?? duration);
            } else {
                sound.endTime = Math.max(time, sound.startTime);
            }

            layoutHandles(sound);
            updateLabels(sound);
        };

        const onUp = () => {
            handle.removeEventListener("pointermove", onMove);
            handle.removeEventListener("pointerup", onUp);
            saveSound(sound);
        };

        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("pointerup", onUp);
    });
}

function updateLabels(sound) {
    const end = sound.endTime ?? sound.audio.duration;
    document.getElementById("startTimeLabel").textContent =
        "Start: " + sound.startTime.toFixed(2) + " s";
    document.getElementById("endTimeLabel").textContent =
        "End: " + end.toFixed(2) + " s";
}

const addButton = document.getElementById("addSoundButton");
const fileInput = document.getElementById("soundFileInput");
const soundboard = document.getElementById("soundboard");

const exportButton = document.getElementById("exportButton");
const importButton = document.getElementById("importButton");
const importInput = document.getElementById("importInput");

// Read every stored record (metadata + audio Blob) out of IndexedDB.
function getAllSounds() {
    return new Promise((resolve, reject) => {
        const req = db.transaction("sounds", "readonly").objectStore("sounds").getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

// --- Export: pack sounds into one compact binary file (fast, no base64) ---
// Layout: [4-byte little-endian manifest length][manifest JSON][raw audio bytes…]
exportButton.addEventListener("click", async () => {
    try {
        const records = await getAllSounds();

        // Only real sounds with a valid audio Blob. Anything else (dividers,
        // legacy/half-saved records with no file) is skipped instead of crashing.
        const sounds = records.filter((r) => r.type !== "divider" && r.file instanceof Blob);
        const skipped = records.filter((r) => r.type !== "divider" && !(r.file instanceof Blob));
        if (skipped.length) console.warn("Export: skipping records with no audio:", skipped);

        console.log(`Export: ${sounds.length} sound(s) to back up.`);
        if (sounds.length === 0) return;

        const audioParts = [];
        const manifest = sounds.map((s) => {
            audioParts.push(s.file);   // raw audio, concatenated after the manifest
            return {
                id: s.id, name: s.name, volume: s.volume,
                startTime: s.startTime, endTime: s.endTime,
                waveform: s.waveform, color: s.color, order: s.order,
                size: s.file.size, mime: s.file.type,   // needed to slice it back out on import
            };
        });

        const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
        const header = new ArrayBuffer(4);
        new DataView(header).setUint32(0, manifestBytes.length, true); // little-endian length prefix

        const blob = new Blob([header, manifestBytes, ...audioParts], { type: "application/octet-stream" });
        console.log(`Export: backup is ${(blob.size / 1e6).toFixed(1)} MB.`);

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "soundboard-backup.sbk";
        document.body.appendChild(a);   // some browsers ignore .click() on a detached anchor
        a.click();
        a.remove();
        // Revoke LATER — revoking immediately can cancel an in-progress download of a large blob.
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
        console.error("Export failed:", err);
        alert("Export failed: " + err.message);
    }
});

// --- Import: unpack the binary backup (merges into whatever's already there) ---
importButton.addEventListener("click", () => importInput.click());

importInput.addEventListener("change", async () => {
    const file = importInput.files[0];
    importInput.value = "";
    if (!file) return;

    const buf = await file.arrayBuffer();
    const manifestLength = new DataView(buf).getUint32(0, true);
    const manifest = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, manifestLength)));

    // Slice each audio segment back out by its recorded size (all synchronous —
    // safe to do inside the IndexedDB transaction below).
    let offset = 4 + manifestLength;
    const records = manifest.map((m) => {
        const bytes = buf.slice(offset, offset + m.size);
        offset += m.size;
        return {
            id: m.id, name: m.name, file: new Blob([bytes], { type: m.mime }),
            volume: m.volume, startTime: m.startTime, endTime: m.endTime,
            waveform: m.waveform, color: m.color, order: m.order,
        };
    });

    const tx = db.transaction("sounds", "readwrite");
    const store = tx.objectStore("sounds");
    records.forEach((r) => store.put(r));   // same id → overwrites; new id → adds
    tx.oncomplete = () => location.reload(); // rebuild the board from the DB
    tx.onerror = () => alert("Import failed: " + tx.error);
});

soundboard.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
});
soundboard.addEventListener("drop",     (event) => event.preventDefault());

function animateReorder(dragging, referenceNode) {
    const items = [...soundboard.children];
    const firstRects = new Map(items.map(el => [el, el.getBoundingClientRect()])); // FIRST

    soundboard.insertBefore(dragging, referenceNode);                              // move

    for (const el of soundboard.children) {
        if (el === dragging) continue;                 // the dragged one follows the cursor
        const firstRect = firstRects.get(el);
        if (!firstRect) continue;
        const lastRect = el.getBoundingClientRect();   // LAST
        const dx = firstRect.left - lastRect.left;
        const dy = firstRect.top  - lastRect.top;
        if (!dx && !dy) continue;                      // didn't move, skip
        el.animate(                                    // INVERT → PLAY
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0,0)" }],
            { duration: 150, easing: "ease" }
        );
    }
}

const volumeSlider = document.getElementById("volumeSlider");

makeDraggable(startHandle, true);
makeDraggable(endHandle, false);

volumeSlider.addEventListener("input", () => {
    if (!settingsSound) return;
    settingsSound.volume = Number(volumeSlider.value);
    settingsSound.gainNode.gain.value = settingsSound.volume;  // live audio
    drawWaveform(settingsSound);                               // live visual rescale
});

volumeSlider.addEventListener("change", () => {
    if (settingsSound) saveSound(settingsSound);   // persist once, on release
});

// Click the title to rename the sound; Enter or clicking away commits.
settingsTitle.addEventListener("click", () => {
    if (!settingsSound) return;
    settingsTitle.contentEditable = "true";
    settingsTitle.focus();
    getSelection().selectAllChildren(settingsTitle); // select the text to type over it
});

settingsTitle.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        event.preventDefault();          // no newline
        settingsTitle.blur();            // commit via the blur handler
    } else if (event.key === "Escape") {
        event.preventDefault();
        if (settingsSound) settingsTitle.textContent = settingsSound.name; // revert
        settingsTitle.blur();
    }
});

settingsTitle.addEventListener("blur", () => {
    settingsTitle.contentEditable = "false";
    if (!settingsSound) return;

    const newName = settingsTitle.textContent.trim();
    if (!newName) {                                  // don't allow a blank name
        settingsTitle.textContent = settingsSound.name;
        return;
    }

    settingsTitle.textContent = newName;             // normalise the shown text
    settingsSound.name = newName;
    settingsSound.button.querySelector(".sound-name").textContent = newName; // update the card
    saveSound(settingsSound);                        // persist
});

addButton.addEventListener("click", () => {
    fileInput.click();
});

const addDividerButton = document.getElementById("addDividerButton");

addDividerButton.addEventListener("click", () => {
    const record = { id: crypto.randomUUID(), type: "divider", order: soundboard.children.length };
    db.transaction("sounds", "readwrite").objectStore("sounds").put(record);   // persist
    soundboard.appendChild(createDivider(record));
});

fileInput.addEventListener("change", async () => {
    // files is a FileList; iterate it in selection order
    for (const file of fileInput.files) {
        await addSound(file);
    }
    fileInput.value = "";   // reset so re-selecting the same files fires "change" again
});

async function addSound(file) {
    const waveform = await getWaveformData(file);

    const sound = {
        id: crypto.randomUUID(),
        name: file.name.replace(/\.[^/.]+$/, ""),
        file: file,
        volume: 1,
        startTime: 0,
        endTime: null,
        waveform: waveform,
        order: soundboard.children.length   // append at the end
    };

    saveSound(sound);

    const audio = new Audio(URL.createObjectURL(file));

    const source = audioContext.createMediaElementSource(audio);
    const gainNode = audioContext.createGain();

    source.connect(gainNode);
    gainNode.connect(audioContext.destination);

    gainNode.gain.value = sound.volume ?? 1;   // starting level

    sound.audio = audio;
    sound.source = source;
    sound.gainNode = gainNode;   // store it so we can automate it later

    const button = createSoundButton(sound);
    soundboard.appendChild(button);
}

closeSettings.addEventListener("click", () => {
    settingsPanel.hidden = true;
    stopPlayheadLoop();
    settingsSound = null;
});

const FADE = 0.015;

function fadeIn(sound) {
    const now = audioContext.currentTime;
    const g = sound.gainNode.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0, now);                       // start silent
    g.linearRampToValueAtTime(sound.volume, now + FADE); // ramp up to the set volume
}

function fadeOutAndStop(sound, resetTo = 0) {
    sound.fading = true;                    // ← mark in-progress

    const now = audioContext.currentTime;
    const g = sound.gainNode.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + FADE);

    setTimeout(() => {
        sound.audio.pause();
        if (resetTo != null) sound.audio.currentTime = resetTo; // null → pause in place (no rewind)
        sound.fading = false;               // ← fade finished, safe again

        // The playhead loop has already stopped, so redraw the playhead here
        // to reflect the new (rewound) position — only if this sound is on screen.
        if (sound === settingsSound) updatePlayheadPosition(sound);
    }, FADE * 1000);
}

const waveformCanvas = document.getElementById("waveform");

waveformCanvas.addEventListener("pointerdown", (event) => {
    const sound = settingsSound;
    if (!sound) return;

    const rect = waveformCanvas.getBoundingClientRect();
    const duration = sound.audio.duration;

    let x = event.clientX - rect.left;
    x = Math.max(0, Math.min(x, rect.width));

    const time = xToTime(x, duration, rect.width);

    // Only seek/play inside the trim range — ignore clicks before start or after end.
    const start = sound.startTime ?? 0;
    const end = sound.endTime ?? duration;
    if (time < start || time > end) return;

    playSound(sound, time);          // temporary: startTime/endTime untouched, nothing saved
});

// Drag the playhead to scrub the position.
playhead.addEventListener("pointerdown", (event) => {
    const sound = settingsSound;
    if (!sound) return;

    playhead.setPointerCapture(event.pointerId);

    // If it's playing, pause while scrubbing so the position stays where we put it,
    // then resume from the new spot on release.
    const wasPlaying = !!(currentlyPlaying && currentlyPlaying.sound === sound);
    if (wasPlaying) sound.audio.pause();

    const scrubTo = (e) => {
        const rect = waveformCanvas.getBoundingClientRect();
        const duration = sound.audio.duration;

        let x = e.clientX - rect.left;
        x = Math.max(0, Math.min(x, rect.width));

        // clamp to the trim range, same as the click-to-seek
        const start = sound.startTime ?? 0;
        const end = sound.endTime ?? duration;
        const time = Math.min(Math.max(xToTime(x, duration, rect.width), start), end);

        sound.audio.currentTime = time;
        updatePlayheadPosition(sound);   // move the element to match
    };

    const onMove = (e) => scrubTo(e);
    const onUp = () => {
        playhead.removeEventListener("pointermove", onMove);
        playhead.removeEventListener("pointerup", onUp);
        if (wasPlaying) playSound(sound, sound.audio.currentTime); // resume from the new position
    };

    playhead.addEventListener("pointermove", onMove);
    playhead.addEventListener("pointerup", onUp);
});

const playButton = document.getElementById("playButton");
const stopButton = document.getElementById("stopButton");

playButton.addEventListener("click", () => {
    if (!settingsSound) return;
    playSound(settingsSound, settingsSound.startTime ?? 0);
});

const playPauseButton = document.getElementById("playPauseButton");

function togglePlayPause(sound) {
    if (!sound) return;

    // Playing → pause it, keeping its position
    if (currentlyPlaying && currentlyPlaying.sound === sound) {
        fadeOutAndStop(sound, null);   // null → don't rewind
        sound.button.classList.remove("playing");
        currentlyPlaying = null;
        updatePlayPauseIcon();
        return;
    }

    // Otherwise → play/resume from where it left off (honor the start trim on a fresh start)
    const from = Math.max(sound.audio.currentTime, sound.startTime ?? 0);
    playSound(sound, from);
}

playPauseButton.addEventListener("click", () => togglePlayPause(settingsSound));

// Spacebar always toggles the current sound, no matter what's focused.
document.addEventListener("keydown", (event) => {
    if (event.code !== "Space") return;

    // Don't hijack space while typing a name or in a text field
    const t = event.target;
    if (t.isContentEditable || t.tagName === "TEXTAREA" ||
        (t.tagName === "INPUT" && t.type !== "range")) return;

    event.preventDefault();   // stop page scroll + activating whatever button is focused
    togglePlayPause(currentlyPlaying ? currentlyPlaying.sound : activeSound);
});

stopButton.addEventListener("click", () => {
    if (!currentlyPlaying) return;   // nothing playing → do nothing
    fadeOutAndStop(currentlyPlaying.sound, currentlyPlaying.sound.startTime ?? 0);
    currentlyPlaying.button.classList.remove("playing");
    currentlyPlaying = null;
    updatePlayPauseIcon();
});

const trashButton = document.getElementById("trashButton");

trashButton.addEventListener("click", () => {
    if (!settingsSound) return;
    const sound = settingsSound;
    if (!confirm(`Delete "${sound.name}"?`)) return;

    if (activeSound === sound) activeSound = null;   // don't let space resume a deleted sound

    // 1. If this sound is playing, stop it right away
    if (currentlyPlaying && currentlyPlaying.sound === sound) {
        sound.audio.pause();
        currentlyPlaying = null;
    }

    // 2. Erase it from IndexedDB (permanent)
    db.transaction("sounds", "readwrite").objectStore("sounds").delete(sound.id);

    // 3. Remove its card from the page and release the audio's object URL
    sound.button.remove();
    URL.revokeObjectURL(sound.audio.src);

    // 4. The panel was showing this sound → close it and forget it
    settingsPanel.hidden = true;
    stopPlayheadLoop();
    settingsSound = null;
});