import L from 'leaflet';
import { useEffect } from 'react';
import { Circle, MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { ShipmentTracking } from '../types';

const pointIcon = L.divIcon({
  className: 'tracking-marker',
  html: '<span class="tracking-pulse"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const placeIcon = (label: string, tone: 'origin' | 'destination') =>
  L.divIcon({
    className: 'tracking-place',
    html: `<span class="tracking-place-dot ${tone}">${label}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

function MapFocus({ tracking }: { tracking: ShipmentTracking }) {
  const map = useMap();
  const points: [number, number][] = [];

  if (tracking.origin.latitude !== null && tracking.origin.longitude !== null) {
    points.push([tracking.origin.latitude, tracking.origin.longitude]);
  }
  if (tracking.destination.latitude !== null && tracking.destination.longitude !== null) {
    points.push([tracking.destination.latitude, tracking.destination.longitude]);
  }
  tracking.trail.forEach((point) => points.push([point.latitude, point.longitude]));

  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView(points[0], 6);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: 10 });
    }
    // `points` is derived from `tracking` on every render; tracking is the stable dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, tracking.origin.latitude, tracking.origin.longitude, tracking.destination.latitude, tracking.destination.longitude, tracking.trail.length, tracking.latestPoint?.id]);

  return null;
}

export default function TrackingMap({ tracking }: { tracking: ShipmentTracking }) {
  const hasOrigin =
    tracking.origin.latitude !== null && tracking.origin.longitude !== null;
  const hasDestination =
    tracking.destination.latitude !== null && tracking.destination.longitude !== null;
  if (!hasOrigin && !hasDestination && !tracking.latestPoint) {
    return (
      <div className="h-72 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
        No map coordinates yet. Send a GPS ping to see the route.
      </div>
    );
  }

  const center: [number, number] = tracking.latestPoint
    ? [tracking.latestPoint.latitude, tracking.latestPoint.longitude]
    : hasOrigin
      ? [tracking.origin.latitude as number, tracking.origin.longitude as number]
      : [tracking.destination.latitude as number, tracking.destination.longitude as number];

  const trail = tracking.trail.map((point): [number, number] => [point.latitude, point.longitude]);

  return (
    <div className="h-72 rounded-lg overflow-hidden border border-slate-200 bg-slate-100" aria-label="Live shipment map">
      <MapContainer center={center} zoom={5} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapFocus tracking={tracking} />

        {hasOrigin && (
          <Marker
            position={[tracking.origin.latitude as number, tracking.origin.longitude as number]}
            icon={placeIcon('O', 'origin')}
          />
        )}
        {hasDestination && (
          <Marker
            position={[tracking.destination.latitude as number, tracking.destination.longitude as number]}
            icon={placeIcon('D', 'destination')}
          />
        )}
        {trail.length > 1 && <Polyline positions={trail} pathOptions={{ color: '#00B1A4', weight: 4 }} />}
        {tracking.latestPoint && (
          <>
            <Circle
              center={[tracking.latestPoint.latitude, tracking.latestPoint.longitude]}
              radius={Math.max(300, tracking.latestPoint.accuracyMeters ?? 300)}
              pathOptions={{ color: '#00B1A4', fillColor: '#00B1A4', fillOpacity: 0.12 }}
            />
            <Marker
              position={[tracking.latestPoint.latitude, tracking.latestPoint.longitude]}
              icon={pointIcon}
              title="Current shipment location"
            />
          </>
        )}
      </MapContainer>
    </div>
  );
}
