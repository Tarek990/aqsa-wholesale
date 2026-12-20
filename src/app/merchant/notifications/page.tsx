"use client";

import { MobileHeader } from "@/components/mobile";
import { NotificationsList } from "@/components/notifications-list";
import { useMerchant } from "../shell";

export default function MerchantNotifications() {
  const { reloadHome } = useMerchant();
  return (
    <>
      <MobileHeader title="الإشعارات" back />
      <div className="p-4">
        <NotificationsList onRead={reloadHome} />
      </div>
    </>
  );
}
