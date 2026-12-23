import { notFound } from "next/navigation";
import { ReleasePage } from "@/features/changelog/components/ReleasePage";
import { RELEASES, findRelease } from "@/features/changelog/releases";

export const generateStaticParams = () => RELEASES.map(({ version }) => ({ version }));

export default async function Page({ params }: { params: Promise<{ version: string }> }) {
  const release = findRelease((await params).version);
  if (!release) notFound();
  return <ReleasePage release={release} basePath="/changelog" />;
}
