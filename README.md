# Kurir Langit

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/yologie/flight-game-2/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/yologie/flight-game-2/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Antar paket antar pulau sebelum gelap. **Kurir Langit** adalah game terbang
kamera-kejar di kepulauan senja: lepas landas dari Pangkalan Senja, tembus
cincin panduan berurutan, lawan angin silang dan embusan, jaga bahan bakar
dan badan pesawat, lalu mendarat di landasan pulau tujuan. Tiga rute dengan
tujuan berbeda — rute santai, paket kilat diburu waktu dengan tangki tidak
penuh, dan landasan batu pendek dengan cincin rendah di atas ombak.

## Cara main

- **W/S atau ↑/↓** — hidung naik/turun · **A/D atau ←/→** — miring & belok
- **Shift/Ctrl** — gas · **Spasi** — rem udara
- **Mouse gerak** — kemudi halus · **Roda mouse** — gas
- **C** — kamera kejar/kokpit · **P** — jeda · **M** — suara · **Enter** — mulai/ulangi

Instrumen lengkap selalu menyala: pita kecepatan dan ketinggian, kompas
heading, ketinggian di atas tanah, kecepatan vertikal, angin, bahan bakar,
badan pesawat, gas, dan peta rute. Terbang terlalu lambat dan pesawat stall;
mendarat terlalu keras dan badan pesawat rusak; kehabisan bahan bakar di
tempat yang salah dan sortie berakhir. Skor dari cincin, kelembutan
pendaratan, sisa bahan bakar dan badan pesawat, serta bonus di bawah waktu par.

## Menjalankan

Game ini statis dan offline — tidak ada build step, tidak ada jaringan,
tidak ada aset eksternal; suara disintesis dengan WebAudio. Sajikan folder
`game/` dengan server statis apa pun lalu buka `index.html`, atau buka
langsung berkasnya di Chrome desktop.

Struktur sumber di `game/src/`, satu tugas per berkas: `config.js` (konstanta
dan rute), `world.js` (kepulauan dan landasan), `aircraft.js` (model
terbang), `missions.js` (mesin status rute dan skor), `render.js` (kamera
kejar dan gambar dunia), `hud.js` (instrumen), `input.js` (keyboard/mouse),
`audio.js` (suara sintesis), `shots.js` (preset tangkapan layar), dan
`main.js` (status game dan loop).

## Hand-in

`main.ts` menyalin `game/` dan `screenshots/` ke direktori output
(`MAKEFUN_OUTPUT_DIR`, atau `/output` di grader) dan menulis `dossier.json`
dengan `buildDossier` dari `vendor/makefun-game.ts`.

## Lisensi

MIT — lihat `LICENSE`.
