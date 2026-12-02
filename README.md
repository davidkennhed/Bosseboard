# Bosseboard

En soundboard som körs direkt i webbläsaren (jag använder Chrome).

## Hur gör man?

Öppna `index.html` i webbläsaren, eller starta appen med en lokal server som Live Server i VS Code.

### Kör på localhost

Du behöver inte npm. Om du har Python 3 installerat, öppna en terminal i
projektmappen och kör:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Öppna sedan [http://localhost:8000](http://localhost:8000) i webbläsaren.
Stoppa servern med Ctrl+C i terminalen.

Webbläsaren sparar soundboards separat för olika adresser och portar. Exportera
din befintliga soundboard och importera den på localhost om du vill ta med den.

### Kodstruktur

JavaScript-filerna finns i `js/`. `app.js` startar appen och kopplar ihop
`storage.js`, `audiofile.js`, `playback.js`, `soundboard.js`,
`settings-panel.js` och `backup.js`. Filerna laddas i ordning via `index.html`.

### Importera hel soundboard

Vill du kolla att allt fungerar, eller bara gillade ljuden jag använde på n0g, kan du importera mina ljud genom att klicka på "Import soundboard" och använda den här filen --> [n0g_2026_sounds](https://drive.google.com/file/d/1i6Ln0mmN9tE5_KWUJ_tafdwzK-pmKebv/view?usp=drive_link).

### Lägga till egna ljud

Klicka på "Add sound" och välj en eller flera ljudfiler i MP3-, WAV-, FLAC- eller okomprimerat AIFF-format, eller dra och släpp dem var som helst på sidan. De ska då dyka upp som varsin box.

### Spela upp

- Klicka på en ruta för att spela. Klicka igen för att stoppa just det ljudet.
- Mellanslag spelar och pausar det ljud som senast markerades.

### Globala inställningar

Klicka på kugghjulet (⚙) högst upp till höger:

- "Master volume" justerar volymen för alla ljud utan att ändra ljudens individuella volymer.
- "Pad stop fade" styr uttoningen (0–3 sekunder) när du klickar på en spelande ruta för att stoppa ljudet. Vid 0 stoppas det direkt.
- "Mono / Poly" väljer om ett eller flera ljud kan spelas samtidigt. Poly är standard; när du byter till Mono fortsätter det senast startade ljudet som fortfarande spelas.
  Klicka på "What's this?" vid "Playback mode" för en kort förklaring.
- "Normal / Compact" väljer mellan vanliga rutor och mindre rektanglar utan mellanrum eller rundade hörn. I Compact-läget döljs knappen för ljudets inställningar; växla till Normal för att öppna dem.
- "Colour palette" byter färgerna på alla rutor som använder färgrutorna. Under menyn visas färgernas hexkoder och du kan skriva en kategorietikett för varje färg. Klicka på en färgruta och välj en färg eller skriv en hexkod i rutan som öppnas; bekräfta för att spara färgerna som paletten "Custom" utan att ändra originalpaletten. Klick utanför rutan avbryter ändringen. När du redigerar en annan palett ersätts den tidigare Custom-paletten med en kopia av den valda paletten. Etiketterna sparas separat för varje palett och kopieras till Custom när den skapas från en annan palett. Palett, etiketter och uttoning sparas lokalt i webbläsaren och ingår inte i soundboardexporten.
- Paletten "Original" använder färgerna `--swatch0`–`--swatch6` i `style.css`.

### Inställningar

Klicka på pilen (⬇️) längst ner på en ruta. Då öppnas inställningspanelen längst ner:

- Klippa: dra i de vita strecken för att bestämma start och slut.
- Zooma vågformen: använd + och −, rulla uppåt/nedåt eller nyp med pekplattan över vågformen. Rulla åt sidan för att flytta vyn, eller dra i översikten och dess kanter.
- Volym: det finns ett reglage längst till höger för att justera volymen.
- Färg: klicka på en färgruta för att ge boxen en färg, kan vara trevligt för att organisera ljud. Den valda färgrutan har en vit ram. Nya rutor får den första färgen som standard. Rutorna följer färgrutornas färger när paletten ändras, och textfärgen anpassas efter bakgrunden.
- Byta namn på ljud: klicka på titeln (i inställningspanelen), skriv, och tryck enter (eller klicka utanför).
- Knappar: ↺ spelar från början, ▶/⏯ spelar och pausar, ■ stoppar det valda ljudet, 🗑 tar bort ljudet, × stänger panelen.

### Organisera

- Sökfältet högst upp filtrerar ljuden direkt efter namn. Rensa sökningen för att visa hela soundboarden igen.
- Kategorifiltret döljer valda färgkategorier men behåller dividers synliga.
- Dra rutorna för att ändra ordning.
- "Add divider" lägger in ett streck/radbrytning så att du kan dela upp ljuden i grupper. Dividers läggs till högst upp på sidan och går också att dra runt. Dubbelklicka på dividern för att ta bort den.

### Spara och säkerhetskopiera

Din soundboard sparas i webbläsaren, men gör man en soundboard man verkligen inte vill ska försvinna eller vill kunna använda den på andra datorer så kan man spara den i en fil med "Export soundboard". Då kan den importeras med "Import soundboard" senare. Tror att dividers kanske inte följer med i filen, men det är väl inte så jobbigt att lägga till igen :).


