import { useState, useEffect, useCallback } from 'react';
import { TelemetryPoint } from '@/types';
import { generateInitialTelemetry } from '@/services/mock/mockData';

export function useTelemetry(initialIntervalSeconds: number = 1) {
  const [points, setPoints] = useState<TelemetryPoint[]>(() => generateInitialTelemetry(20));
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [refreshInterval, setRefreshInterval] = useState<number>(initialIntervalSeconds);
  const [selectedServer, setSelectedServer] = useState<string>('All Servers (48)');
  const [selectedEngine, setSelectedEngine] = useState<string>('All Engines');
  const [timeRange, setTimeRange] = useState<string>('Real-Time (5m)');
  const [lastUpdated, setLastUpdated] = useState<string>('Just now');

  const addTelemetryPoint = useCallback(() => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setPoints((prev) => {
      const last = prev[prev.length - 1];
      const deltaSin = Math.sin(Date.now() / 6000);
      const deltaCos = Math.cos(Date.now() / 8000);

      const newPoint: TelemetryPoint = {
        time: timeStr,
        userCpu: Math.max(10, Math.min(95, Math.round(last.userCpu + (deltaSin * 3) + (Math.random() * 4 - 2)))),
        systemCpu: Math.max(5, Math.min(40, Math.round(last.systemCpu + (deltaCos * 2) + (Math.random() * 2 - 1)))),
        ramUsage: Math.max(30, Math.min(98, Math.round(last.ramUsage + (Math.random() * 1.5 - 0.7)))),
        activeConnections: Math.max(600, Math.min(1950, Math.round(last.activeConnections + (Math.random() * 30 - 15)))),
        idleConnections: Math.round(410 + deltaCos * 40),
        idleInTx: Math.max(10, Math.round(32 + Math.random() * 10)),
        maxPool: 2000,
        qps: Math.max(5000, Math.round(last.qps + (deltaSin * 800) + (Math.random() * 300 - 150))),
        p95Latency: +Math.max(0.4, +(last.p95Latency + (Math.random() * 0.16 - 0.08))).toFixed(2),
        p99Latency: +Math.max(1.2, +(last.p99Latency + (Math.random() * 0.3 - 0.15))).toFixed(2),
        diskUsedGb: +(last.diskUsedGb + 0.02).toFixed(1),
        diskTotalGb: 1500,
        iops: Math.round(28400 + deltaSin * 3200 + (Math.random() * 1000 - 500)),
        networkInMbps: Math.round(420 + deltaSin * 40 + (Math.random() * 20 - 10)),
        networkOutMbps: Math.round(910 + deltaSin * 80 + (Math.random() * 40 - 20)),
      };

      // Keep fixed rolling window of 25 points
      const updated = [...prev.slice(1), newPoint];
      return updated;
    });

    setLastUpdated(now.toLocaleTimeString());
  }, []);

  useEffect(() => {
    if (!isStreaming) return;

    const timer = setInterval(() => {
      addTelemetryPoint();
    }, refreshInterval * 1000);

    return () => clearInterval(timer);
  }, [isStreaming, refreshInterval, addTelemetryPoint]);

  const toggleStream = () => setIsStreaming((prev) => !prev);

  const current = points[points.length - 1] || {
    time: '--',
    userCpu: 42,
    systemCpu: 14,
    ramUsage: 71,
    activeConnections: 1420,
    idleConnections: 420,
    idleInTx: 34,
    maxPool: 2000,
    qps: 15200,
    p95Latency: 1.48,
    p99Latency: 3.92,
    diskUsedGb: 844.2,
    diskTotalGb: 1500,
    iops: 29100,
    networkInMbps: 435,
    networkOutMbps: 924,
  };

  return {
    points,
    current,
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
    forceRefresh: addTelemetryPoint,
  };
}
