import { useState } from 'react';
import { Activity, AlertOctagon, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  TableSkeleton,
  Tabs,
} from '@/components/ui';
import {
  useAdminActivityLogs,
  useAdminAuditSummary,
  useAuditLogs,
  useSecurityEvents,
} from '@/hooks/useAdmin';
import { formatDateTimeVi } from '@/utils/formatters';

export function SecurityOverviewPanel() {
  const [subTab, setSubTab] = useState<'audit' | 'security' | 'admin'>('audit');

  const summary = useAdminAuditSummary(30);
  const auditLogsQuery = useAuditLogs(50);
  const securityEventsQuery = useSecurityEvents(50);
  const adminActivityQuery = useAdminActivityLogs(50);

  const metrics = summary.data?.metrics;
  const auditLogs = summary.data?.auditLogs ?? auditLogsQuery.data ?? [];
  const securityEvents = summary.data?.securityEvents ?? securityEventsQuery.data ?? [];
  const adminActivity = summary.data?.adminActivityLogs ?? adminActivityQuery.data ?? [];

  const handleRefresh = () => {
    void summary.refetch();
    void auditLogsQuery.refetch();
    void securityEventsQuery.refetch();
    void adminActivityQuery.refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--color-primary)]" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Giám sát bảo mật & Nhật ký hệ thống (Audit Logs)
          </h2>
        </div>
        <Button
          size="sm"
          variant="outline"
          leftIcon={<RefreshCw className="h-4 w-4" />}
          onClick={handleRefresh}
        >
          Làm mới nhật ký
        </Button>
      </div>

      {/* Metrics cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Câu hỏi AI chờ duyệt</p>
          <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {metrics?.pendingAiQuestions ?? '—'}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Tài khoản đang bị khóa</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-danger)]">
            {metrics?.suspendedUsers ?? '—'}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--text-secondary)]">Báo lỗi câu hỏi chưa xử lý</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-warning)]">
            {metrics?.openErrorReports ?? '—'}
          </p>
        </Card>
      </div>

      <Tabs
        activeTab={subTab}
        onChange={(id) => setSubTab(id as 'audit' | 'security' | 'admin')}
        items={[
          { id: 'audit', label: 'Audit Logs', badge: auditLogs.length },
          { id: 'security', label: 'Security Events', badge: securityEvents.length },
          { id: 'admin', label: 'Admin Activity', badge: adminActivity.length },
        ]}
      />

      {summary.isLoading && auditLogsQuery.isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : summary.isError && auditLogsQuery.isError ? (
        <ErrorState
          message="Không thể tải nhật ký bảo mật. Đảm bảo tài khoản Admin đã xác thực MFA (AAL2)."
          onRetry={handleRefresh}
        />
      ) : subTab === 'audit' ? (
        auditLogs.length === 0 ? (
          <EmptyState title="Chưa có bản ghi Audit Logs" />
        ) : (
          <Card padding="none" className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-default)] bg-[var(--bg-muted)]/60 uppercase text-[var(--text-secondary)]">
                  <tr>
                    <th className="p-3">Thời gian</th>
                    <th className="p-3">Hành động</th>
                    <th className="p-3">Đối tượng</th>
                    <th className="p-3">Vai trò</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="p-3 whitespace-nowrap text-[var(--text-secondary)]">
                        {formatDateTimeVi(log.created_at)}
                      </td>
                      <td className="p-3 font-medium text-[var(--text-primary)]">{log.action}</td>
                      <td className="p-3 text-[var(--text-secondary)]">
                        {log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 8)}...)` : ''}
                      </td>
                      <td className="p-3">
                        <Badge variant="neutral">{log.actor_role || 'system'}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : subTab === 'security' ? (
        securityEvents.length === 0 ? (
          <EmptyState title="Chưa có sự kiện bảo mật nào" />
        ) : (
          <Card padding="none" className="overflow-hidden">
            <div className="divide-y divide-[var(--border-default)]">
              {securityEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 p-3.5 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AlertOctagon className="h-4 w-4 text-[var(--color-warning)] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--text-primary)]">{ev.event_type}</p>
                      <p className="truncate text-[var(--text-secondary)]">
                        {JSON.stringify(ev.details)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge
                      variant={
                        ev.severity === 'critical'
                          ? 'danger'
                          : ev.severity === 'warning'
                            ? 'warning'
                            : 'info'
                      }
                    >
                      {ev.severity}
                    </Badge>
                    <span className="text-[var(--text-secondary)]">
                      {formatDateTimeVi(ev.created_at)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )
      ) : adminActivity.length === 0 ? (
        <EmptyState title="Chưa có thao tác quản trị nào" />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="divide-y divide-[var(--border-default)]">
            {adminActivity.map((act) => (
              <div key={act.id} className="flex items-center justify-between gap-3 p-3.5 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Activity className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text-primary)]">
                      {act.action} — {act.target_table || 'system'}
                    </p>
                    <p className="truncate text-[var(--text-secondary)]">
                      ID: {act.target_id || '—'}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[var(--text-secondary)]">
                  {formatDateTimeVi(act.created_at)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
