import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import {
  MILESTONE_LABELS,
  buildProgressSteps,
  currentStepLabel,
  formatEta,
  formatRelativeTime,
} from '../lib/tracking';
import type { ShipmentTracking as TrackingData } from '../types';

const TrackingMap = lazy(() => import('./TrackingMap'));

interface ShipmentTrackingProps {
  shipmentId: string;
  refreshKey: number;
  canShareLocation: boolean;
}

const PING_INTERVAL_MS = 5_000;

export function ShipmentTracking({ shipmentId, refreshKey, canShareLocation }: ShipmentTrackingProps) {
  const [data, setData] = useState<TrackingData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sharing, setSharing] = useState(false);
  const lastPing = useRef(0);

  const fetchTracking = useCallback(async () => {
    try {
      const result = await apiFetch<TrackingData>(`/api/shipments/${shipmentId}/tracking`);
      setData(result);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load live tracking');
    }
  }, [shipmentId]);

  useEffect(() => {
    fetchTracking();
  }, [fetchTracking, refreshKey]);

  useEffect(() => {
    setSharing(false);
    setNotice('');
    lastPing.current = 0;
  }, [shipmentId]);

  const sendPing = useCallback(async (payload: Record<string, unknown>) => {
    try {
      const result = await apiFetch<TrackingData>(`/api/shipments/${shipmentId}/location`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setData(result);
      setError('');
      setNotice('Location shared with the operations team.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share location');
    }
  }, [shipmentId]);

  useEffect(() => {
    if (!sharing || !navigator.geolocation) {
      if (sharing) setNotice('This browser does not support GPS sharing.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (Date.now() - lastPing.current < PING_INTERVAL_MS) return;
        lastPing.current = Date.now();
        void sendPing({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
          speedKph: position.coords.speed === null ? null : position.coords.speed * 3.6,
          heading: position.coords.heading,
          source: 'DRIVER',
        });
      },
      (positionError) => {
        setNotice(positionError.message);
        setSharing(false);
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 15_000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [sharing, sendPing]);

  const sendDemoPing = async () => {
    setNotice('');
    try {
      const result = await apiFetch<TrackingData>(`/api/shipments/${shipmentId}/tracking/simulate`, {
        method: 'POST',
      });
      setData(result);
      setError('');
      setNotice('Demo location advanced along the route.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not simulate a location');
    }
  };

  const steps = data
    ? buildProgressSteps(data.status, data.milestones.map((milestone) => milestone.code), data.progressPercent)
    : [];

  if (!data) {
    return (
      <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs text-slate-500">
        {error || 'Loading live tracking…'}
      </div>
    );
  }

  return (
    <section className="mt-6 rounded-xl border border-slate-200 bg-white" aria-label="Live tracking">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-bold text-navy-900">Live tracking</h4>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-bold text-teal-700">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-live" /> LIVE
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Last update {formatRelativeTime(data.lastLocationAt)} · {data.trail.length} GPS points
          </p>
        </div>
        {canShareLocation && (
          <div className="flex flex-wrap gap-2">
            {sharing ? (
              <button
                type="button"
                onClick={() => setSharing(false)}
                className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                Stop sharing
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSharing(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Share my GPS
              </button>
            )}
            <button
              type="button"
              onClick={sendDemoPing}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Send demo ping
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-5 p-5 lg:grid-cols-[1.25fr_1fr]">
        <Suspense fallback={<div className="h-72 rounded-lg bg-slate-100 animate-pulse" />}>
          <TrackingMap tracking={data} />
        </Suspense>

        <div className="space-y-5">
          <div className="rounded-lg border border-navy-200 bg-navy-50 p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-navy-600">Estimated arrival</p>
            <p className="text-lg font-bold text-navy-900 mt-1" data-testid="tracking-eta">
              {formatEta(data.estimatedArrival, data.etaConfidence)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {data.plannedDistanceKm ? `${data.plannedDistanceKm} km planned · ` : ''}
              {data.travelledKm} km travelled
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-slate-700">{currentStepLabel(steps)}</span>
              <span className="font-bold text-teal-700 tabular-nums" data-testid="tracking-progress">
                {data.progressPercent}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-teal-500 transition-all duration-500" style={{ width: `${data.progressPercent}%` }} />
            </div>
            <ol className="mt-4 space-y-2">
              {steps.map((step) => (
                <li key={step.code} className="flex items-center gap-2 text-[11px]">
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      step.state === 'done'
                        ? 'bg-teal-500 border-teal-500 text-white'
                        : step.state === 'current'
                          ? 'bg-white border-teal-500 text-teal-700'
                          : 'bg-white border-slate-300 text-transparent'
                    }`}
                  >
                    ✓
                  </span>
                  <span className={step.state === 'upcoming' ? 'text-slate-400' : 'text-slate-700 font-medium'}>
                    {step.label}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">Milestones</p>
            <div className="space-y-1.5">
              {data.milestones.slice(-4).reverse().map((milestone) => (
                <div key={milestone.id} className="text-[11px] flex justify-between gap-2">
                  <span className="text-slate-700">{MILESTONE_LABELS[milestone.code]}</span>
                  <span className="text-slate-400">{formatRelativeTime(milestone.occurredAt)}</span>
                </div>
              ))}
              {data.milestones.length === 0 && <p className="text-[11px] text-slate-400">No milestones yet.</p>}
            </div>
          </div>

          {notice && <p className="text-[11px] text-teal-700" role="status">{notice}</p>}
          {error && <p className="text-[11px] text-red-700" role="alert">{error}</p>}
        </div>
      </div>
    </section>
  );
}
