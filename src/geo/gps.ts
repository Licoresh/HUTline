export type GpsError = 'denied' | 'unavailable' | 'timeout' | 'unsupported'
export interface GpsFix { lng: number; lat: number; accuracyM: number }
export type GpsAccuracy = 'good' | 'fair' | 'poor'

export const gpsAccuracy = (m: number): GpsAccuracy => (m <= 30 ? 'good' : m <= 100 ? 'fair' : 'poor')
export const gpsErrorKind = (code: number): GpsError => (code === 1 ? 'denied' : code === 3 ? 'timeout' : 'unavailable')

/** One-shot position request. Never watches; only called after the resident taps "Use my location". */
export function requestPosition(
  geo: Pick<Geolocation, 'getCurrentPosition'> | undefined = typeof navigator === 'undefined' ? undefined : navigator.geolocation,
): Promise<GpsFix> {
  return new Promise((resolve, reject) => {
    if (!geo) return reject('unsupported' as GpsError)
    geo.getCurrentPosition(
      (p) => resolve({ lng: p.coords.longitude, lat: p.coords.latitude, accuracyM: Math.round(p.coords.accuracy) }),
      (e) => reject(gpsErrorKind(e.code)),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    )
  })
}
