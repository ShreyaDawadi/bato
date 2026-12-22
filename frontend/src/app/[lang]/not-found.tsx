import { DocumentTitle } from "@/components/layout/DocumentTitle";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <DocumentTitle title="Page not found · Bato" />
      <h1 className="page-title">Page not found</h1>
      <p className="text-muted">This page does not exist. The link may be old, or have a spelling mistake.</p>
      <div className="flex flex-wrap gap-x-6">
        <Link href="/" className="inline-flex min-h-11 items-center link">
          Search for a journey
        </Link>
        <Link href="/routes" className="inline-flex min-h-11 items-center link">
          See all routes
        </Link>
      </div>
    </div>
  );
}
