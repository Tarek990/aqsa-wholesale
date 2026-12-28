"use client";

import { NotificationsList } from "@/components/notifications-list";
import { useMerchant } from "../shell";
import { PageHead } from "../top-bar";

export default function MerchantNotifications() {
  const { reloadHome } = useMerchant();
  return (
    <>
      <PageHead title="الإشعارات" back />
      <div className="mx-auto max-w-2xl">
        <NotificationsList onRead={reloadHome} />
      </div>
    </>
  );
}
