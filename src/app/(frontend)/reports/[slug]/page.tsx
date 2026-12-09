import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@payloadcms/richtext-lexical/react";
import { Container } from "@/components/ui/Container";
import { MetaLine } from "@/components/ui/MetaLine";
import { ScrollToLink } from "@/components/ui/ScrollToLink";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { IconChevronDown, IconChevronLeft, IconInstagram, IconLinkedin } from "@/components/ui/icons";
import { Reveal } from "@/components/ui/motion";
import { converters } from "@/components/sections/PostArticle";
import { NewsletterForm } from "@/components/sections/NewsletterForm";
import { ReportPages } from "@/components/sections/ReportPages";
import type { Report, ReportPerson } from "@/lib/content";
import { getReportBySlug } from "@/lib/payload-data";

export const dynamic = "force-dynamic";

type Args = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { slug } = await params;
  const report = await getReportBySlug(slug);
  if (!report) return { title: "Camp Report" };
  return {
    title: report.title,
    description: report.deck || report.summary,
    openGraph: report.image ? { images: [report.image] } : undefined,
  };
}

/** Small uppercase label used for dates, names and section names. */
const label = "text-[11px] font-bold uppercase tracking-[0.12em]";

/**
 * One camp report: title and main image, the writer and introduction, a
 * short article with related news and the author beside it, the report's
 * pages, and a mailing-list signup. Laid out after the Pencil design "Report Page".
 */
export default async function ReportPage({ params }: Args) {
  const { slug } = await params;
  const report = await getReportBySlug(slug);
  if (!report) notFound();

  return (
    <>
      {/* Hero: grey behind the title that runs a fixed 80px into the photo.
          A fixed band (not a percentage) keeps the line clear of the
          introduction beside the photo, which starts below it. */}
      <section className="bg-surface-soft pb-20 pt-12 md:pt-16">
        <Container>
          <Reveal className="space-y-5">
            <Link
              href="/reports"
              className={`${label} group inline-flex items-center gap-1.5 text-ink hover:text-purple`}
            >
              <IconChevronLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
              <span className="underline decoration-1 underline-offset-4">Camp Reports</span>
            </Link>
            <h1 className="max-w-4xl text-[32px] leading-[1.15] text-purple md:text-[40px]">
              {report.title}
            </h1>
            <MetaLine parts={[report.publishedDate, "Camp Report"]} />
            {/* Jumps straight to the report's pages further down. */}
            <ScrollToLink
              targetId="camp-report"
              className="group inline-flex items-center gap-1.5 text-sm font-semibold text-purple hover:text-ink"
            >
              <span className="underline decoration-1 underline-offset-4">Scroll down to camp report</span>
              <IconChevronDown className="size-4 transition-transform group-hover:translate-y-0.5" />
            </ScrollToLink>
          </Reveal>
        </Container>
      </section>

      <section className="-mt-12 pb-14 md:pb-20">
        <Container>
          {/* Wide screens: tags and share links level with the photo's top,
              the introduction ending level with its bottom edge (the
              caption runs below, under the photo only). */}
          <Reveal className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,620px)_1fr]">
            {report.image && (
              // Shown at the photo's own shape so no one is cropped out.
              <Image
                src={report.image}
                alt={report.imageCaption || report.title}
                width={report.imageSize?.width ?? 1600}
                height={report.imageSize?.height ?? 900}
                priority
                sizes="(max-width: 1024px) 100vw, 620px"
                className="h-auto w-full lg:col-start-1 lg:row-start-1"
              />
            )}
            {report.imageCaption && (
              <p className="text-xs leading-relaxed text-ink-soft lg:col-start-1 lg:row-start-2">
                {report.imageCaption}
              </p>
            )}
            <div className="mt-5 flex flex-col gap-6 lg:col-start-2 lg:row-start-1 lg:mt-0 lg:justify-between">
              <div className="flex min-h-9 flex-wrap items-center justify-between gap-4">
                <Tags tags={report.tags} />
                <Social instagram={report.instagramUrl} linkedin={report.linkedinUrl} />
              </div>
              {report.deck && (
                <p className="text-[19px] font-medium leading-[1.45] text-ink md:text-2xl">
                  {report.deck}
                </p>
              )}
            </div>
          </Reveal>
        </Container>
      </section>

      {/* Article. Wide screens: related news and the author on the left.
          Phones: both follow the article. */}
      <section className="pb-16 md:pb-24">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-16">
            {/* Related news at the top, the author at the bottom. */}
            <aside className="hidden flex-col justify-between gap-12 lg:flex">
              {report.related ? <Related related={report.related} /> : <span />}
              {report.writer && <Author person={report.writer} />}
            </aside>

            <article className="max-w-[640px] space-y-6">
              {report.bodyHeading && (
                <h2 className="text-[26px] leading-tight text-purple md:text-[30px]">
                  {report.bodyHeading}
                </h2>
              )}
              <Body report={report} />
              {(report.related || report.writer) && (
                <div className="space-y-10 pt-6 lg:hidden">
                  {report.related && <Related related={report.related} />}
                  {report.writer && <Author person={report.writer} />}
                </div>
              )}
            </article>
          </div>
        </Container>
      </section>

      <section
        id="camp-report"
        className="scroll-mt-24 bg-surface-soft py-14 md:scroll-mt-28 md:py-20"
        aria-label="The report"
      >
        <ReportPages file={report.file} title={report.title} cover={report.cover} />
      </section>

      <section className="bg-[#e7e0ef] py-16 md:py-20">
        <Container>
          <div className="mx-auto max-w-[1000px] space-y-8 text-center">
            <p className="mx-auto max-w-3xl text-2xl font-light leading-snug text-purple md:text-[36px] md:leading-[1.3]">
              Sign up to get our camp reports and the latest updates from Kwali.
            </p>
            <div className="mx-auto max-w-md md:max-w-none md:[&_form>div]:justify-center">
              <NewsletterForm variant="inline" />
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}

