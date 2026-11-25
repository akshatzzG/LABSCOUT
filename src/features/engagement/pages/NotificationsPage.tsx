import { Bell } from 'lucide-react';

import { Button, EmptyState, ErrorState, Skeleton, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { formatDateTimeIST } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from '../hooks';

export function NotificationsPage() {
  const notifications = useNotifications();
  const markAll = useMarkAllNotificationsRead();
  const markOne = useMarkNotificationRead();
  const { toast } = useToast();

  usePageMeta({
    title: 'Notifications',
    description: 'In-app updates about your bookings, reviews and complaints.',
    canonicalPath: '/notifications',
    noindex: true,
  });

  const rows = notifications.data ?? [];
  const unread = rows.filter((row) => row.read_at === null).length;

  async function handleMarkAll() {
    try {
      const count = await markAll.mutateAsync();
      toast({
        title: count > 0 ? `Marked ${count} as read` : 'Nothing to mark',
        variant: 'success',
      });
    } catch (error) {
      toast({ title: toAppError(error).message, variant: 'error' });
    }
  }

  async function handleMarkOne(id: string) {
    try {
      await markOne.mutateAsync(id);
    } catch (error) {
      toast({ title: toAppError(error).message, variant: 'error' });
    }
  }

  return (
    <div className="container-page flex max-w-3xl flex-col gap-6 py-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Notifications</h1>
          <p className="mt-1 text-sm text-ink-600">
            {unread > 0
              ? `${unread} unread update${unread === 1 ? '' : 's'}.`
              : 'You are all caught up.'}
          </p>
        </div>
        {unread > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            isLoading={markAll.isPending}
            onClick={() => void handleMarkAll()}
          >
            Mark all as read
          </Button>
        ) : null}
      </header>

      {notifications.isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : notifications.isError ? (
        <ErrorState
          title="We could not load your notifications"
          description="The request failed. Reload to try again."
          onRetry={() => void notifications.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Booking updates and support responses will appear here."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li
              key={row.id}
              className={`rounded-card border bg-surface p-4 shadow-card ${
                row.read_at === null ? 'border-brand-300' : 'border-ink-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-ink-900">{row.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-700">{row.body}</p>
                  <p className="mt-2 text-xs text-ink-500">{formatDateTimeIST(row.created_at)}</p>
                </div>
                {row.read_at === null ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={markOne.isPending}
                    aria-label={`Mark ${row.title} as read`}
                    onClick={() => void handleMarkOne(row.id)}
                  >
                    Mark read
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
