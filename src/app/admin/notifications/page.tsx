"use client";

import { NotificationsList } from "@/components/notifications-list";
import { PageHead } from "@/components/ui";
import { useAdmin } from "../shell";

export default function AdminNotifications() {
  const { refresh } = useAdmin();
  return (
    <>
      <PageHead title="الإشعارات" sub="كل جديد في السيستم: أوردرات، تعديلات، إلغاءات ووصولات. الأحدث فوق." />
      <div className="max-w-3xl">
        <NotificationsList onRead={refresh} />
      </div>
    </>
  );
}
