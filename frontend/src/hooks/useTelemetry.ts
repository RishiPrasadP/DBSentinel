import { useState, useEffect, useCallback } from 'react';
import { TelemetryPoint } from '@/types';
import { apiClient, ApiError } from '@/services/api/apiClient';

export function useTelemetry(initialIntervalSeconds: number = 5) {
  const [points, setPoints] = useState<TelemetryPoint[]>([]);
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [refreshInterval, setRefreshInterval] = useState<number>(initialIntervalSeconds);
  const [selectedServer, setSelectedServer] = useState<string>('All Servers');
  const [selectedEngine, setSelectedEngine] = useState<string>('All Engines');
  const [timeRange, setTimeRange] = useState<string>('1h');
  const [lastUpdated, setLastUpdated] = useState<string>('Never');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isStale, setIsStale] = useState<boolean>(false);

  const fetchTelemetry = useCallback(async () => {
    try {
      const rangeParam =
        timeRange === 'Real-Time (5m)' ? '15m' : timeRange;
      const targetParam =
        selectedServer && !selectedServer.startsWith('All') ? selectedServer : 'fleet';
      const targetType = targetParam === 'fleet' ? 'database' : 'server';

      const res = await apiClient.get<any>(
        `/metrics/timeseries?target_id=${encodeURIComponent(targetParam)}&target_type=${targetType}&time_range=${encodeURIComponent(rangeParam)}`
      );
      const rawPoints: any[] = res.data?.points || [];
      const mapped: TelemetryPoint[] = rawPoints.map((p) => {
        const dt = p.timestamp ? new Date(p.timestamp) : new Date();
        return {
          time: dt.toLocaleTimeString('en-US', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          userCpu: p.cpu_percent ?? 0,
          systemCpu: 0,
          ramUsage: p.memory_percent ?? 0,
          activeConnections: p.active_connections ?? 0,
          idleConnections: 0,
          idleInTx: 0,
          maxPool: 0,
          qps: p.qps ?? 0,
          p95Latency: p.latency_ms ?? 0,
          p99Latency: 0,
          diskUsedGb: 0,
          diskTotalGb: 0,
          iops: 0,
          networkInMbps: 0,
          networkOutMbps: 0,
        };
      });

      setPoints(mapped);
      setIsStale(Boolean(res.data?.is_stale));
      setLastUpdated(
        res.data?.last_collected_at
          ? new Date(res.data.last_collected_at).toLocaleTimeString()
          : 'No metrics yet'
      );
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail
          : 'Unable to fetch telemetry from backend.'
      );
      setIsStale(true);
    } finally {
      setIsLoading(false);
    }
  }, [timeRange, selectedServer]);

  useEffect(() => {
    fetchTelemetry();
  }, [fetchTelemetry]);

  useEffect(() => {
    if (!isStreaming) return;
    const timer = setInterval(() => {
      fetchTelemetry();
    }, refreshInterval * 1000);
    return () => clearInterval(timer);
  }, [isStreaming, refreshInterval, fetchTelemetry]);

  const toggleStream = () => setIsStreaming((prev) => !prev);

  const current: TelemetryPoint | null =
    points.length > 0 ? points[points.length - 1] : null;

  return {
    points,
    current,
    hasData: points.length > 0,
    isLoading,
    error,
    isStale,
    isStreaming,
    toggleStream,
    refreshInterval,
    setRefreshInterval,
    selectedServer,
    setSelectedServer,
    selectedEngine,
    setSelectedEngine,
    timeRange,
    setTimeRange,
    lastUpdated,
    forceRefresh: fetchTelemetry,
  };
}
