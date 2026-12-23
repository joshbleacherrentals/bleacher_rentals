import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeaderWithBreadCrumbs } from "@/components/PageHeaderWithBreadCrumbs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { Release, ReleaseChange } from "../releases/types";
import { AreaTag } from "./AreaTag";
import { ChangeLogMarkdown } from "./ChangeLogMarkdown";
import { MarkReleaseOpened } from "./MarkReleaseOpened";
import { ReleaseContents } from "./ReleaseContents";
import { ReleaseDate } from "./ReleaseDate";

/** One release: the big changes with their examples, then the small ones, then who can do what. */
export function ReleasePage({
  release,
  basePath,
  inWindow = false,
}: {
  release: Release;
  basePath: string;
  /** Opened by itself over the app: the heading says what this is, instead of the way back. */
  inWindow?: boolean;
}) {
  const big = release.changes.filter((change) => change.big);
  const small = release.changes.filter((change) => !change.big);
  const items = [...big, ...small].map(({ slug, title, big }) => ({ slug, title, big }));

  return (
    <main
      className="h-full overflow-auto p-4 motion-safe:scroll-smooth sm:p-6"
      data-testid="release-page"
    >
      <MarkReleaseOpened
        version={release.version}
        title={release.title}
        announce={release.announce}
      />
      <div className="mx-auto max-w-5xl">
        {inWindow ? (
          <header className="pt-2 pr-8 pb-6 sm:pt-6">
            <p className="flex items-end gap-2.5 text-2xl leading-none font-semibold text-gray-500">
              New in
              <Image
                src="/dash-logo.png"
                alt="Dash"
                width={1900}
                height={418}
                className="h-9 w-auto"
              />
            </p>
            <h1 className="mt-5 text-3xl font-bold text-balance text-darkBlue sm:text-5xl">
              {release.title}
            </h1>
            <p className="mt-3 text-sm text-gray-500">
              <ReleaseDate version={release.version} releasedOn={release.releasedOn} />
            </p>
          </header>
        ) : (
          <PageHeaderWithBreadCrumbs
            crumbs={[{ label: "What's new", href: basePath }, { label: release.title }]}
            description={<ReleaseDate version={release.version} releasedOn={release.releasedOn} />}
          />
        )}
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <div>
            <p className="mb-10 text-lg text-gray-700">{release.blurb}</p>
            <div className="space-y-14">
              {big.map((change) => (
                <BigChange key={change.slug} change={change} />
              ))}
            </div>
            {small.length > 0 && (
              <>
                {big.length > 0 && (
                  <h2 className="mt-14 border-t border-gray-200 pt-8 text-lg font-semibold text-gray-900">
                    Also in this release
                  </h2>
                )}
                <div className="divide-y divide-gray-200">
                  {small.map((change) => (
                    <SmallChange key={change.slug} change={change} />
                  ))}
                </div>
              </>
            )}
            {release.permissions && (
              <Accordion type="single" collapsible className="mt-6 border-t border-gray-200">
                <AccordionItem value="permissions">
                  <AccordionTrigger className="cursor-pointer">Who can do what</AccordionTrigger>
                  <AccordionContent>
                    <ChangeLogMarkdown body={release.permissions} />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            )}
          </div>
          <ReleaseContents items={items} />
        </div>
      </div>
    </main>
  );
}

function BigChange({ change }: { change: ReleaseChange }) {
  const { Demo } = change;
  return (
    <section id={change.slug} className="scroll-mt-4">
      <AreaTag area={change.area} />
      <h2 className="mt-2 mb-4 text-2xl font-semibold text-gray-900">{change.title}</h2>
      {Demo && (
        <div className="mb-5">
          <Demo />
        </div>
      )}
      <ChangeLogMarkdown body={change.details} />
      <TryIt change={change} />
    </section>
  );
}

function SmallChange({ change }: { change: ReleaseChange }) {
  const { Demo } = change;
  return (
    <section id={change.slug} className="scroll-mt-4 py-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-gray-900">{change.title}</h3>
        <AreaTag area={change.area} />
      </div>
      {Demo && (
        <div className="my-3">
          <Demo />
        </div>
      )}
      <ChangeLogMarkdown body={change.details} />
      <TryIt change={change} />
    </section>
  );
}

function TryIt({ change: { tryIt } }: { change: ReleaseChange }) {
  if (!tryIt) return null;
  return (
    <Link
      href={tryIt.href}
      className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-lightBlue hover:underline"
    >
      {tryIt.label}
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}
