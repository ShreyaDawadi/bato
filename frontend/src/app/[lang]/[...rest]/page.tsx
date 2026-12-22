import { notFound } from "next/navigation";

/** Any address without a page: show not-found.tsx in the language of the address. */
export default function UnknownPage() {
  notFound();
}
