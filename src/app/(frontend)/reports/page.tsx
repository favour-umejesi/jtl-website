import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Section } from "@/components/ui/Section";
import { PageHeader } from "@/components/sections/PageHeader";
import { CtaBand } from "@/components/sections/CtaBand";
import { Reveal } from "@/components/ui/motion";
import { IconArrowRight } from "@/components/ui/icons";
import { reportsPage, type Report } from "@/lib/content";
import { getReports } from "@/lib/payload-data";

export const metadata: Metadata = {
  title: "Camp Reports",
  description: "Reports from Justice Through Literacy's summer camps in Kwali, Nigeria.",
};
export const dynamic = "force-dynamic";

/** Lists the camp reports, newest first. Each one links to its own page. */
export default async function ReportsPage() {
  const [latest, ...earlier] = await getReports();
  return (
    <>
      <PageHeader {...reportsPage.header} />

      <Section tone="surface">
        {latest && (
          <Reveal className="space-y-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-soft">
              Latest report
            </p>
            <ReportCard report={latest} large />
          </Reveal>
        )}

        {earlier.length > 0 && (
          <div className="mt-20 space-y-6">
            <h2 className="text-2xl text-purple md:text-3xl">Earlier reports</h2>
            <div className="grid gap-12 md:grid-cols-2">
              {earlier.map((r) => (
                <Reveal key={r.slug}>
                  <ReportCard report={r} />
                </Reveal>
              ))}
            </div>
          </div>
        )}
      </Section>

      <CtaBand
        title="Help us run the next camp"
        body="Your support funds learning materials, meals and scholarships for children facing financial barriers."
        ctas={[
          { label: "Donate now", href: "/donate", variant: "primary" },
          { label: "Join us", href: "/join-us", variant: "outline" },
        ]}
      />
    </>
  );
}

function ReportCard({ report, large = false }: { report: Report; large?: boolean }) {
  const href = `/reports/${report.slug}`;
  const photo = report.image || report.cover;
  return (
    <article
      className={`group grid gap-6 ${large ? "items-center lg:grid-cols-[minmax(0,640px)_1fr] lg:gap-14" : ""}`}
    >
      {photo && (
        <Link href={href} tabIndex={-1} aria-hidden className="block overflow-hidden">
          {/* Whole photo at its own shape, never cropped. */}
          <Image
            src={photo}
            alt=""
            width={report.imageSize?.width ?? 1600}
            height={report.imageSize?.height ?? 900}
            sizes={large ? "(max-width: 1024px) 100vw, 640px" : "(max-width: 768px) 100vw, 50vw"}
            className="h-auto w-full transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </Link>
      )}
      <div className="space-y-4">
        <p className="inline-block bg-purple px-2.5 py-1 text-[11px] font-bold tracking-[0.12em] text-on-purple">
          {report.year}
        </p>
        <h3 className={`${large ? "text-3xl md:text-4xl" : "text-2xl"} leading-tight text-purple`}>
          <Link href={href} className="hover:underline">
            {report.title}
          </Link>
        </h3>
        {(report.dates || report.location) && (
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-soft">
            {report.dates}
            {report.dates && report.location && (
              <span className="px-2 text-dust" aria-hidden>
                |
              </span>
            )}
            {report.location}
          </p>
        )}
        {report.summary && (
          <p className="max-w-xl text-base leading-relaxed text-ink-soft">{report.summary}</p>
        )}
        <Link
          href={href}
          className="inline-flex items-center gap-2 text-sm font-semibold text-purple hover:underline"
        >
          Read the report
          <IconArrowRight className="size-4" />
        </Link>
      </div>
    </article>
  );
}
