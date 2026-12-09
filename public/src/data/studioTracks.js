export const STUDIO_TRACKS = [
  {
    id: 'studio-amber-vinyl',
    title: 'Luz de Travertino',
    artist: 'Estudio Sonora · Sesión 01',
    album: 'Arquitectura en Vinilo',
    genre: 'Lo-Fi Rhodes',
    source: 'studio',
    duration: 168,
    bpm: 78,
    cover: '/covers/cover_amber_vinyl.png',
    preset: 'rhodes-lofi',
    chords: [
      [53, 57, 60, 64], // Fmaj7
      [52, 55, 59, 62], // Em7
      [50, 53, 57, 60], // Dm7
      [48, 52, 55, 59], // Cmaj7
    ],
    bass: [41, 40, 38, 36],
    melody: [
      { step: 0, note: 69, len: 2 },
      { step: 3, note: 72, len: 1 },
      { step: 4, note: 71, len: 2 },
      { step: 7, note: 67, len: 1 },
      { step: 8, note: 69, len: 2 },
      { step: 11, note: 65, len: 1 },
      { step: 12, note: 64, len: 3 },
    ],
  },
  {
    id: 'studio-midnight-keys',
    title: 'Teclas de Medianoche',
    artist: 'Estudio Sonora · Sesión 02',
    album: 'Tungsteno Nocturno',
    genre: 'Neo-Soul Eléctrico',
    source: 'studio',
    duration: 184,
    bpm: 72,
    cover: '/covers/cover_midnight_keys.png',
    preset: 'ambient-pad',
    chords: [
      [51, 55, 58, 62], // Ebmaj7
      [48, 51, 55, 58], // Cm7
      [53, 56, 60, 63], // Fm7
      [55, 58, 62, 65], // Gm7
    ],
    bass: [39, 36, 41, 43],
    melody: [
      { step: 1, note: 70, len: 2 },
      { step: 4, note: 67, len: 2 },
      { step: 6, note: 65, len: 2 },
      { step: 9, note: 68, len: 2 },
      { step: 12, note: 72, len: 3 },
    ],
  },
  {
    id: 'studio-coastal-tape',
    title: 'Bruma de Basalto',
    artist: 'Estudio Sonora · Sesión 03',
    album: 'Cinta Costera',
    genre: 'Downtempo Melódico',
    source: 'studio',
    duration: 176,
    bpm: 84,
    cover: '/covers/cover_coastal_tape.png',
    preset: 'coastal-arp',
    chords: [
      [50, 54, 57, 61], // Dmaj7
      [47, 50, 54, 57], // Bm7
      [52, 55, 59, 62], // Em7
      [45, 49, 52, 55], // A7
    ],
    bass: [38, 35, 40, 33],
    melody: [
      { step: 0, note: 74, len: 1.5 },
      { step: 2, note: 73, len: 1.5 },
      { step: 4, note: 71, len: 2 },
      { step: 8, note: 69, len: 1.5 },
      { step: 10, note: 71, len: 1.5 },
      { step: 12, note: 67, len: 3 },
    ],
  },
  {
    id: 'studio-botanical-dub',
    title: 'Sombra de Estuco',
    artist: 'Estudio Sonora · Sesión 04',
    album: 'Jardín de Arcilla',
    genre: 'Dub Orgánico',
    source: 'studio',
    duration: 192,
    bpm: 80,
    cover: '/covers/cover_botanical_dub.png',
    preset: 'dub-chill',
    chords: [
      [49, 52, 56, 59], // C#m7
      [47, 51, 54, 57], // B6
      [45, 49, 52, 56], // Amaj7
      [44, 47, 51, 54], // G#m7
    ],
    bass: [37, 35, 33, 32],
    melody: [
      { step: 0, note: 68, len: 1 },
      { step: 3, note: 71, len: 1.5 },
      { step: 6, note: 68, len: 1 },
      { step: 9, note: 66, len: 2 },
      { step: 13, note: 64, len: 2 },
    ],
  },
  {
    id: 'studio-nordic-ambient',
    title: 'Horizonte de Pinos',
    artist: 'Estudio Sonora · Sesión 05',
    album: 'Niebla Temprana',
    genre: 'Ambient Calmo',
    source: 'studio',
    duration: 210,
    bpm: 64,
    cover: '/covers/cover_nordic_ambient.png',
    preset: 'nordic-drone',
    chords: [
      [48, 55, 60, 62], // Csus2
      [45, 52, 57, 60], // Am7
      [53, 57, 60, 67], // Fadd9
      [50, 55, 57, 62], // Dm11
    ],
    bass: [36, 33, 41, 38],
    melody: [
      { step: 1, note: 72, len: 3 },
      { step: 5, note: 74, len: 3 },
      { step: 9, note: 76, len: 3 },
      { step: 13, note: 72, len: 3 },
    ],
  },
  {
    id: 'studio-analog-pulse',
    title: 'Pulso de Latón',
    artist: 'Estudio Sonora · Sesión 06',
    album: 'Circuito Analógico',
    genre: 'Synth Calido',
    source: 'studio',
    duration: 162,
    bpm: 92,
    cover: '/covers/cover_analog_pulse.png',
    preset: 'analog-groove',
    chords: [
      [50, 53, 57, 60], // Dm7
      [55, 58, 62, 65], // Gm7
      [53, 57, 60, 64], // Fmaj7
      [52, 55, 58, 62], // Em7b5
    ],
    bass: [38, 43, 41, 40],
    melody: [
      { step: 0, note: 69, len: 1 },
      { step: 2, note: 72, len: 1 },
      { step: 4, note: 70, len: 1.5 },
      { step: 7, note: 69, len: 1 },
      { step: 8, note: 65, len: 1.5 },
      { step: 11, note: 67, len: 1 },
      { step: 12, note: 69, len: 2.5 },
    ],
  },
];
