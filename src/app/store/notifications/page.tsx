"use client";

import { MobileHeader } from "@/components/mobile";
import { NotificationsList } from "@/components/notifications-list";
import { useStore } from "../shell";

export default function StoreNotifications() {
  const { refresh } = useStore();
  return (
    <>
      <MobileHeader title="الإشعارات" back="/store" t="teal" />
      <div className="p-4">
        <NotificationsList onRead={refresh} dot="#0f6b63" />
      </div>
    </>
  );
}
