import { BatoLogo } from "@/components/brand/BatoLogo";
import { SystemStatus } from "@/components/system/SystemStatus";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-8 px-5 py-12 sm:py-20">
      <BatoLogo size={48} />

      <div className="space-y-3">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-text sm:text-4xl">
          Your smarter way around Kathmandu.
        </h1>
        <p className="text-base leading-relaxed text-muted">
          Bato is being built. Journey search for Kathmandu, Lalitpur and Bhaktapur arrives in
          Version 1. This page shows the live status of the services that power it.
        </p>
        <p className="inline-flex items-center gap-2 rounded-full bg-mint px-3 py-1 text-sm font-medium text-primary">
          <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
          Development build · Phase 1
        </p>
      </div>

      <SystemStatus />
    </main>
  );
}
