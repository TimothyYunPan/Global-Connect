import { useAppContext } from "@/components/app-providers"

export function useNotificationRead() {
  const { isNotificationRead: isRead, markNotificationsRead: markRead } = useAppContext()
  return { isRead, markRead }
}
