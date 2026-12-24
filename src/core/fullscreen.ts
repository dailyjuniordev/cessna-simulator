/** Layar penuh dan kunci mendatar untuk HP. Gagal dengan tenang di browser yang tidak mendukung, seperti Safari di iPhone. */
type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

/**
 * Harus dipanggil dari ketukan pemain: permintaan layar penuh dijalankan sebelum `await` pertama.
 * @param useFullscreen `false` hanya mencoba mengunci arah, yang tetap berhasil di aplikasi terpasang
 */
export async function enterLandscape(useFullscreen: boolean) {
  const root = document.documentElement;
  try {
    if (useFullscreen && !document.fullscreenElement && root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as LockableOrientation | undefined)?.lock?.('landscape');
  } catch { /* tidak didukung atau ditolak pemain */ }
}
