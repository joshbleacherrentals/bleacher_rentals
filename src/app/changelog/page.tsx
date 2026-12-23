import { ReleaseFeed } from "@/features/changelog/components/ReleaseFeed";
import { RELEASES } from "@/features/changelog/releases";
import { toListedRelease } from "@/features/changelog/releases/releaseList";

export default function Page() {
  return <ReleaseFeed releases={RELEASES.map(toListedRelease)} basePath="/changelog" />;
}
