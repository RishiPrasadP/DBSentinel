import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { mockSchemaChanges } from '@/services/mock/mockData';
import { SchemaChangeEvent } from '@/types';

export const SchemaChangesPage: React.FC = () => {
  const [selectedChange, setSelectedChange] = useState<SchemaChangeEvent | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schema Change Auditor"
        subtitle="Automatic DDL tracking, index migrations, table modifications, and unified schema diffs"
      />

      <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/40">
                <th className="py-2.5 px-4">Event Timestamp</th>
                <th className="py-2.5 px-4">Database</th>
                <th className="py-2.5 px-4">Change Type</th>
                <th className="py-2.5 px-4">Target Object</th>
                <th className="py-2.5 px-4">Author / Identity</th>
                <th className="py-2.5 px-4">Risk Rating</th>
                <th className="py-2.5 px-4 text-right">DDL Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {mockSchemaChanges.map((change) => (
                <tr
                  key={change.id}
                  onClick={() => setSelectedChange(change)}
                  className="hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                >
                  <td className="py-3 px-4 tabular-nums font-medium text-on-surface">
                    {change.timestamp}
                  </td>
                  <td className="py-3 px-4 font-bold text-on-surface">{change.database}</td>
                  <td className="py-3 px-4">
                    <span className="font-mono px-2 py-0.5 rounded bg-surface-container text-secondary font-semibold text-[11px]">
                      {change.changeType}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-on-surface-variant">
                    {change.objectName}
                  </td>
                  <td className="py-3 px-4 text-outline">{change.actor}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        change.riskLevel === 'high'
                          ? 'bg-red-50 text-red-700'
                          : change.riskLevel === 'medium'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {change.riskLevel.toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      className="px-2.5 py-1 rounded bg-surface-container-low hover:bg-surface-container text-secondary font-semibold text-[11px]"
                    >
                      View Diff
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* DDL Diff Modal */}
      {selectedChange && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
              <h3 className="font-headline-md text-base font-bold text-on-surface">
                Schema DDL Diff: {selectedChange.objectName}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedChange(null)}
                className="w-7 h-7 rounded hover:bg-surface-container text-outline flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <span className="font-label-md text-xs font-semibold text-outline uppercase block mb-1">
                  New DDL Applied
                </span>
                <pre className="p-3 bg-emerald-50/50 border border-emerald-200 text-emerald-900 font-mono text-xs rounded-lg overflow-x-auto">
                  {selectedChange.ddlAfter}
                </pre>
              </div>

              <div>
                <span className="font-label-md text-xs font-semibold text-outline uppercase block mb-1">
                  Previous Definition
                </span>
                <pre className="p-3 bg-surface-container-low border border-outline-variant/30 text-outline font-mono text-xs rounded-lg overflow-x-auto">
                  {selectedChange.ddlBefore}
                </pre>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedChange(null)}
                className="px-4 py-1.5 rounded-lg border border-outline-variant/50 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
