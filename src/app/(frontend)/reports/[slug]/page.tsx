import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@payloadcms/richtext-lexical/react";
import { Container } from "@/components/ui/Container";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { IconFacebook, IconLinkedin } from "@/components/ui/icons";
import { Reveal } from "@/components/ui/motion";
import { converters } from "@/components/sections/PostArticle";
import { NewsletterForm } from "@/components/sections/NewsletterForm";
import { ReportPages } from "@/components/sections/ReportPages";
import type { Report, ReportPerson } from "@/lib/content";
import { getReportBySlug } from "@/lib/payload-data";
import { SITE_URL } from "@/lib/site-url";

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

  const pageUrl = `${SITE_URL}/reports/${report.slug}`;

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
              className={`${label} inline-block text-ink underline decoration-1 underline-offset-4 hover:text-purple`}
            >
              Camp Reports
            </Link>
            <h1 className="max-w-4xl text-[32px] leading-[1.15] text-purple md:text-[40px]">
              {report.title}
            </h1>
            <p className={`${label} text-ink-soft`}>
              {report.publishedDate && <span>{report.publishedDate}</span>}
              {report.publishedDate && <span className="px-2 text-dust" aria-hidden>|</span>}
              <span>Camp Report</span>
            </p>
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
                <Share url={pageUrl} />
              </div>
              {report.deck && (
                <p className="text-xl font-medium leading-normal text-ink md:text-2xl md:leading-[1.45]">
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

      <section className="bg-surface-soft py-14 md:py-20" aria-label="The report">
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
  const text = "space-y-5 text-[15px] leading-[1.75] text-ink-soft";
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
      <p className={`${label} text-ink-soft`}>
        {related.date && <span>{related.date}</span>}
        {related.date && <span className="px-2 text-dust" aria-hidden>|</span>}
        <span>News</span>
      </p>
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

function Share({ url }: { url: string }) {
  const u = encodeURIComponent(url);
  const link = "grid size-9 place-items-center text-purple transition-colors hover:text-yellow";
  return (
    <div className="flex items-center gap-1">
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${u}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Share on Facebook"
        className={link}
      >
        <IconFacebook className="size-5" />
      </a>
      <a
        href={`https://www.linkedin.com/sharing/share-offsite/?url=${u}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Share on LinkedIn"
        className={link}
      >
        <IconLinkedin className="size-5" />
      </a>
    </div>
  );
}
