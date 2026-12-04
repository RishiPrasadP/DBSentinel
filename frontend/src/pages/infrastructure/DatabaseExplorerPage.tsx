import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '@/services/api/apiClient';
import { explorerApi } from '@/services/api/explorerApi';
import {
  ChangeMonitoringResponse,
  DatabaseDiscoveryResponse,
  DatabaseOverviewResponse,
  DiscoveredDatabaseItem,
  ExplorerConnectionSummary,
  ExplorerObjectItem,
  FieldTypeNode,
  IndexInfo,
  ObjectSchemaResponse,
  RecordDetailResponse,
  RecordListResponse,
} from '@/types/explorer';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ModalHeader, ModalLayout } from '@/components/ui';
import { EmptyStateCard, ErrorStateBanner } from '@/components/ui/EmptyStateCard';
import { useToast } from '@/context/ToastContext';

type ExplorerTab = 'overview' | 'records' | 'schema' | 'indexes' | 'changes';

function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function engineShortBadge(engine: string): string {
  const lower = (engine || '').toLowerCase();
  if (lower.includes('mongo')) return 'MG';
  if (lower.includes('postgres')) return 'PG';
  if (lower.includes('mariadb')) return 'MA';
  if (lower.includes('mysql')) return 'MY';
  if (lower.includes('sqlserver') || lower.includes('mssql')) return 'MS';
  return 'DB';
}

function formatCellPreview(val: any): string {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'object') {
    const raw = JSON.stringify(val);
    return raw.length > 72 ? `${raw.slice(0, 69)}...` : raw;
  }
  const s = String(val);
  return s.length > 72 ? `${s.slice(0, 69)}...` : s;
}

