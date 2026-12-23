import { useLayoutEffect, useRef } from 'react';

/** Tempelkan kanvas yang digambar Game ke posisi ini. Pembungkusnya `display: contents`, jadi tata letak CSS tetap mengenai kanvasnya. */
export function CanvasSlot({ canvas }: { canvas: HTMLCanvasElement }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    host.current!.append(canvas);
    return () => canvas.remove();
  }, [canvas]);
  return <div ref={host} style={{ display: 'contents' }} />;
}
