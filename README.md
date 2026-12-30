# Valombre : Les Braises d'Éther

RPG d'action 3D mobile jouable en navigateur, installable comme **PWA hors-ligne** (iOS / Android) et compilable en **APK Android** via Capacitor.

## Arborescence
- `index.html` : point d'entrée PWA
- `styles.css` : interface tactile responsive (portrait & paysage)
- `src/audio.js` : effets sonores & musique d'ambiance synthétisés (Web Audio API)
- `src/world.js` : village hub, donjon multi-salles, portes, leviers, coffres, reliques, collisions
- `src/entities.js` : héros, ennemis (mêlée, distance, élite), boss 2 phases
- `src/quests.js` : quêtes principale + 3 quêtes secondaires, catalogue d'équipement
- `src/ui.js` : HUD, boussole, modales (dialogue, boutique, inventaire, quêtes, options)
- `src/game.js` : boucle de jeu, caméra, joystick tactile, combat, sauvegarde `localStorage`
- `manifest.json`, `sw.js`, `icon.svg` : installation PWA hors-ligne
- `capacitor.config.json`, `package.json` : configuration APK Android

## 1. Lancer et installer en 2 minutes (PWA)
### Option A — Netlify Drop (la plus simple)
1. Glisse le dossier `valombre` sur https://app.netlify.com/drop
2. Ouvre l'URL HTTPS générée sur ton téléphone.
3. **Android (Chrome)** : menu `⋮` → **Ajouter à l'écran d'accueil**.
4. **iOS (Safari)** : bouton Partager → **Sur l'écran d'accueil**.

### Option B — Serveur local sur le même Wi-Fi
```bash
npx serve -l 8080 .
```
Puis ouvre `http://<IP_DE_TON_PC>:8080` sur ton téléphone. (Note : le Service Worker complet nécessite HTTPS ou `localhost`.)

## 2. Générer un APK Android (Capacitor)
Prérequis : Node.js 18+, Android Studio (avec SDK Android & JDK 17).
```bash
npm install
npm run cap:init
npm run cap:android
npx cap open android
```
Dans Android Studio : **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
Le fichier généré se trouve dans `android/app/build/outputs/apk/debug/app-debug.apk`.
