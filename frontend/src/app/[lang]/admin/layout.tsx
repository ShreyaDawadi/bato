import { LanguageProvider } from "@/i18n/navigation";

/** Admin pages are only in English, also at /ne/admin: their links and shared parts stay English too. */
export default function AdminLayout({ children }: LayoutProps<"/[lang]/admin">) {
  return (
    <LanguageProvider language="en">
      <div lang="en">{children}</div>
    </LanguageProvider>
  );
}
