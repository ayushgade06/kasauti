import { SiteFooter, SiteHeader } from "@/components/site-header";

export const metadata = { title: { default: "Khara — demo store", template: "%s · Khara" } };

export default function StoreLayout({ children }: LayoutProps<"/store">) {
  return (
    <div className="theme-paper min-h-dvh">
      <SiteHeader store />
      <main id="main">{children}</main>
      <SiteFooter />
    </div>
  );
}
