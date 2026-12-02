window.Bosseboard.setupBackup = function setupBackup({ storage, showError }) {
    const { t } = window.Bosseboard.language;
    const exportButton = document.getElementById("exportButton");
    const importButton = document.getElementById("importButton");
    const importInput = document.getElementById("importInput");

    // --- Export: pack sounds into one compact binary file (fast, no base64) ---
    // Layout: [4-byte little-endian manifest length][manifest JSON][raw audio bytes…]
    exportButton.addEventListener("click", async () => {
        try {
            const records = await storage.getAllSounds();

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
            showError(t("Export failed: {0}", err.message));
        };
    });

    // --- Import: unpack the binary backup (merges into whatever's already there) ---
    importButton.addEventListener("click", () => importInput.click());

    importInput.addEventListener("change", async () => {
        const file = importInput.files[0];
        importInput.value = "";
        if (!file) return;

        try {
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

            storage.importRecords(records, () => location.reload());
        } catch (error) {
            console.error("Import failed:", error);
            showError(t("Import failed: {0}", error.message));
        }
    });
}
