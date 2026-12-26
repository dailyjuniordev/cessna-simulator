/** Pengaturan: penerbangan, kontrol, tampilan dan suara, serta sumber data. Dipakai di menu utama dan di menu Jeda. */
import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { REALISM } from '../config/assists.ts';
import { isPhone } from '../core/device.ts';
import { install, installState } from '../core/pwa.ts';
import { isStatsAvailable, isStatsEnabled, setStatsEnabled } from '../core/stats.ts';
import { load, save } from '../core/storage.ts';
import { KEY_SENSITIVITY } from '../input/bindings.ts';
import { AuthorLink } from './AuthorLink.tsx';
import { useGame, useSetup } from './gameContext.ts';
import { GraphicsPicker } from './Graphics.tsx';
import { Segments, labelled } from './Segments.tsx';

/** @param isFlying dari menu Jeda: realisme dikunci dan sumber data disembunyikan */
export function Settings({ isFlying = false }: { isFlying?: boolean }) {
  const game = useGame(), { settings } = useSetup();
  const [isBriefing, setBriefing] = useState(() => load('briefing', true));
  const [isFullscreen, setFullscreen] = useState(() => load('fullscreen', true));
  const [isStatsOn, setStatsOn] = useState(isStatsEnabled);
  const [sound, setSound] = useState(() => game.sound);
  const { canInstall } = useSyncExternalStore(installState.subscribe, installState.get);
  const volumeId = useId();
  const realism = REALISM[settings.realism];

  useEffect(() => { setBriefing(load('briefing', true)); setSound(game.sound); }, [game, isFlying]);

  const changeSound = (patch: Partial<typeof sound>) => { game.setSound(patch); setSound(game.sound); };
  const showControls = () => game.showControls(isFlying ? () => game.showSettings() : undefined);

  return (
    <div className="settings">
      <section id="settings-flight" className="settings-group">
        <h2 className="menu-label">Penerbangan</h2>
        <div className="setting">
          <h3>Realisme</h3>
          {isFlying ? (
            <p className="locked-setting"><b>{realism.label}</b> Terkunci selama terbang. Ubah dari menu utama.</p>
          ) : (
            <Segments options={labelled(REALISM)} value={settings.realism} onPick={(value) => game.configure({ realism: value })} />
          )}
          <p className="note">{realism.note}</p>
          {realism.autoTrim && !isFlying && (
            <label className="option-toggle">
              <input type="checkbox" checked={settings.autoTrim} onChange={(event) => game.configure({ autoTrim: event.target.checked })} />
              <span>Trim otomatis <small>Lepas stik dan kecepatan ditahan. Matikan untuk mengatur trim sendiri.</small></span>
            </label>
          )}
        </div>
        <label className="option-toggle">
          <input type="checkbox" checked={isBriefing} onChange={(event) => { setBriefing(event.target.checked); save('briefing', event.target.checked); }} />
          <span>Briefing sebelum terbang <small>Ringkasan misi dan cuaca sebelum mulai.</small></span>
        </label>
      </section>

      <section className="settings-group">
        <h2 className="menu-label">Kontrol</h2>
        <div className="setting keyboard-only">
          <h3>Kepekaan keyboard</h3>
          <Segments options={labelled(KEY_SENSITIVITY)} value={settings.keys} onPick={(keys) => game.configure({ keys })} />
          <p className="note">{(KEY_SENSITIVITY[settings.keys] ?? KEY_SENSITIVITY.normal).note}</p>
        </div>
        <button type="button" className="settings-button" onClick={showControls}>Lihat kontrol</button>
      </section>

      <section className="settings-group">
        <h2 className="menu-label">Tampilan dan suara</h2>
        <div className="setting graphics">
          <h3>Grafis</h3>
          <GraphicsPicker />
        </div>
        <div className="setting">
          <label className="option-toggle">
            <input type="checkbox" checked={!sound.isMuted} onChange={(event) => changeSound({ isMuted: !event.target.checked })} />
            <span>Suara <small>Mesin, angin, ban, dan klik saklar.</small></span>
          </label>
          <label className="volume" htmlFor={volumeId}>
            <span>Volume <output>{`${Math.round(sound.volume * 100)}%`}</output></span>
            <input id={volumeId} type="range" min="0" max="100" step="5" value={Math.round(sound.volume * 100)} disabled={sound.isMuted} onChange={(event) => changeSound({ volume: Number(event.target.value) / 100 })} />
          </label>
        </div>
        {isPhone() && (
          <label className="option-toggle">
            <input type="checkbox" checked={isFullscreen} onChange={(event) => { setFullscreen(event.target.checked); save('fullscreen', event.target.checked); }} />
            <span>Layar penuh saat terbang <small>Menyembunyikan bilah browser dan mengunci layar mendatar, bila browser mendukung.</small></span>
          </label>
        )}
      </section>

      {!isFlying && (
        <section className="settings-group">
          <h2 className="menu-label">Tentang</h2>
          <div>
            <p>Dibuat oleh <AuthorLink /></p>
            <p className="note">Kodenya ditulis bersama Claude Opus 5.5 dan 5.6.</p>
          </div>
          {canInstall && (
            <div className="setting">
              <button type="button" className="settings-button" onClick={() => void install()}>Pasang di perangkat</button>
              <p className="note">Mengudara bisa dibuka seperti aplikasi dan dimainkan tanpa internet di daerah yang pernah kamu kunjungi.</p>
            </div>
          )}
          {isStatsAvailable && (
            <label className="option-toggle">
              <input type="checkbox" checked={isStatsOn} onChange={(event) => { setStatsOn(event.target.checked); setStatsEnabled(event.target.checked); }} />
              <span>Statistik anonim <small>Menghitung misi yang dimainkan dan hasilnya, serta jenis browser dan perangkat, bahasa, negara, dan situs asal, lewat GoatCounter. Tanpa cookie dan nama, dan alamat IP tidak disimpan.</small></span>
            </label>
          )}
          <details className="credits">
            <summary>Sumber data</summary>
            <p>Medan: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. Organisasi pengelola program Copernicus tidak bertanggung jawab atas penggunaan data ini.</p>
            <p>Tutupan lahan: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
            <p>Bandara dan navaid: <a href="https://ourairports.com/data/">OurAirports</a>. Posisi gedung, rumah, dan pohon dibuat acak. Bukan untuk navigasi atau pelatihan sungguhan.</p>
          </details>
          <details className="credits">
            <summary>Perangkat lunak</summary>
            <p><a href="https://threejs.org/">Three.js</a>: © 2010-2026 three.js authors, lisensi MIT.</p>
            <p><a href="https://react.dev/">React</a>: © Meta Platforms, Inc. and affiliates, lisensi MIT.</p>
          </details>
        </section>
      )}
    </div>
  );
}
