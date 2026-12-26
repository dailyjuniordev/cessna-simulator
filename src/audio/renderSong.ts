/** Merender lagu tema ke buffer: per potongan empat birama, digabung, lalu disatukan warnanya. */
import { createOrchestra } from './orchestra.ts';
import { createSongSamples, SONG_RATE } from './songStudio.ts';
import { BAR } from './themeSong.ts';
import type { Song } from './themeSong.ts';

const CHUNK_BARS = 4;
/** Potongan yang dirender bersamaan. Lebih banyak akan mengganggu pemuatan game di ponsel. */
const WORKERS = 3;
/** Nada terakhir dan gemanya masih terdengar selama ini setelah satu potongan habis (detik). */
const TAIL = 4.5;
/** Lagu yang berulang diputar selama ini sebelum direkam, supaya kompresornya sudah stabil di titik sambungan (detik). */
const LEAD_IN = 1;

const createStereo = (length: number) => new AudioBuffer({ numberOfChannels: 2, length, sampleRate: SONG_RATE });

/** Tambahkan `from` ke `to` mulai dari `start`. Pada lagu yang berulang, ekornya menyambung ke awal. */
function mixInto(to: AudioBuffer, from: AudioBuffer, start: number, isLooping: boolean) {
  for (let channel = 0; channel < 2; channel++) {
    const target = to.getChannelData(channel), data = from.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      const at = start + i;
      if (at < target.length) target[at] += data[i];
      else if (isLooping) target[at % target.length] += data[i];
      else break;
    }
  }
}

/** Kurangi bas, cerahkan, dan ratakan bagian yang terlalu keras. */
async function master(song: AudioBuffer, isLooping: boolean) {
  const lead = isLooping ? LEAD_IN * SONG_RATE : 0, ctx = new OfflineAudioContext(2, lead + song.length, SONG_RATE);
  const source = ctx.createBufferSource(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), compressor = ctx.createDynamicsCompressor(), level = ctx.createGain();
  low.type = 'lowshelf'; low.frequency.value = 200; low.gain.value = -3;
  high.type = 'highshelf'; high.frequency.value = 2600; high.gain.value = 5;
  compressor.threshold.value = -8; compressor.ratio.value = 3; compressor.attack.value = 0.02; compressor.release.value = 0.3;
  level.gain.value = 0.8;
  source.buffer = song; source.loop = isLooping;
  source.connect(low).connect(high).connect(compressor).connect(level).connect(ctx.destination);
  source.start(0, isLooping ? song.duration - LEAD_IN : 0);
  const output = await ctx.startRendering();
  if (!lead) return output;
  const loop = createStereo(song.length);
  for (let channel = 0; channel < 2; channel++) loop.copyToChannel(output.getChannelData(channel).subarray(lead), channel);
  return loop;
}

export async function renderSong({ bars, isLooping, writeBar }: Song) {
  const samples = createSongSamples(), song = createStereo(Math.round((bars * BAR + (isLooping ? 0 : TAIL)) * SONG_RATE));
  const starts = Array.from({ length: Math.ceil(bars / CHUNK_BARS) }, (_, i) => i * CHUNK_BARS);
  const work = async () => {
    for (let first = starts.shift(); first !== undefined; first = starts.shift()) {
      const count = Math.min(CHUNK_BARS, bars - first), ctx = new OfflineAudioContext(2, Math.ceil((count * BAR + TAIL) * SONG_RATE), SONG_RATE), orchestra = createOrchestra(ctx, samples);
      for (let i = 0; i < count; i++) writeBar(orchestra, first + i, i * BAR);
      mixInto(song, await ctx.startRendering(), Math.round(first * BAR * SONG_RATE), isLooping);
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, work));
  return master(song, isLooping);
}
