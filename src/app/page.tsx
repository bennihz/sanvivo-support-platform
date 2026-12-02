import { Suspense } from "react";
import { Inbox } from "@/components/Inbox";

export default function InboxPage() {
  // Inbox reads the URL (useSearchParams) → needs a Suspense boundary for prerendering.
  return (
    <Suspense fallback={<p className="p-6 text-sm text-zinc-500">Lade Posteingang …</p>}>
      <Inbox />
    </Suspense>
  );
}
