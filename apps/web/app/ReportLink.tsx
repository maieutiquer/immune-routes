// Name the claim in the link so a reader's links list can tell reports apart.
// Crawlers don't need a copy of the contact page for every claim.
// From the atlas, open a new tab: leaving the page would lose the reader's quiz
// answer and any visits that aren't saved.
export function ReportLink({
  id,
  newTab = false,
}: {
  id: string;
  newTab?: boolean;
}) {
  return (
    <a
      className="inline-block py-1 text-sm text-secondary-foreground underline hover:text-primary"
      href={"/contact?claim=" + id + "#corrections"}
      rel="nofollow"
      target={newTab ? "_blank" : undefined}
    >
      Report a problem
      <span className="sr-only">
        {" with claim " + id + (newTab ? " (opens in a new tab)" : "")}
      </span>
    </a>
  );
}
