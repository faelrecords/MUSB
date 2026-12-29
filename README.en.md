<div align="center">

[Português](README.md) · **English**

<img src="docs/sidehum.en.webp" width="100%" alt="Sidehum in motion: the bar of the logo becomes the sidebar, with the song, the lyrics and the volume of each app, is dragged to the top of the screen, shrinks to a single line, follows the lyrics, takes the color of the cover, opens pixel art scenes and goes from light to dark.">

# Sidehum

Your music, lyrics, volume and batteries, always in view on Windows.

[![Version](https://img.shields.io/github/v/release/faelrecords/Sidehum?label=version&color=1ed760&labelColor=0e1113)](https://github.com/faelrecords/Sidehum/releases/latest)
![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20%7C%2011-1ed760?labelColor=0e1113)
[![License](https://img.shields.io/badge/license-MIT%20%2B%20Commons%20Clause-1ed760?labelColor=0e1113)](LICENSE)

### [⬇️ Download for Windows](https://github.com/faelrecords/Sidehum/releases/latest)

Portable: just download and open it, with nothing to install.

Like it? Leave a ⭐ at the top of the page. It helps more people find Sidehum.

<sub>Songs, lyrics and covers in the images are made up.</sub>

</div>

## What it does

<table>
  <tr><td nowrap>🎵 <b>Spotify controls</b></td><td>Pause, skip, seek, shuffle, repeat and change the volume without opening the Spotify window.</td></tr>
  <tr><td nowrap>🎤 <b>Synced lyrics</b></td><td>The right line at the right time, at the top, at the bottom or in the sidebar.</td></tr>
  <tr><td nowrap>🌙 <b>Lo-fi scenes</b></td><td>Animated pixel art that matches the song, when there are no lyrics or with a click on them.</td></tr>
  <tr><td nowrap>🎨 <b>Cover color</b></td><td>The background of the lyrics follows the album and keeps the text readable.</td></tr>
  <tr><td nowrap>🔊 <b>Volume mixer</b></td><td>A separate volume for each app. Spotify and what played recently come first.</td></tr>
  <tr><td nowrap>🔋 <b>Batteries</b></td><td>Bluetooth mouse, keyboard and headphones, colored by level.</td></tr>
  <tr><td nowrap>🖐️ <b>Any size you like</b></td><td>Drag the bar to another side of the screen and pull its border to change the size. The content adapts.</td></tr>
  <tr><td nowrap>🖥️ <b>Multiple monitors</b></td><td>Pick the screen and the side, and the bar moves right away.</td></tr>
  <tr><td nowrap>🌗 <b>Light or dark</b></td><td>Follows Windows, in green, blue, orange, purple or pink.</td></tr>
  <tr><td nowrap>🌐 <b>English and Portuguese</b></td><td>In the language of Windows, or in the one you choose.</td></tr>
</table>

## Lo-fi scenes

<div align="center">
<img src="docs/cenas.webp" width="828" alt="Eight animated pixel art scenes: a room with rain on the window, a cherry tree with petals in the wind, a beach at sunset, a train in the snow, a rainy street at night, a camp with a fire, a rocket in space and a cabin in winter.">
</div>

Without lyrics, the bar shows animated pixel art. The title, the album and the color of the cover choose the place, the time and the weather: a song about snow gets snow, and one about the sea starts by the sea.

- Each song has its own scenes, which change every 40 seconds. If it plays again, its scenes come back.
- Click the lyrics to switch to the scenes, and click the scenes to go back to the lyrics. The choice is kept for the next songs.

## Choose the position

<table>
  <tr>
    <td width="50%"><img src="docs/posicao-cima.en.png" alt="Panel at the top of the screen, with the song on a record, controls, Spotify volume, lyrics and batteries"><br><div align="center"><b>Top</b></div></td>
    <td width="50%"><img src="docs/posicao-baixo.en.png" alt="The same panel at the bottom, dark, above the taskbar"><br><div align="center"><b>Bottom</b>, above the taskbar</div></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/posicao-lateral.en.png" alt="Right sidebar with the song, the lyrics, the volume mixer and the batteries"><br><div align="center"><b>Sidebar</b>, on the left or on the right</div></td>
    <td width="50%">
      <b>How to change it</b><br><br>
      • <b>Side:</b> drag the bar by the cover, the title or an empty space. A shadow shows where it will go.<br><br>
      • <b>Size:</b> pull the inner border. Double-click it to go back to the standard size.<br><br>
      • <b>Monitor:</b> click the gear and open <b>Position</b>.<br><br>
      To keep everything in place, click the padlock next to the gear.
    </td>
  </tr>
</table>

## How to install

1. Download the `.exe` from the [latest release](https://github.com/faelrecords/Sidehum/releases/latest) and open it.
2. If Windows shows "Windows protected your PC", click **More info** and then **Run anyway**. The warning appears because the program has no digital signature.
3. The first time, choose where the bar goes, whether it starts with Windows and whether it shows the lyrics. Then click **Start**.

To change it later, click the gear in the bar. Right-clicking the Sidehum icon near the clock also lets you change the position, hide the bar or quit.

Works on Windows 10 (1809 or later) and Windows 11, 64-bit.

**To update:** when there is a new version, a dot appears on the gear. In **Settings → About**, click **Download** and open the new file. It takes the place of the open Sidehum. If a notice asks you to close the old one, right-click its icon near the clock, choose **Quit** and click **Try again**. Your settings are kept.

## Light, dark or your own way

<div align="center">
<img src="docs/tema.en.webp" width="828" alt="The Appearance settings in motion: with each click, the bar changes right away. It goes from light to dark, in green, blue and orange, back to light, in orange, purple and pink, and ends in green.">
</div>

Sidehum comes in light and dark, and follows Windows. In **Settings → Appearance**, you also choose the color: green, blue, orange, purple or pink.

To create a theme with your own colors:

1. In the same place, click **Open editor**. It opens in the browser.
2. Start from light or dark, adjust the colors while watching the preview and click **Download theme**.
3. Back in Sidehum, click **Import** and pick the file.

<div align="center">
<img src="docs/editor.en.png" width="560" alt="Sidehum theme editor, with the colors on the left and the preview of the bar on the right">
</div>

The file format is explained in [design.md](design.md) (in Portuguese).

## Privacy

- **Settings:** they stay only on your computer, in `%APPDATA%\Sidehum\state.json`, with an automatic backup copy.
- **Lyrics:** they come from [LRCLIB](https://lrclib.net). With the lyrics on, while they or a scene are in the bar, Sidehum sends the title, artist, album and length of the song to that website. To turn them off, open **Settings → Content**. Without the lyrics, nothing is sent. The lyrics are kept only in memory.
- **New version:** once a day, Sidehum asks GitHub for the latest version and just lets you know. Your songs and settings are not sent, and nothing is downloaded on its own. To turn it off, open **Settings → General**.
- **Cover color and scenes:** they are made on your computer. To avoid repeating scenes, Sidehum stores number codes of the last 400 songs, without their names.

The first time, nothing is sent before you close the welcome window.

## Common questions

<details>
<summary><b>Does it work with YouTube, Deezer or other players?</b></summary>
<br>

No. Sidehum controls only Spotify, through the media controls of Windows itself, and ignores browsers and other players. The mixer shows the volume of any app with sound.
</details>

<details>
<summary><b>Why does a song have no lyrics?</b></summary>
<br>

Not every song has lyrics on LRCLIB. Some have only the text, without the time of each line. When there are no lyrics, the bar shows a lo-fi scene.
</details>

<details>
<summary><b>The lyrics do not show. How do I turn them on?</b></summary>
<br>

In **Settings → Content**, turn on **Lyrics in the sidebar** or **Lyrics at the top and bottom**, depending on where the bar is.
</details>

<details>
<summary><b>Where is the volume of each app?</b></summary>
<br>

In the sidebar, it is below the song. At the top and at the bottom, it opens with the button next to the Spotify volume. If the bar is low and the button is not there, pull the border to make it taller.

The mixer shows Spotify and the apps that played in the last 5 minutes. Other apps with sound open are under **Show more**. To hide an app, point at its name and click the eye.
</details>

<details>
<summary><b>My headphones or mouse do not show the battery. Why?</b></summary>
<br>

Only Bluetooth devices that report their battery to Windows appear. The color is green above 50%, yellow from 16% to 50% and red up to 15%.
</details>

<details>
<summary><b>The bar does not move or change size. Why?</b></summary>
<br>

It is locked. Click the padlock next to the gear to unlock it.
</details>

<details>
<summary><b>How do I organize the sidebar?</b></summary>
<br>

In **Settings → Content**, you choose which cards appear and bring back the apps you hid from the mixer. In the sidebar itself, the arrow on each card collapses or expands it.
</details>

<details>
<summary><b>How do I change the language?</b></summary>
<br>

Sidehum follows Windows: Portuguese when Windows is in Portuguese, and English in any other language. To choose one, open **Settings → General → Language**.
</details>

<details>
<summary><b>How do I hide the bar and bring it back?</b></summary>
<br>

Use the **–** button next to the gear. To bring it back, click the Sidehum icon near the clock or use the keyboard shortcut, which you record in **Settings → General**.
</details>

## For developers

Made with Electron, React and TypeScript, with a C# helper to talk to Windows. You need Windows 10 1809+ x64, Node.js 22.4+ and PowerShell 5.1+.

```powershell
npm install
npm run dev              # opens in development mode
npm test                 # automated tests
npm run typecheck        # checks the types
npm run build:portable   # builds the portable program in the release folder
```

The tests cover backups, preferences, the first run, settings, languages, the keyboard shortcut, themes and the editor, lyrics, scenes, the cover color, volume and the mixer, batteries, the notice of a new version and the switch to it, dragging and resizing the bar, and changes of position and monitor. Docking to the edge of the screen, with different scales and monitors, has to be checked on Windows.

The texts are in [src/shared/i18n.ts](src/shared/i18n.ts), in both languages.

## License

The source code is available. You can download, use, modify and share Sidehum, as long as you keep the credit to [faelrecords](https://github.com/faelrecords). Selling it is not allowed. The full terms are in [LICENSE](LICENSE) (MIT with the Commons Clause).

<div align="center">
<br>
Independent project, not affiliated with Spotify. Made by <a href="https://github.com/faelrecords">faelrecords</a>.
</div>
