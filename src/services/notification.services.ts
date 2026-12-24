import { apiService } from './api.services';

export type NotificationBell = 'dashboard' | 'venturelab';

export interface Notification {
  name: string;
  subject: string;
  type: string;
  email_content: string | null;
  document_type: string;
  document_name: string;
  from_user: string | null;
  creation: string;
  read: number;
  link?: string | null;
  href?: string | null;
}

export interface NotificationResponse {
  message: {
    status: string;
    user: string;
    unread_count: number;
    count: number;
    total: number;
    page: number;
    limit: number;
    pagination?: { page: number; page_size: number; total: number; unread_count: number };
    data: Notification[];
  };
}

export interface NotificationQuery {
  page?: number;
  limit?: number;
  unread_only?: 0 | 1;
  document_type?: string;
}

function isMissingOwnerEmail(error: unknown): boolean {
  const value = error as { response?: { data?: { exception?: unknown } }; message?: unknown };
  const exception = value?.response?.data?.exception;
  const message = typeof value?.message === 'string' ? value.message : '';
  return (typeof exception === 'string' && exception.includes("missing 1 required positional argument: 'owner_email'"))
    || message.includes("missing 1 required positional argument: 'owner_email'");
}

function hasMissingOwnerEmailResponse(response: unknown): boolean {
  const value = response as { exception?: unknown };
  return typeof value?.exception === 'string'
    && value.exception.includes("missing 1 required positional argument: 'owner_email'");
}

async function requestWithDashboardOwner<T>(
  bell: NotificationBell,
  ownerEmail: string | undefined,
  request: (includeOwnerEmail: boolean) => Promise<T>,
): Promise<T> {
  try {
    const response = await request(false);
    if (bell === 'dashboard' && ownerEmail && hasMissingOwnerEmailResponse(response)) {
      return request(true);
    }
    return response;
  } catch (error) {
    if (bell === 'dashboard' && ownerEmail && isMissingOwnerEmail(error)) {
      return request(true);
    }
    throw error;
  }
}

const ENDPOINTS: Record<NotificationBell, string> = {
  dashboard: 'method/stridenex_app.api_stridenex_app.notification',
  venturelab: 'method/stridenex_app.entrepreneurship.notifications',
};

export const getNotifications = async (
  bell: NotificationBell = 'dashboard',
  query: NotificationQuery = {},
  ownerEmail?: string | null,
): Promise<NotificationResponse> => {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('limit', String(query.limit ?? 20));
  if (query.unread_only !== undefined) params.set('unread_only', String(query.unread_only));
  if (query.document_type) params.set('document_type', query.document_type);
  return requestWithDashboardOwner(bell, ownerEmail || undefined, (includeOwnerEmail) => {
    const requestParams = new URLSearchParams(params);
    if (includeOwnerEmail && ownerEmail) requestParams.set('owner_email', ownerEmail);
    return apiService.get(`${ENDPOINTS[bell]}.get_notifications?${requestParams.toString()}`);
  });
};

export const markNotificationAsRead = async (
  notificationId: string,
  bell: NotificationBell = 'dashboard',
  ownerEmail?: string | null,
): Promise<void> => {
  await requestWithDashboardOwner(bell, ownerEmail || undefined, (includeOwnerEmail) => {
    const suffix = includeOwnerEmail && ownerEmail ? `?owner_email=${encodeURIComponent(ownerEmail)}` : '';
    return apiService.post(`${ENDPOINTS[bell]}.mark_as_seen${suffix}`, { notification_name: notificationId });
  });
};

export const markAllNotificationsAsRead = async (bell: NotificationBell = 'dashboard', ownerEmail?: string | null): Promise<void> => {
  await requestWithDashboardOwner(bell, ownerEmail || undefined, (includeOwnerEmail) => {
    const suffix = includeOwnerEmail && ownerEmail ? `?owner_email=${encodeURIComponent(ownerEmail)}` : '';
    return apiService.post(`${ENDPOINTS[bell]}.mark_all_as_seen${suffix}`, {});
  });
};
