/** Daftar tombol dan panduan kontrol. */
import { Fragment } from 'react';
import { isPhone, isTouchDevice } from '../core/device.ts';
import { CONTROL_GUIDE, ESSENTIALS, phoneRows } from '../input/bindings.ts';
import { useSetup } from './gameContext.ts';
import type { GuideGroup } from '../input/bindings.ts';

/** Pecah label seperti "A D / ← →" menjadi tombol terpisah; label kata seperti "Num 2" atau "Seret mouse" tetap utuh. */
function KeyCaps({ label }: { label: string }) {
  return label.split(' / ').map((choice, index) => {
    const parts = choice.split(' '), caps = parts.every((part) => part.length <= 2) ? parts : [choice];
    return (
      <Fragment key={index}>
        {index > 0 && <span className="key-or">/</span>}
        {caps.map((cap, i) => <kbd key={i}>{cap}</kbd>)}
      </Fragment>
    );
  });
}

export function KeyRows({ rows, className = 'keys' }: { rows: Array<[string, string]>; className?: string }) {
  return (
    <dl className={className}>
      {rows.map(([key, use]) => <div key={key}><dt><KeyCaps label={key} /></dt><dd>{use}</dd></div>)}
    </dl>
  );
}

function Guide({ groups }: { groups: GuideGroup[] }) {
  return (
    <div className="guide">
      {groups.map(({ title, rows }) => <section key={title} className="key-group"><h3>{title}</h3><KeyRows rows={rows} /></section>)}
    </div>
  );
}

/** Kontrol terpenting untuk perangkat yang sedang dipakai. */
export function Essentials() {
  const forDevice = useDeviceRows();
  return <KeyRows rows={forDevice(ESSENTIALS[isTouchDevice() ? 'touch' : 'keyboard'])} className="keys compact" />;
}

/** Di HP, baris kontrol sentuh disesuaikan dengan tata letak HP dan realisme. */
function useDeviceRows() {
  const isRealistic = useSetup().settings.realism === 'realistis';
  return (rows: Array<[string, string]>) => (isPhone() ? phoneRows(rows, isRealistic) : rows);
}

/** Semua kontrol: layar sentuh, atau keyboard ditambah gamepad. */
export function ControlGuide() {
  const forDevice = useDeviceRows();
  if (isTouchDevice()) return <Guide groups={CONTROL_GUIDE.touch.map((group) => ({ ...group, rows: forDevice(group.rows) }))} />;
  return (
    <>
      <Guide groups={CONTROL_GUIDE.keyboard} />
      <details className="guide-more"><summary>Memakai gamepad?</summary><Guide groups={CONTROL_GUIDE.gamepad} /></details>
    </>
  );
}
