// Name the claim in the link so a reader's links list can tell reports apart.
// Crawlers don't need a copy of the contact page for every claim.
export function ReportLink({ id }: { id: string }) {
  return (
    <a
      className="inline-block py-1 text-sm text-secondary-foreground underline hover:text-primary"
      href={"/contact?claim=" + id + "#corrections"}
      rel="nofollow"
    >
      Report a problem<span className="sr-only">{" with claim " + id}</span>
    </a>
  );
}