function Body({ report }: { report: Report }) {
  // 16px on phones (comfortable to read at arm's length), 15px on wide screens.
  const text = "space-y-5 text-base leading-[1.7] text-ink-soft md:text-[15px] md:leading-[1.75]";
  if (report.body) {
    return (
      <div
        className={`${text} [&_p:not(:last-child)]:mb-5 [&_a]:text-purple [&_a]:underline [&_h2]:font-heading [&_h2]:text-2xl [&_h2]:text-ink [&_h3]:font-heading [&_h3]:text-xl [&_h3]:text-ink [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6`}
      >
        <RichText
          converters={converters}
          data={report.body as Parameters<typeof RichText>[0]["data"]}
        />
      </div>
    );
  }
  return (
    <div className={text}>
      {report.paragraphs.map((p) => (
        <p key={p}>{p}</p>
      ))}
    </div>
  );
}

function Author({ person }: { person: ReportPerson }) {
  return (
    <div className="space-y-4">
      <p className={`${label} text-ink`}>Author</p>
      <div className="flex items-center gap-4 lg:flex-col lg:items-start">
        {person.photo && (
          <ImagePlaceholder
            src={person.photo}
            rounded="rounded-full"
            className="size-16 shrink-0 lg:size-[88px]"
            label={person.name}
          />
        )}
        <div className="space-y-1">
          <p className="text-[15px] font-semibold leading-snug text-ink">{person.name}</p>
          {person.role && (
            <p className="text-sm leading-snug text-ink-soft">{person.role}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Related({ related }: { related: NonNullable<Report["related"]> }) {
  return (
    <div className="space-y-3">
      <MetaLine parts={[related.date, "News"]} />
      <Link
        href={related.href}
        className="block text-[17px] leading-snug text-ink underline-offset-4 hover:text-purple hover:underline"
      >
        {related.title}
      </Link>
    </div>
  );
}

function Tags({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Topics">
      {tags.map((t) => (
        <li
          key={t}
          className="border border-dust/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft"
        >
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Links to the report's own posts on Instagram and LinkedIn, when set. */
function Social({ instagram, linkedin }: { instagram?: string; linkedin?: string }) {
  if (!instagram && !linkedin) return null;
  const link = "grid size-9 place-items-center text-purple transition-colors hover:text-yellow";
  return (
    <div className="flex items-center gap-1">
      {instagram && (
        <a
          href={instagram}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="See the camp on Instagram"
          className={link}
        >
          <IconInstagram className="size-5" />
        </a>
      )}
      {linkedin && (
        <a
          href={linkedin}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="See the camp on LinkedIn"
          className={link}
        >
          <IconLinkedin className="size-5" />
        </a>
      )}
    </div>
  );
}
