/** Satu siaran ulang: memutar rekaman di atas simulasi, lalu mengembalikannya ke keadaan saat penerbangan berakhir. */
import type { AudioEngine } from '../audio/AudioEngine.ts';
import type { ViewId } from '../render/CameraRig.ts';
import type { SceneRenderer } from '../render/SceneRenderer.ts';
import { blendPose } from '../sim/pose.ts';
import type { Simulation, SimSnapshot } from '../sim/Simulation.ts';
import type { DialogContent } from './DialogController.ts';
import { ReplayPlayer } from './Replay.ts';
import type { FlightRecorder, ReplaySpan } from './Replay.ts';

interface ReplayStage { sim: Simulation; view: SceneRenderer; recorder: FlightRecorder }

export class ReplaySession {
  readonly player: ReplayPlayer;
  /** Dialog hasil yang dibuka lagi setelah siaran ulang. */
  readonly returnTo: DialogContent;
  private readonly stage: ReplayStage;
  private readonly saved: SimSnapshot;
  private readonly savedView: ViewId;

  constructor(stage: ReplayStage, span: ReplaySpan, returnTo: DialogContent) {
    const { sim, view, recorder } = stage;
    this.stage = stage;
    this.returnTo = returnTo;
    this.player = new ReplayPlayer(span);
    this.saved = sim.serialize();
    this.savedView = view.rig.view;
    view.setTrail(recorder.path(span));
    view.rig.setView(recorder.marks.length ? 'tower' : 'chase');
  }

  /** Tampilkan rekaman pada waktu siaran ulang; simulasi hanya dipakai sebagai wadah keadaan, tidak dijalankan. */
  render(dt: number, audio: AudioEngine, rain: number) {
    const { player, stage: { sim, view, recorder } } = this;
    view.markerTarget = null;
    const previous = player.advance(dt);
    if (recorder.marks.some((mark) => mark.time > previous && mark.time <= player.time)) audio.play('chirp', 0.8);
    const { before, after, blend } = recorder.at(player.time);
    sim.restore({ ...this.saved, state: before.state, controls: before.controls });
    view.render(sim, player.isPlaying ? dt * player.speed : 0, blendPose(before.state, after.state, blend));
    audio.update(sim, { isInside: false, isPaused: !player.isPlaying, rain });
  }

  close() {
    const { sim, view } = this.stage;
    sim.restore(this.saved);
    view.setTrail(null);
    view.rig.setView(this.savedView);
  }
}
