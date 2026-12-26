import { useEffect, useState } from 'react';

const MECCA = { lat: 21.4225, lon: 39.8262 };

function toRad(d: number) { return (d * Math.PI) / 180; }
function toDeg(r: number) { return (r * 180) / Math.PI; }

function qiblaBearing(lat: number, lon: number): number {
  const φ1 = toRad(lat);
  const φ2 = toRad(MECCA.lat);
  const Δλ = toRad(MECCA.lon - lon);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function QiblaPage() {
  const [loc, setLoc] = useState<{ lat: number; lon: number } | null>(null);
  const [bearing, setBearing] = useState<number | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');

  useEffect(() => {
    if (!navigator.geolocation) {
      setError('الموقع غير مدعوم في هذا المتصفح.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLoc({ lat: latitude, lon: longitude });
        setBearing(qiblaBearing(latitude, longitude));
        setPermission('granted');
        try {
          localStorage.setItem('elquraanelkareem:qibla:last', JSON.stringify({ lat: latitude, lon: longitude }));
        } catch (err) {
          console.warn(err);
          // Ignore storage failures.
        }
      },
      () => {
        // Fall back to the last known location so the page works offline.
        try {
          const raw = localStorage.getItem('elquraanelkareem:qibla:last');
          if (raw) {
            const cached = JSON.parse(raw);
            if (cached && typeof cached.lat === 'number' && typeof cached.lon === 'number') {
              setLoc({ lat: cached.lat, lon: cached.lon });
              setBearing(qiblaBearing(cached.lat, cached.lon));
              setPermission('granted');
              setError('يُستخدم آخر موقع محفوظ (غير متصل).');
              return;
            }
          }
        } catch (err) {
          console.warn(err);
          // Ignore storage failures.
        }
        setError('تعذّر الحصول على الموقع. فعّل خدمات الموقع.');
        setPermission('denied');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  useEffect(() => {
    const handler = (e: DeviceOrientationEvent) => {
      let h: number | null = null;
      const anyE = e as DeviceOrientationEvent & { webkitCompassHeading?: number };
      if (typeof anyE.webkitCompassHeading === 'number') h = anyE.webkitCompassHeading;
      else if (e.alpha !== null) h = (360 - e.alpha) % 360;
      if (h !== null) setHeading(h);
    };
    window.addEventListener('deviceorientationabsolute', handler as EventListener, true);
    window.addEventListener('deviceorientation', handler as EventListener, true);
    return () => {
      window.removeEventListener('deviceorientationabsolute', handler as EventListener, true);
      window.removeEventListener('deviceorientation', handler as EventListener, true);
    };
  }, []);

  const arrowRotation = bearing !== null && heading !== null ? bearing - heading : 0;

  return (
    <div className="qibla-page">
      <h2>القبلة</h2>
      {error && <p className="qibla-error">{error}</p>}
      {loc && bearing !== null && (
        <>
          <p className="qibla-bearing">اتجاه القبلة: {Math.round(bearing)}°</p>
          <div className="qibla-compass" aria-label="بوصلة القبلة">
            <div className="qibla-arrow" style={{ transform: `rotate(${arrowRotation}deg)` }}>↑</div>
          </div>
          <p className="qibla-hint">
            {heading === null
              ? 'حرّك الجهاز لمعايرة البوصلة. على iOS قد تحتاج السماح للحركة.'
              : 'وجّه السهم نحو القبلة.'}
          </p>
          <p className="qibla-coords">الموقع: {loc.lat.toFixed(3)}, {loc.lon.toFixed(3)}</p>
        </>
      )}
      {permission === 'unknown' && !error && <p>جارٍ تحديد الموقع…</p>}
    </div>
  );
}