const FieldTreeRows: React.FC<{ nodes: FieldTypeNode[]; depth?: number }> = ({
  nodes,
  depth = 0,
}) => {
  return (
    <>
      {nodes.map((node) => (
        <React.Fragment key={node.path}>
          <tr className="border-t border-theme-border hover:bg-theme-subtle/50 text-xs">
            <td className="px-4 py-2.5 font-mono text-theme-text">
              <div className="flex items-center gap-1.5" style={{ paddingLeft: `${depth * 18}px` }}>
                {node.is_nested && (
                  <span className="material-symbols-outlined text-[14px] text-blue-500">
                    account_tree
                  </span>
                )}
                {node.is_array && !node.is_nested && (
                  <span className="material-symbols-outlined text-[14px] text-amber-500">
                    data_array
                  </span>
                )}
                <span className="font-semibold">{node.name}</span>
                {depth > 0 && (
                  <span className="text-[10px] text-theme-muted">({node.path})</span>
                )}
              </div>
            </td>
            <td className="px-3 py-2.5">
              <div className="flex flex-wrap gap-1">
                {node.types.map((t) => (
                  <span
                    key={t}
                    className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 font-mono text-[10px] font-semibold"
                  >
                    {t}
                  </span>
                ))}
                {node.is_array && node.array_element_types.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-mono text-[10px]">
                    [{node.array_element_types.join(' | ')}]
                  </span>
                )}
              </div>
            </td>
            <td className="px-3 py-2.5 text-center">
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  node.nullable
                    ? 'bg-theme-subtle text-theme-muted'
                    : 'bg-emerald-500/10 text-emerald-500'
                }`}
              >
                {node.nullable ? 'Optional' : 'Required (Sampled)'}
              </span>
            </td>
            <td className="px-3 py-2.5 text-right font-mono text-theme-muted">
              {node.occurrence_count} / {node.sample_count}
            </td>
          </tr>
          {node.children && node.children.length > 0 && (
            <FieldTreeRows nodes={node.children} depth={depth + 1} />
          )}
        </React.Fragment>
      ))}
    </>
  );
};

export const DatabaseExplorerPage: React.FC = () => {
  const { connectionId: routeConnId } = useParams<{ connectionId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  // Sidebar & Navigation State
  const [connections, setConnections] = useState<ExplorerConnectionSummary[]>([]);
  const [loadingConns, setLoadingConns] = useState(true);
  const [selectedConnId, setSelectedConnId] = useState<string>(routeConnId || '');
  const [discoveryByConn, setDiscoveryByConn] = useState<Record<string, DatabaseDiscoveryResponse>>({});
  const [discoveringConnId, setDiscoveringConnId] = useState<string | null>(null);

  const [selectedDbName, setSelectedDbName] = useState<string>(searchParams.get('db') || '');
  const [objects, setObjects] = useState<ExplorerObjectItem[]>([]);
  const [schemas, setSchemas] = useState<string[]>([]);
  const [loadingObjects, setLoadingObjects] = useState(false);
  const [objectSearch, setObjectSearch] = useState('');
  const [schemaFilter, setSchemaFilter] = useState<string>('');

  const [selectedObject, setSelectedObject] = useState<ExplorerObjectItem | null>(null);
  const [activeTab, setActiveTab] = useState<ExplorerTab>('overview');

  // Main Content States
  const [overview, setOverview] = useState<DatabaseOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  const [schemaData, setSchemaData] = useState<ObjectSchemaResponse | null>(null);
  const [loadingSchema, setLoadingSchema] = useState(false);

  const [indexes, setIndexes] = useState<IndexInfo[]>([]);
  const [loadingIndexes, setLoadingIndexes] = useState(false);

  const [recordsData, setRecordsData] = useState<RecordListResponse | null>(null);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [recordSearch, setRecordSearch] = useState('');
  const [sortBy, setSortBy] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [filterField, setFilterField] = useState('');
  const [filterValue, setFilterValue] = useState('');

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [recordDetail, setRecordDetail] = useState<RecordDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [changesData, setChangesData] = useState<ChangeMonitoringResponse | null>(null);
  const [loadingChanges, setLoadingChanges] = useState(false);
  const [capturingSnapshot, setCapturingSnapshot] = useState(false);
  const [changeOpFilter, setChangeOpFilter] = useState('ALL');
  const [changeSearch, setChangeSearch] = useState('');
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const [mainError, setMainError] = useState<string | null>(null);

  // 1. Load configured connections
  const loadConnections = useCallback(async () => {
    setLoadingConns(true);
    try {
      const res = await explorerApi.listConnections();
      const list = Array.isArray(res?.data) ? res.data : [];
      setConnections(list);
      setSelectedConnId((prev) => {
        if (routeConnId && list.some((c) => c.id === routeConnId)) return routeConnId;
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id || '';
      });
    } catch (err) {
      setMainError(err instanceof ApiError ? err.detail : 'Failed to load database connections.');
    } finally {
      setLoadingConns(false);
    }
  }, [routeConnId]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections]);

  const selectedConn = useMemo(
    () => connections.find((c) => c.id === selectedConnId) || null,
    [connections, selectedConnId]
  );

  // 2. Discover accessible databases for selected connection
  const runDiscovery = useCallback(
    async (connId: string, refresh = false) => {
      if (!connId) return;
      setDiscoveringConnId(connId);
      setMainError(null);
      try {
        const res = await explorerApi.discoverDatabases(connId, refresh);
        const disc = res.data;
        setDiscoveryByConn((prev) => ({ ...prev, [connId]: disc }));

        if (refresh) {
          addToast(
            disc.connection_status === 'connected' ? 'Discovery Refreshed' : 'Discovery Notice',
            disc.status_message,
            disc.connection_status === 'connected' ? 'success' : 'warning'
          );
          void loadConnections();
        }

        const firstAccessible =
          disc.databases.find((d) => d.accessible && !['local', 'config'].includes(d.name)) ||
          disc.databases.find((d) => d.accessible) ||
          disc.databases[0];

        setSelectedDbName((prevDb) => {
          if (prevDb && disc.databases.some((d) => d.name === prevDb && d.accessible)) {
            return prevDb;
          }
          return firstAccessible?.name || '';
        });
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : 'Database discovery failed.';
        setMainError(msg);
      } finally {
        setDiscoveringConnId(null);
      }
    },
    [addToast, loadConnections]
  );

  useEffect(() => {
    if (selectedConnId) {
      void runDiscovery(selectedConnId, false);
    }
  }, [selectedConnId, runDiscovery]);

  const currentDiscovery = discoveryByConn[selectedConnId] || null;

  // 3. Load overview & object list when a discovered database is selected
  const loadDatabaseWorkspace = useCallback(
    async (connId: string, dbName: string) => {
      if (!connId || !dbName) return;
      setLoadingOverview(true);
      setLoadingObjects(true);
      setMainError(null);
      try {
        const [ovRes, objRes] = await Promise.all([
          explorerApi.getDatabaseOverview(connId, dbName),
          explorerApi.listObjects(connId, dbName),
        ]);
        setOverview(ovRes.data);
        setObjects(objRes.data?.objects || []);
        setSchemas(objRes.data?.schemas || []);
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : `Unable to explore database '${dbName}'.`;
        setMainError(msg);
        setOverview(null);
        setObjects([]);
      } finally {
        setLoadingOverview(false);
        setLoadingObjects(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedConnId && selectedDbName) {
      setSelectedObject(null);
      setSchemaFilter('');
      setPage(1);
      setSortBy('');
      setFilterField('');
      setFilterValue('');
      void loadDatabaseWorkspace(selectedConnId, selectedDbName);
    }
  }, [selectedConnId, selectedDbName, loadDatabaseWorkspace]);

  // 4. Load object schema, indexes, and records when an object is selected
  const loadSchemaAndIndexes = useCallback(
    async (connId: string, dbName: string, obj: ExplorerObjectItem) => {
      setLoadingSchema(true);
      setLoadingIndexes(true);
      setMainError(null);
      try {
        const [schRes, idxRes] = await Promise.all([
          explorerApi.getObjectSchema(connId, dbName, obj.name, obj.schema_name || undefined),
          explorerApi.listIndexes(connId, dbName, obj.name, obj.schema_name || undefined),
        ]);
        setSchemaData(schRes.data);
        setIndexes(idxRes.data?.indexes || schRes.data?.indexes || []);
      } catch (err) {
        setMainError(err instanceof ApiError ? err.detail : 'Failed to introspect schema.');
      } finally {
        setLoadingSchema(false);
        setLoadingIndexes(false);
      }
    },
    []
  );

  const loadRecords = useCallback(
    async (connId: string, dbName: string, obj: ExplorerObjectItem, targetPage = page) => {
      setLoadingRecords(true);
      setMainError(null);
      try {
        const res = await explorerApi.listRecords(connId, dbName, obj.name, {
          schema: obj.schema_name || undefined,
          page: targetPage,
          page_size: pageSize,
          search: recordSearch.trim() || undefined,
          sort_by: sortBy || undefined,
          sort_dir: sortDir,
          filter_field: filterField || undefined,
          filter_value: filterValue.trim() || undefined,
        });
        setRecordsData(res.data);
      } catch (err) {
        setMainError(err instanceof ApiError ? err.detail : 'Failed to fetch records.');
      } finally {
        setLoadingRecords(false);
      }
    },
    [page, pageSize, recordSearch, sortBy, sortDir, filterField, filterValue]
  );

  useEffect(() => {
    if (selectedConnId && selectedDbName && selectedObject) {
      void loadSchemaAndIndexes(selectedConnId, selectedDbName, selectedObject);
    }
  }, [selectedConnId, selectedDbName, selectedObject, loadSchemaAndIndexes]);

  useEffect(() => {
    if (selectedConnId && selectedDbName && selectedObject && activeTab === 'records') {
      void loadRecords(selectedConnId, selectedDbName, selectedObject, page);
    }
  }, [selectedConnId, selectedDbName, selectedObject, activeTab, page, pageSize, sortBy, sortDir, loadRecords]);

  // 5. Load Change Monitoring events when Changes tab selected
  const loadChanges = useCallback(async (connId: string, dbName?: string) => {
    if (!connId) return;
    setLoadingChanges(true);
    try {
      const res = await explorerApi.getChanges(connId, dbName || undefined);
      setChangesData(res.data);
    } catch (err) {
      setMainError(err instanceof ApiError ? err.detail : 'Failed to load change activity.');
    } finally {
      setLoadingChanges(false);
    }
  }, []);

  useEffect(() => {
    if (selectedConnId && activeTab === 'changes') {
      void loadChanges(selectedConnId, selectedDbName || undefined);
    }
  }, [selectedConnId, selectedDbName, activeTab, loadChanges]);

  const handleCaptureSnapshot = async () => {
    if (!selectedConnId) return;
    setCapturingSnapshot(true);
    try {
      const res = await explorerApi.captureSnapshot(selectedConnId, selectedDbName || undefined);
      setChangesData(res.data);
      addToast(
        'Snapshot Captured',
        `Captured live baseline snapshot (${res.data.events.length} observed events).`,
        'success'
      );
    } catch (err) {
      addToast('Snapshot Failed', err instanceof ApiError ? err.detail : 'Unable to capture snapshot.', 'error');
    } finally {
      setCapturingSnapshot(false);
    }
  };

  const handleOpenRecordDetail = async (row: Record<string, any>) => {
    if (!selectedConnId || !selectedDbName || !selectedObject) return;
    const pkCol = recordsData?.primary_key_fields?.[0] || (selectedConn?.engine === 'mongodb' ? '_id' : undefined);
    const idCandidate =
      (pkCol && row[pkCol] !== undefined ? String(row[pkCol]) : undefined) ??
      (row._id !== undefined ? String(row._id) : undefined) ??
      (row.id !== undefined ? String(row.id) : undefined);

    if (!idCandidate) {
      setRecordDetail({
        connection_id: selectedConnId,
        database_name: selectedDbName,
        schema_name: selectedObject.schema_name,
        object_name: selectedObject.name,
        engine: selectedConn?.engine || '',
        record_id: 'preview',
        found: true,
        record: row,
        field_types: Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v])),
      });
      setDetailModalOpen(true);
      return;
    }

    setDetailModalOpen(true);
    setLoadingDetail(true);
    try {
      const res = await explorerApi.getRecordDetail(
        selectedConnId,
        selectedDbName,
        selectedObject.name,
        idCandidate,
        selectedObject.schema_name || undefined,
        pkCol
      );
      setRecordDetail(res.data);
    } catch {
      setRecordDetail({
        connection_id: selectedConnId,
        database_name: selectedDbName,
        schema_name: selectedObject.schema_name,
        object_name: selectedObject.name,
        engine: selectedConn?.engine || '',
        record_id: idCandidate,
        found: true,
        record: row,
        field_types: Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v])),
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSelectConnection = (connId: string) => {
    setSelectedConnId(connId);
    setSelectedDbName('');
    setSelectedObject(null);
    setActiveTab('overview');
    navigate(`/explorer/${connId}`);
  };

  const handleSelectObject = (obj: ExplorerObjectItem) => {
    setSelectedObject(obj);
    setPage(1);
    setSortBy('');
    setFilterField('');
    setFilterValue('');
    setRecordSearch('');
    setActiveTab('records');
  };

  const filteredObjects = useMemo(() => {
    return objects.filter((o) => {
      if (schemaFilter && o.schema_name !== schemaFilter) return false;
      if (objectSearch.trim()) {
        const q = objectSearch.trim().toLowerCase();
        return (
          o.name.toLowerCase().includes(q) ||
          (o.schema_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [objects, schemaFilter, objectSearch]);

  const groupedObjects = useMemo(() => {
    const groups: Record<string, ExplorerObjectItem[]> = {};
    for (const o of filteredObjects) {
      const g = o.schema_name || 'Collections';
      groups[g] = groups[g] || [];
      groups[g].push(o);
    }
    return groups;
  }, [filteredObjects]);

  const filteredChanges = useMemo(() => {
    if (!changesData) return [];
    return changesData.events.filter((ev) => {
      if (changeOpFilter !== 'ALL' && ev.operation_type !== changeOpFilter) return false;
      if (changeSearch.trim()) {
        const q = changeSearch.trim().toLowerCase();
        return (
          (ev.database_name || '').toLowerCase().includes(q) ||
          (ev.object_name || '').toLowerCase().includes(q) ||
          (ev.operation_type || '').toLowerCase().includes(q) ||
          (ev.record_id || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [changesData, changeOpFilter, changeSearch]);

  const handleRefreshActive = () => {
    if (!selectedConnId) return;
    if (activeTab === 'changes') {
      void loadChanges(selectedConnId, selectedDbName || undefined);
    } else if (selectedObject && activeTab === 'records') {
      void loadRecords(selectedConnId, selectedDbName, selectedObject, page);
    } else if (selectedObject && (activeTab === 'schema' || activeTab === 'indexes')) {
      void loadSchemaAndIndexes(selectedConnId, selectedDbName, selectedObject);
    } else if (selectedDbName) {
      void loadDatabaseWorkspace(selectedConnId, selectedDbName);
    } else {
      void runDiscovery(selectedConnId, true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-theme-muted mb-1">
            <Link to="/databases" className="hover:text-blue-500 font-semibold flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]">database</span>
              Databases
            </Link>
            <span>/</span>
            <span className="text-theme-text font-semibold">Interactive Explorer</span>
            {selectedConn && (
              <>
                <span>/</span>
                <span className="text-theme-text font-semibold">{selectedConn.name}</span>
              </>
            )}
            {selectedDbName && (
              <>
                <span>/</span>
                <span className="text-blue-500 font-mono font-bold">{selectedDbName}</span>
              </>
            )}
            {selectedObject && (
              <>
                <span>/</span>
                <span className="text-theme-text font-mono font-bold">
                  {selectedObject.schema_name ? `${selectedObject.schema_name}.` : ''}
                  {selectedObject.name}
                </span>
              </>
            )}
          </div>
          <h1 className="text-xl lg:text-2xl font-bold text-theme-text tracking-tight flex items-center gap-2">
            <span>Database Discovery &amp; Explorer</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 uppercase tracking-wider">
              Read-Only Safe Mode
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {selectedConnId && (
            <button
              type="button"
              onClick={() => void runDiscovery(selectedConnId, true)}
              disabled={discoveringConnId === selectedConnId}
              className="h-9 px-3 rounded-xl border border-theme-border bg-theme-card hover:bg-theme-subtle text-theme-text font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <span className={`material-symbols-outlined text-[17px] text-blue-500 ${discoveringConnId === selectedConnId ? 'animate-spin' : ''}`}>
                sync
              </span>
              <span>Rediscover DBs</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRefreshActive}
            className="h-9 px-3 rounded-xl border border-theme-border bg-theme-card hover:bg-theme-subtle text-theme-text font-semibold flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]">refresh</span>
            <span>Refresh View</span>
          </button>
          <Link
            to="/databases"
            className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 shadow-xs"
          >
            <span className="material-symbols-outlined text-[17px]">dns</span>
            <span>Manage Connections</span>
          </Link>
        </div>
      </div>

      {connections.length === 0 && !loadingConns ? (
        <EmptyStateCard
          icon="explore"
          title="No database connections configured yet"
          description="Register a MongoDB, PostgreSQL, or MySQL/MariaDB connection using localhost, an IP address, or a connection URI to discover databases and inspect schemas interactively."
          primaryAction={{
            label: 'Register Database Connection',
            icon: 'add_circle',
            onClick: () => navigate('/databases'),
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT HIERARCHICAL SIDEBAR */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-theme-card border border-theme-border rounded-xl shadow-card overflow-hidden flex flex-col max-h-[calc(100vh-175px)]">
            {/* 1. Configured Connections */}
            <div className="p-3 border-b border-theme-border bg-theme-subtle/40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-theme-muted">
                  Configured Connections ({connections.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar pr-0.5">
                {connections.map((conn) => {
                  const isActive = conn.id === selectedConnId;
                  return (
                    <button
                      key={conn.id}
                      type="button"
                      onClick={() => handleSelectConnection(conn.id)}
                      className={`w-full text-left p-2 rounded-lg border transition-all flex items-center justify-between gap-2 ${
                        isActive
                          ? 'bg-blue-500/12 border-blue-500/35 text-theme-text'
                          : 'bg-theme-base/40 border-theme-border hover:bg-theme-subtle text-theme-secondary'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-md bg-blue-500/15 text-blue-500 font-bold text-[10px] flex items-center justify-center flex-shrink-0">
                          {engineShortBadge(conn.engine)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate text-theme-text">{conn.name}</div>
                          <div className="text-[10px] font-mono text-theme-muted truncate">
                            {conn.host}:{conn.port}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-2 h-2 rounded-full flex-shrink-0 ${
                          conn.health === 'healthy'
                            ? 'bg-emerald-500'
                            : conn.health === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Discovered Databases */}
            <div className="p-3 border-b border-theme-border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-theme-muted">
                  Discovered Databases
                </span>
                {discoveringConnId === selectedConnId && (
                  <span className="text-[10px] text-blue-500 font-semibold">Scanning...</span>
                )}
              </div>
              {!currentDiscovery ? (
                <p className="text-xs text-theme-muted py-2">Select a connection to discover accessible databases.</p>
              ) : currentDiscovery.databases.length === 0 ? (
                <p className="text-xs text-amber-500 py-1">{currentDiscovery.status_message}</p>
              ) : (
                <div className="space-y-1 max-h-44 overflow-y-auto custom-scrollbar pr-0.5">
                  {currentDiscovery.databases.map((d: DiscoveredDatabaseItem) => {
                    const activeDb = d.name === selectedDbName;
                    return (
                      <button
                        key={d.name}
                        type="button"
                        disabled={!d.accessible}
                        onClick={() => {
                          setSelectedDbName(d.name);
                          setSearchParams({ db: d.name });
                          setActiveTab('overview');
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                          !d.accessible
                            ? 'opacity-50 cursor-not-allowed text-theme-muted'
                            : activeDb
                            ? 'bg-blue-600 text-white font-semibold'
                            : 'hover:bg-theme-subtle text-theme-text'
                        }`}
                        title={d.access_note || d.name}
                      >
                        <span className="flex items-center gap-1.5 min-w-0 truncate font-mono">
                          <span className="material-symbols-outlined text-[15px]">
                            {d.accessible ? 'database' : 'lock'}
                          </span>
                          <span className="truncate">{d.name}</span>
                        </span>
                        <span className={`text-[10px] font-mono flex-shrink-0 ${activeDb ? 'text-blue-100' : 'text-theme-muted'}`}>
                          {d.object_count !== null && d.object_count !== undefined ? `${d.object_count}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Expandable Tables / Collections */}
            <div className="p-3 flex-1 overflow-y-auto custom-scrollbar space-y-2 min-h-[200px]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-theme-muted">
                  {selectedConn?.engine === 'mongodb' ? 'Collections' : 'Tables & Views'} ({filteredObjects.length})
                </span>
              </div>
              <input
                type="text"
                value={objectSearch}
                onChange={(e) => setObjectSearch(e.target.value)}
                placeholder="Filter tables / collections..."
                className="w-full h-8 px-2.5 rounded-lg bg-theme-base border border-theme-border text-xs text-theme-text focus:outline-none focus:border-blue-500"
              />
              {schemas.length > 1 && (
                <select
                  value={schemaFilter}
                  onChange={(e) => setSchemaFilter(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg bg-theme-base border border-theme-border text-xs text-theme-text"
                >
                  <option value="">All Schemas ({schemas.length})</option>
                  {schemas.map((s) => (
                    <option key={s} value={s}>
                      Schema: {s}
                    </option>
                  ))}
                </select>
              )}

              {loadingObjects ? (
                <p className="text-xs text-theme-muted py-3">Loading objects...</p>
              ) : filteredObjects.length === 0 ? (
                <p className="text-xs text-theme-muted py-3">
                  {selectedDbName ? 'No matching tables or collections found.' : 'Select a database above.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {Object.entries(groupedObjects).map(([groupName, groupItems]) => (
                    <div key={groupName} className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-theme-muted px-1 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px]">folder_open</span>
                        <span>{groupName}</span>
                      </div>
                      {groupItems.map((obj) => {
                        const isObjActive =
                          selectedObject?.name === obj.name &&
                          selectedObject?.schema_name === obj.schema_name;
                        return (
                          <button
                            key={`${obj.schema_name || ''}.${obj.name}`}
                            type="button"
                            onClick={() => handleSelectObject(obj)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                              isObjActive
                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 font-semibold'
                                : 'hover:bg-theme-subtle text-theme-text'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0 truncate font-mono">
                              <span className="material-symbols-outlined text-[14px] text-theme-muted">
                                {obj.object_type === 'view' ? 'visibility' : obj.object_type.includes('collection') ? 'dataset' : 'table_rows'}
                              </span>
                              <span className="truncate">{obj.name}</span>
                            </span>
                            {obj.approx_rows !== null && obj.approx_rows !== undefined && (
                              <span className="text-[10px] font-mono text-theme-muted flex-shrink-0">
                                {obj.approx_rows.toLocaleString()}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* RIGHT MAIN EXPLORER WORKSPACE */}
          <section className="lg:col-span-8 xl:col-span-9 space-y-4">
            {mainError && <ErrorStateBanner message={mainError} onRetry={handleRefreshActive} />}

            {currentDiscovery && currentDiscovery.connection_status !== 'connected' && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[18px] mt-0.5">warning</span>
                <div>
                  <div className="font-bold">Connection Discovery Status: {currentDiscovery.connection_status}</div>
                  <p className="mt-0.5">{currentDiscovery.status_message}</p>
                </div>
              </div>
            )}

            {/* Tabs Navigation Bar */}
            <div className="bg-theme-card border border-theme-border rounded-xl shadow-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 border-b border-theme-border bg-theme-subtle/30">
                <div className="flex overflow-x-auto text-xs">
                  {(
                    [
                      { id: 'overview', label: 'Database Overview', icon: 'dashboard' },
                      { id: 'records', label: selectedConn?.engine === 'mongodb' ? 'Documents' : 'Records', icon: 'table_view' },
                      { id: 'schema', label: 'Schema & Structure', icon: 'schema' },
                      { id: 'indexes', label: 'Indexes', icon: 'bolt' },
                      { id: 'changes', label: 'Activity & Changes', icon: 'history' },
                    ] as Array<{ id: ExplorerTab; label: string; icon: string }>
                  ).map((t) => {
                    const needsObj = t.id === 'records' || t.id === 'schema' || t.id === 'indexes';
                    const disabled = needsObj && !selectedObject;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setActiveTab(t.id)}
                        className={`px-3.5 py-3 font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                          activeTab === t.id
                            ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                            : disabled
                            ? 'border-transparent text-theme-muted/50 cursor-not-allowed'
                            : 'border-transparent text-theme-muted hover:text-theme-text'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedConn && (
                  <div className="flex items-center gap-2 py-2 text-[11px]">
                    <span className="font-mono text-theme-muted">
                      {selectedConn.host}:{selectedConn.port}
                    </span>
                    <StatusBadge status={selectedConn.health} size="sm" />
                  </div>
                )}
              </div>

              <div className="p-4 lg:p-5">
                {/* TAB 1: OVERVIEW */}
                {activeTab === 'overview' && (
                  <div className="space-y-5">
                    {loadingOverview ? (
                      <p className="text-xs text-theme-muted">Loading database telemetry &amp; catalog summary...</p>
                    ) : overview ? (
                      <>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border">
                            <span className="text-[11px] text-theme-muted font-semibold">
                              {overview.engine === 'mongodb' ? 'Collections' : 'Tables / Views'}
                            </span>
                            <div className="text-xl font-bold text-theme-text mt-1 tabular-nums">
                              {overview.object_count}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border">
                            <span className="text-[11px] text-theme-muted font-semibold">Total Indexes</span>
                            <div className="text-xl font-bold text-theme-text mt-1 tabular-nums">
                              {overview.index_count}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border">
                            <span className="text-[11px] text-theme-muted font-semibold">Data Size</span>
                            <div className="text-xl font-bold text-theme-text mt-1 tabular-nums">
                              {formatBytes(overview.total_size_bytes)}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border">
                            <span className="text-[11px] text-theme-muted font-semibold">Approx. Records</span>
                            <div className="text-xl font-bold text-theme-text mt-1 tabular-nums">
                              {overview.approx_records.toLocaleString()}
                            </div>
                          </div>
                        </div>

                        {/* Quick Objects Table */}
                        <div>
                          <h3 className="text-sm font-bold text-theme-text mb-2">
                            {overview.engine === 'mongodb' ? 'Collections' : 'Tables & Views'} in{' '}
                            <span className="font-mono text-blue-500">{overview.database_name}</span>
                          </h3>
                          {filteredObjects.length === 0 ? (
                            <p className="text-xs text-theme-muted">No collections or tables found in this database.</p>
                          ) : (
                            <div className="border border-theme-border rounded-xl overflow-x-auto">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-theme-subtle text-theme-muted text-[11px] uppercase">
                                  <tr>
                                    <th className="px-4 py-2.5">Name</th>
                                    <th className="px-3 py-2.5">Type</th>
                                    <th className="px-3 py-2.5 text-right">Approx Rows</th>
                                    <th className="px-3 py-2.5 text-right">Size</th>
                                    <th className="px-3 py-2.5 text-right">Indexes</th>
                                    <th className="px-4 py-2.5 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-theme-border">
                                  {filteredObjects.map((o) => (
                                    <tr
                                      key={`${o.schema_name || ''}.${o.name}`}
                                      className="hover:bg-theme-subtle/50"
                                    >
                                      <td className="px-4 py-2.5 font-mono font-semibold text-theme-text">
                                        {o.schema_name ? `${o.schema_name}.` : ''}
                                        {o.name}
                                        {o.has_validation_rules && (
                                          <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 text-[10px]">
                                            Validator
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3 py-2.5 text-theme-muted capitalize">{o.object_type}</td>
                                      <td className="px-3 py-2.5 text-right font-mono text-theme-text">
                                        {o.approx_rows !== null && o.approx_rows !== undefined
                                          ? o.approx_rows.toLocaleString()
                                          : '—'}
                                      </td>
                                      <td className="px-3 py-2.5 text-right font-mono text-theme-muted">
                                        {formatBytes(o.size_bytes)}
                                      </td>
                                      <td className="px-3 py-2.5 text-right font-mono text-theme-muted">
                                        {o.index_count ?? '—'}
                                      </td>
                                      <td className="px-4 py-2.5 text-right">
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handleSelectObject(o)}
                                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold"
                                          >
                                            Browse
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedObject(o);
                                              setActiveTab('schema');
                                            }}
                                            className="px-2.5 py-1 rounded-lg border border-theme-border hover:bg-theme-subtle text-theme-text text-[11px] font-semibold"
                                          >
                                            Schema
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-theme-muted">
                        Select an accessible database from the left sidebar to inspect its overview, objects, schemas, and records.
                      </p>
                    )}
                  </div>
                )}

                {/* TAB 2: RECORDS / DOCUMENTS VIEWER */}
                {activeTab === 'records' && selectedObject && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        value={recordSearch}
                        onChange={(e) => setRecordSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            setPage(1);
                            void loadRecords(selectedConnId, selectedDbName, selectedObject, 1);
                          }
                        }}
                        placeholder="Search records or _id..."
                        className="h-9 px-3 rounded-xl bg-theme-base border border-theme-border text-xs text-theme-text min-w-[200px] flex-1"
                      />
                      <select
                        value={filterField}
                        onChange={(e) => setFilterField(e.target.value)}
                        className="h-9 px-2.5 rounded-xl bg-theme-base border border-theme-border text-xs text-theme-text"
                      >
                        <option value="">Filter field...</option>
                        {(recordsData?.columns || []).map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      {filterField && (
                        <input
                          type="text"
                          value={filterValue}
                          onChange={(e) => setFilterValue(e.target.value)}
                          placeholder="Filter value..."
                          className="h-9 px-3 rounded-xl bg-theme-base border border-theme-border text-xs text-theme-text w-36"
                        />
                      )}
                      <select
                        value={sortBy}
                        onChange={(e) => {
                          setSortBy(e.target.value);
                          setPage(1);
                        }}
                        className="h-9 px-2.5 rounded-xl bg-theme-base border border-theme-border text-xs text-theme-text"
                      >
                        <option value="">Default Sort</option>
                        {(recordsData?.columns || []).map((c) => (
                          <option key={c} value={c}>
                            Sort: {c}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                        className="h-9 px-3 rounded-xl border border-theme-border bg-theme-base text-xs font-semibold text-theme-text flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                        </span>
                        <span>{sortDir.toUpperCase()}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPage(1);
                          void loadRecords(selectedConnId, selectedDbName, selectedObject, 1);
                        }}
                        className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                      >
                        Apply
                      </button>
                    </div>

                    {loadingRecords ? (
                      <p className="text-xs text-theme-muted py-6">Querying read-only paginated slice...</p>
                    ) : !recordsData || recordsData.records.length === 0 ? (
                      <EmptyStateCard
                        icon="dataset"
                        title="No matching records or documents"
                        description="Try clearing search/filter constraints or switching to another table or collection."
                      />
                    ) : (
                      <>
                        <div className="border border-theme-border rounded-xl overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-theme-subtle text-theme-muted text-[11px]">
                              <tr>
                                {recordsData.columns.slice(0, 8).map((col) => (
                                  <th key={col} className="px-3 py-2.5 font-mono font-bold whitespace-nowrap">
                                    {col}
                                    {recordsData.primary_key_fields.includes(col) && (
                                      <span className="ml-1 text-[9px] text-amber-500">PK</span>
                                    )}
                                  </th>
                                ))}
                                <th className="px-3 py-2.5 text-right whitespace-nowrap">JSON</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-theme-border">
                              {recordsData.records.map((row, idx) => (
                                <tr
                                  key={String(row._id ?? row.id ?? idx)}
                                  onClick={() => void handleOpenRecordDetail(row)}
                                  className="hover:bg-blue-500/8 cursor-pointer transition-colors"
                                >
                                  {recordsData.columns.slice(0, 8).map((col) => (
                                    <td
                                      key={col}
                                      className="px-3 py-2 font-mono text-[11px] text-theme-text max-w-[220px] truncate"
                                      title={typeof row[col] === 'object' ? JSON.stringify(row[col]) : String(row[col] ?? '')}
                                    >
                                      {formatCellPreview(row[col])}
                                    </td>
                                  ))}
                                  <td className="px-3 py-2 text-right">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleOpenRecordDetail(row);
                                      }}
                                      className="px-2 py-1 rounded bg-theme-subtle hover:bg-blue-500/15 text-blue-500 font-semibold text-[11px]"
                                    >
                                      Inspect
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Pagination Footer */}
                        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-theme-muted">
                          <div>
                            Page <strong className="text-theme-text">{recordsData.page}</strong> • Showing{' '}
                            <strong className="text-theme-text">{recordsData.records.length}</strong> records
                            {recordsData.total_count !== null && recordsData.total_count !== undefined && (
                              <span>
                                {' '}
                                ({recordsData.is_approximate_total ? '~' : ''}
                                {recordsData.total_count.toLocaleString()} total)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={pageSize}
                              onChange={(e) => {
                                setPageSize(Number(e.target.value));
                                setPage(1);
                              }}
                              className="h-8 px-2 rounded-lg bg-theme-base border border-theme-border text-xs text-theme-text"
                            >
                              {[10, 25, 50, 100].map((sz) => (
                                <option key={sz} value={sz}>
                                  {sz} / page
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={page <= 1}
                              onClick={() => setPage((p) => Math.max(1, p - 1))}
                              className="h-8 px-3 rounded-lg border border-theme-border bg-theme-base disabled:opacity-40 text-theme-text font-semibold"
                            >
                              Previous
                            </button>
                            <button
                              type="button"
                              disabled={!recordsData.has_next}
                              onClick={() => setPage((p) => p + 1)}
                              className="h-8 px-3 rounded-lg border border-theme-border bg-theme-base disabled:opacity-40 text-theme-text font-semibold"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* TAB 3: SCHEMA & RELATIONSHIPS */}
                {activeTab === 'schema' && selectedObject && (
                  <div className="space-y-5">
                    {loadingSchema ? (
                      <p className="text-xs text-theme-muted">Introspecting schema &amp; constraints...</p>
                    ) : schemaData ? (
                      <>
                        {/* Stats strip */}
                        <div className="flex flex-wrap gap-3 text-xs">
                          <div className="px-3 py-2 rounded-lg bg-theme-base border border-theme-border">
                            <span className="text-theme-muted">Object Type:</span>{' '}
                            <strong className="text-theme-text capitalize">{schemaData.object_type}</strong>
                          </div>
                          <div className="px-3 py-2 rounded-lg bg-theme-base border border-theme-border">
                            <span className="text-theme-muted">Approx Count:</span>{' '}
                            <strong className="text-theme-text font-mono">
                              {schemaData.approx_count !== null && schemaData.approx_count !== undefined
                                ? schemaData.approx_count.toLocaleString()
                                : '—'}
                            </strong>
                          </div>
                          {Object.entries(schemaData.stats || {}).map(([k, v]) => (
                            <div key={k} className="px-3 py-2 rounded-lg bg-theme-base border border-theme-border">
                              <span className="text-theme-muted">{k}:</span>{' '}
                              <strong className="text-theme-text font-mono">
                                {k.includes('bytes') ? formatBytes(Number(v)) : String(v)}
                              </strong>
                            </div>
                          ))}
                        </div>

                        {/* MongoDB Dynamic Field Tree & Validation Rules */}
                        {schemaData.engine === 'mongodb' && (
                          <div className="space-y-4">
                            <div>
                              <h3 className="text-sm font-bold text-theme-text mb-2">
                                Inferred Document Structure ({schemaData.sampled_documents} documents sampled)
                              </h3>
                              <div className="border border-theme-border rounded-xl overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead className="bg-theme-subtle text-theme-muted text-[11px] uppercase">
                                    <tr>
                                      <th className="px-4 py-2.5">Field / Nested Path</th>
                                      <th className="px-3 py-2.5">Data Types</th>
                                      <th className="px-3 py-2.5 text-center">Presence</th>
                                      <th className="px-3 py-2.5 text-right">Frequency</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    <FieldTreeRows nodes={schemaData.fields} />
                                  </tbody>
                                </table>
                              </div>
                            </div>

                            <div className="p-4 rounded-xl bg-theme-base border border-theme-border">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-theme-muted mb-2">
                                Collection Validation Rules
                              </h4>
                              {schemaData.validation_rules ? (
                                <pre className="text-xs font-mono text-theme-text overflow-x-auto bg-theme-card p-3 rounded-lg border border-theme-border">
                                  {JSON.stringify(schemaData.validation_rules, null, 2)}
                                </pre>
                              ) : (
                                <p className="text-xs text-theme-muted">No schema validation rules configured on this collection.</p>
                              )}
                            </div>
                          </div>
                        )}

                        {/* SQL Columns, Constraints, and Visual Foreign-Key Relationships */}
                        {schemaData.engine !== 'mongodb' && (
                          <div className="space-y-5">
                            <div>
                              <h3 className="text-sm font-bold text-theme-text mb-2">Columns &amp; Keys</h3>
                              <div className="border border-theme-border rounded-xl overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead className="bg-theme-subtle text-theme-muted text-[11px] uppercase">
                                    <tr>
                                      <th className="px-4 py-2.5">#</th>
                                      <th className="px-3 py-2.5">Column</th>
                                      <th className="px-3 py-2.5">Data Type</th>
                                      <th className="px-3 py-2.5">Keys</th>
                                      <th className="px-3 py-2.5">Nullable</th>
                                      <th className="px-3 py-2.5">Default</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-theme-border">
                                    {schemaData.columns.map((col) => (
                                      <tr key={col.name} className="hover:bg-theme-subtle/50">
                                        <td className="px-4 py-2 text-theme-muted font-mono">{col.ordinal_position}</td>
                                        <td className="px-3 py-2 font-mono font-semibold text-theme-text">{col.name}</td>
                                        <td className="px-3 py-2 font-mono text-blue-500">{col.data_type}</td>
                                        <td className="px-3 py-2">
                                          <div className="flex gap-1">
                                            {col.is_primary_key && (
                                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold">
                                                PK
                                              </span>
                                            )}
                                            {col.is_foreign_key && (
                                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-500 text-[10px] font-bold">
                                                FK
                                              </span>
                                            )}
                                            {col.is_unique && !col.is_primary_key && (
                                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                                                UQ
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        <td className="px-3 py-2 text-theme-muted">{col.nullable ? 'YES' : 'NO'}</td>
                                        <td className="px-3 py-2 font-mono text-[11px] text-theme-muted">
                                          {col.default_value ?? '—'}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>

                            {/* Visual Relationships Map */}
                            <div className="p-4 rounded-xl bg-theme-base border border-theme-border space-y-3">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-theme-muted">
                                Foreign-Key Relationships ({schemaData.foreign_keys.length})
                              </h4>
                              {schemaData.foreign_keys.length === 0 ? (
                                <p className="text-xs text-theme-muted">No outbound foreign-key relationships on this table.</p>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  {schemaData.foreign_keys.map((fk) => (
                                    <div
                                      key={`${fk.constraint_name}-${fk.source_column}`}
                                      className="p-3 rounded-xl bg-theme-card border border-theme-border flex items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="font-mono">
                                        <div className="font-bold text-theme-text">{fk.source_table}</div>
                                        <div className="text-purple-500">{fk.source_column}</div>
                                      </div>
                                      <div className="flex flex-col items-center text-[10px] text-theme-muted">
                                        <span className="material-symbols-outlined text-[18px] text-blue-500">
                                          arrow_forward
                                        </span>
                                        <span>{fk.on_delete || 'RESTRICT'}</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const targetObj = objects.find(
                                            (o) =>
                                              o.name === fk.target_table &&
                                              (!fk.target_schema || o.schema_name === fk.target_schema)
                                          );
                                          if (targetObj) handleSelectObject(targetObj);
                                        }}
                                        className="font-mono text-right hover:underline"
                                      >
                                        <div className="font-bold text-blue-500">
                                          {fk.target_schema ? `${fk.target_schema}.` : ''}
                                          {fk.target_table}
                                        </div>
                                        <div className="text-amber-500">{fk.target_column}</div>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Table Constraints */}
                            {schemaData.constraints.length > 0 && (
                              <div>
                                <h4 className="text-xs font-bold uppercase tracking-wider text-theme-muted mb-2">
                                  Constraints ({schemaData.constraints.length})
                                </h4>
                                <div className="space-y-1.5">
                                  {schemaData.constraints.map((c) => (
                                    <div
                                      key={c.name}
                                      className="p-2.5 rounded-lg bg-theme-base border border-theme-border text-xs flex flex-wrap items-center justify-between gap-2"
                                    >
                                      <div className="flex items-center gap-2">
                                        <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 font-bold text-[10px]">
                                          {c.constraint_type}
                                        </span>
                                        <span className="font-mono font-semibold text-theme-text">{c.name}</span>
                                      </div>
                                      <span className="font-mono text-[11px] text-theme-muted">
                                        {c.definition || c.columns.join(', ')}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    ) : null}
                  </div>
                )}

                {/* TAB 4: INDEXES */}
                {activeTab === 'indexes' && selectedObject && (
                  <div className="space-y-3">
                    {loadingIndexes ? (
                      <p className="text-xs text-theme-muted">Loading index definitions...</p>
                    ) : indexes.length === 0 ? (
                      <EmptyStateCard
                        icon="bolt"
                        title="No indexes reported"
                        description="No custom indexes were returned for this table or collection."
                      />
                    ) : (
                      <div className="border border-theme-border rounded-xl overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-theme-subtle text-theme-muted text-[11px] uppercase">
                            <tr>
                              <th className="px-4 py-2.5">Index Name</th>
                              <th className="px-3 py-2.5">Columns / Keys</th>
                              <th className="px-3 py-2.5">Type</th>
                              <th className="px-3 py-2.5">Flags</th>
                              <th className="px-4 py-2.5 text-right">Size</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-theme-border">
                            {indexes.map((ix) => (
                              <tr key={ix.name} className="hover:bg-theme-subtle/50">
                                <td className="px-4 py-2.5 font-mono font-semibold text-theme-text">{ix.name}</td>
                                <td className="px-3 py-2.5 font-mono text-[11px] text-theme-text">
                                  {JSON.stringify(ix.key_spec || ix.columns)}
                                </td>
                                <td className="px-3 py-2.5 font-mono text-theme-muted">{ix.index_type || 'btree'}</td>
                                <td className="px-3 py-2.5">
                                  <div className="flex gap-1">
                                    {ix.is_primary && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold">
                                        PRIMARY
                                      </span>
                                    )}
                                    {ix.is_unique && (
                                      <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-500 text-[10px] font-bold">
                                        UNIQUE
                                      </span>
                                    )}
                                    {ix.is_sparse && (
                                      <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-500 text-[10px] font-bold">
                                        SPARSE
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono text-theme-muted">
                                  {formatBytes(ix.size_bytes)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: ACTIVITY & CHANGE MONITORING */}
                {activeTab === 'changes' && (
                  <div className="space-y-4">
                    {changesData && (
                      <>
                        {/* Capability & Honesty Notice */}
                        <div className="p-3.5 rounded-xl bg-blue-500/8 border border-blue-500/25 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-theme-text flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[17px] text-blue-500">
                                verified_user
                              </span>
                              <span>Change Monitoring Capabilities &amp; Source Transparency</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCaptureSnapshot()}
                              disabled={capturingSnapshot}
                              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 disabled:opacity-60"
                            >
                              <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                              <span>{capturingSnapshot ? 'Capturing...' : 'Capture Baseline Snapshot'}</span>
                            </button>
                          </div>
                          <p className="text-theme-secondary">{changesData.honesty_notice}</p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {changesData.native_mechanisms.map((m) => (
                              <div
                                key={m.name}
                                title={m.details}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                                  m.enabled
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-theme-base border-theme-border text-theme-muted'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[14px]">
                                  {m.enabled ? 'check_circle' : 'info'}
                                </span>
                                <span className="font-semibold">{m.name}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Event Filters */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          <input
                            type="text"
                            value={changeSearch}
                            onChange={(e) => setChangeSearch(e.target.value)}
                            placeholder="Filter by database, object, or record ID..."
                            className="h-9 px-3 rounded-xl bg-theme-base border border-theme-border text-xs text-theme-text flex-1 min-w-[200px]"
                          />
                          <select
                            value={changeOpFilter}
                            onChange={(e) => setChangeOpFilter(e.target.value)}
                            className="h-9 px-3 rounded-xl bg-theme-base border border-theme-border text-xs text-theme-text"
                          >
                            <option value="ALL">All Operations</option>
                            <option value="DATABASE_CREATE">Database Created</option>
                            <option value="DATABASE_DROP">Database Dropped</option>
                            <option value="OBJECT_CREATE">Table / Collection Created</option>
                            <option value="OBJECT_DROP">Table / Collection Dropped</option>
                            <option value="SCHEMA_CHANGE">Schema Modified</option>
                            <option value="INDEX_CHANGE">Index Modified</option>
                            <option value="INSERT">Record Inserts</option>
                            <option value="UPDATE">Record Updates</option>
                            <option value="DELETE">Record Deletes</option>
                            <option value="DML_ACTIVITY_SUMMARY">Native DML Counters</option>
                          </select>
                        </div>

                        {loadingChanges ? (
                          <p className="text-xs text-theme-muted">Checking native logs and snapshots...</p>
                        ) : filteredChanges.length === 0 ? (
                          <EmptyStateCard
                            icon="history"
                            title="No observed change events yet"
                            description="Capture a baseline snapshot before making schema, index, or document modifications, or enable ReplicaSet oplog / profiler / pgAudit on the database server."
                          />
                        ) : (
                          <div className="space-y-2">
                            {filteredChanges.map((ev) => {
                              const expanded = expandedEventId === ev.id;
                              return (
                                <div
                                  key={ev.id}
                                  className="p-3 rounded-xl bg-theme-base border border-theme-border text-xs space-y-2"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 font-bold text-[10px]">
                                        {ev.operation_type}
                                      </span>
                                      <span className="font-mono font-semibold text-theme-text">
                                        {ev.database_name || 'cluster'}
                                        {ev.object_name ? `.${ev.object_name}` : ''}
                                      </span>
                                      {ev.record_id && (
                                        <span className="font-mono text-[11px] text-theme-muted">
                                          id: {ev.record_id}
                                        </span>
                                      )}
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                          ev.confidence === 'observed_native'
                                            ? 'bg-emerald-500/10 text-emerald-500'
                                            : 'bg-amber-500/10 text-amber-500'
                                        }`}
                                      >
                                        {ev.detection_source}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[11px] text-theme-muted">
                                      {ev.executing_user && <span>user: {ev.executing_user}</span>}
                                      {ev.timestamp && <span>{String(ev.timestamp)}</span>}
                                      {(ev.before_value !== undefined || ev.after_value !== undefined) && (
                                        <button
                                          type="button"
                                          onClick={() => setExpandedEventId(expanded ? null : ev.id)}
                                          className="text-blue-500 font-semibold hover:underline"
                                        >
                                          {expanded ? 'Hide Diff' : 'Before / After'}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {expanded && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                                      <div className="p-2 rounded bg-theme-card border border-theme-border">
                                        <div className="text-[10px] font-bold text-theme-muted mb-1">BEFORE</div>
                                        <pre className="text-[11px] font-mono overflow-x-auto text-theme-text">
                                          {ev.before_value !== null && ev.before_value !== undefined
                                            ? JSON.stringify(ev.before_value, null, 2)
                                            : 'Not recorded / N/A'}
                                        </pre>
                                      </div>
                                      <div className="p-2 rounded bg-theme-card border border-theme-border">
                                        <div className="text-[10px] font-bold text-theme-muted mb-1">AFTER</div>
                                        <pre className="text-[11px] font-mono overflow-x-auto text-theme-text">
                                          {ev.after_value !== null && ev.after_value !== undefined
                                            ? JSON.stringify(ev.after_value, null, 2)
                                            : 'Not recorded / N/A'}
                                        </pre>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* JSON Document / Record Inspection Modal */}
      <ModalLayout
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        maxWidthClass="max-w-3xl"
        ariaLabel="Record & Document Inspector"
      >
        <ModalHeader
          title="Document / Record Inspector"
          subtitle={
            recordDetail
              ? `${recordDetail.database_name}.${recordDetail.object_name} • ID: ${recordDetail.record_id}`
              : 'Read-only full structure inspection'
          }
          icon="data_object"
          onClose={() => setDetailModalOpen(false)}
        />
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 custom-scrollbar max-h-[70vh]">
          {loadingDetail ? (
            <p className="text-xs text-theme-muted">Loading complete record...</p>
          ) : recordDetail?.record ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-theme-muted">
                  Complete JSON Payload
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(JSON.stringify(recordDetail.record, null, 2));
                    addToast('Copied', 'JSON payload copied to clipboard.', 'success');
                  }}
                  className="px-2.5 py-1 rounded-lg border border-theme-border text-xs font-semibold text-theme-text hover:bg-theme-subtle flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">content_copy</span>
                  <span>Copy JSON</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-theme-base border border-theme-border text-xs font-mono text-theme-text overflow-x-auto">
                {JSON.stringify(recordDetail.record, null, 2)}
              </pre>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-theme-muted block mb-2">
                  Top-Level Field Types
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {Object.entries(recordDetail.field_types || {}).map(([k, t]) => (
                    <div
                      key={k}
                      className="px-2.5 py-1.5 rounded-lg bg-theme-base border border-theme-border flex items-center justify-between gap-2"
                    >
                      <span className="font-mono text-theme-text truncate">{k}</span>
                      <span className="text-[10px] font-mono text-blue-500 font-semibold">{t}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-theme-muted">Record could not be found.</p>
          )}
        </div>
      </ModalLayout>
    </div>
  );
};
