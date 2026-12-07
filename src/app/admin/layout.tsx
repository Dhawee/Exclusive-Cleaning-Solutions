import type { Metadata } from "next";
import { AdminToastProvider } from "@/admin/components/AdminToast";
import { AdminAuthProvider } from "@/admin/utils/auth";

export const metadata: Metadata = {
  title: "Admin Portal | Exclusive Cleaning Solutions",
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminToastProvider>
      <AdminAuthProvider>{children}</AdminAuthProvider>
    </AdminToastProvider>
  );
}
