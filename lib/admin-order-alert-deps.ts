import { buildExpoPushMessages, buildNewOrderPushContent, sendExpoPush } from '@/lib/push-notifications';
import { sendBarkNotification } from '@/lib/bark-service';
import type { AlertDeps } from '@/lib/admin-order-alert';

export const adminAlertDeps: AlertDeps = {
  buildContent: buildNewOrderPushContent,
  buildMessages: buildExpoPushMessages,
  sendPush: sendExpoPush,
  sendBark: sendBarkNotification,
};
