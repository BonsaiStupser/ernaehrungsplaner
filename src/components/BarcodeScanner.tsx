import { useEffect, useRef, useState } from 'react';

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

/** Strichcodes auf Lebensmitteln */
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

/**
 * Eingebauter BarcodeDetector (Chrome auf Android), sonst zxing-wasm (iPhone/Safari, Firefox).
 * Die WASM-Datei wird mit der App ausgeliefert (nicht vom CDN) und ist damit auch offline da.
 */
async function createDetector(): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: any }).BarcodeDetector;
  if (Native) {
    try {
      const supported: string[] = await Native.getSupportedFormats();
      const formats = FORMATS.filter((f) => supported.includes(f));
      if (formats.length) return new Native({ formats }) as Detector;
    } catch {
      // weiter mit zxing-wasm
    }
  }
  const [{ BarcodeDetector, setZXingModuleOverrides }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  setZXingModuleOverrides({
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
  });
  return new BarcodeDetector({ formats: FORMATS as never }) as Detector;
}

function cameraError(e: unknown): string {
  const name = (e as Error)?.name;
  if (typeof window !== 'undefined' && !window.isSecureContext)
    return 'Die Kamera funktioniert nur über https – z. B. in der Web-App auf GitHub Pages.';
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Kein Zugriff auf die Kamera. In den Einstellungen des Browsers erlauben oder den Barcode eintippen.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Keine Kamera gefunden.';
  if (name === 'NotReadableError') return 'Die Kamera wird gerade von einer anderen App benutzt.';
  return 'Die Kamera ließ sich nicht starten. Barcode bitte eintippen.';
}

/** Kamerabild mit Barcode-Erkennung; nach dem ersten Treffer wird die Kamera gestoppt. Barcode auch eintippbar. */
export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const callback = useRef(onDetected);
  useEffect(() => {
    callback.current = onDetected;
  }, [onDetected]);
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const video = videoRef.current;
      if (stopped || !video) return stop();
      video.srcObject = stream;
      await video.play();
      const detector = await createDetector();
      if (stopped) return;
      setStatus('scanning');
      const tick = async () => {
        if (stopped) return;
        if (video.readyState >= 2) {
          try {
            const hit = (await detector.detect(video)).find((c) => /^\d{8,14}$/.test(c.rawValue));
            if (hit && !stopped) {
              stop();
              navigator.vibrate?.(60);
              callback.current(hit.rawValue);
              return;
            }
          } catch {
            // einzelnes Bild nicht lesbar: weiter mit dem nächsten
          }
        }
        timer = setTimeout(tick, 150);
      };
      void tick();
    })().catch((e) => {
      if (stopped) return;
      stop();
      setStatus('error');
      setError(cameraError(e));
    });
    return stop;
  }, []);

  const code = manual.replace(/\D/g, '');
  return (
    <div className="scanner">
      {status !== 'error' && (
        <div className="scanner__view">
          <video ref={videoRef} className="scanner__video" playsInline muted autoPlay aria-label="Kamerabild" />
          <span className="scanner__frame" aria-hidden="true" />
          <p className="scanner__status" aria-live="polite">
            {status === 'starting' ? 'Kamera startet …' : 'Barcode in den Rahmen halten'}
          </p>
        </div>
      )}
      {error && (
        <p className="callout callout--warn" role="alert">
          {error}
        </p>
      )}
      <form
        className="scanner__manual"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length >= 8) onDetected(code);
        }}
      >
        <label htmlFor="barcode-manual">Barcode eintippen</label>
        <div className="move-form__row">
          <input
            id="barcode-manual"
            inputMode="numeric"
            autoComplete="off"
            placeholder="z. B. 4061458…"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
          />
          <button type="submit" className="btn" disabled={code.length < 8}>
            Suchen
          </button>
        </div>
      </form>
    </div>
  );
}
