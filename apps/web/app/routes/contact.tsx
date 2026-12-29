import { Copy } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { claimMail } from "../claim-mail";
import { claimReport } from "../claim-report.server";
import { copyField } from "../copy-field";
import { pageMeta } from "../discovery";
import { Notice } from "../Notices";
import type { Route } from "./+types/contact";

export function meta() {
  return pageMeta(
    "/contact",
    "Contact · Immune Routes",
    "Contact the Immune Routes operator for support, privacy requests or scientific corrections.",
    { "@type": "ContactPage" },
  );
}

export function loader({ request }: Route.LoaderArgs) {
  const email = process.env.PUBLIC_CONTACT_EMAIL?.trim();
  return {
    operator: process.env.PUBLIC_OPERATOR_DETAILS?.trim(),
    email,
    report: claimReport(new URL(request.url).searchParams.get("claim"), {
      release: process.env.RELEASE_SHA,
    }),
  };
}

type Report = NonNullable<ReturnType<typeof claimReport>>;

const unchanging = () => () => {};

function ClaimReport({
  report: { id, text },
  email,
}: {
  report: Report;
  email: string | undefined;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("");
  const [draft, setDraft] = useState(text);
  // Without JavaScript the reader selects the report. Leave out the button,
  // which could not copy it.
  const scripted = useSyncExternalStore(
    unchanging,
    () => true,
    () => false,
  );

  async function copy() {
    setStatus("");
    setStatus(
      (await copyField(field.current!))
        ? "Report copied"
        : "Copy the selected report using your device’s copy command.",
    );
  }

  return (
    <>
      <p>
        <label htmlFor="report" className="font-semibold text-foreground">
          Report for claim {id}
        </label>
      </p>
      <p id="report-help">
        <span>
          {scripted
            ? "Add what is wrong, and a better source if you know one. Then copy the report. This page sends and saves nothing."
            : "Copy this report and add what is wrong. Suggest a better source if you know one. This page sends nothing."}
        </span>
      </p>
      <textarea
        ref={field}
        id="report"
        aria-describedby="report-help"
        // Scripts take over the text. Never lose a correction typed before.
        readOnly={!scripted}
        rows={14}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setStatus("");
        }}
        className="mt-2 field-sizing-content w-full rounded-lg border border-input bg-field px-3.5 py-3 text-base"
      />
      {scripted && (
        <Button className="mt-2.5" onClick={() => void copy()}>
          <Copy />
          Copy report
        </Button>
      )}
      <output className="mt-2 block text-sm">{status}</output>
      {email && (
        <p>
          <a href={claimMail(email, id, draft)}>Email this report</a>
        </p>
      )}
      <p>
        {email
          ? "You can also paste it into "
          : "Our email address is pending. For now, paste the report into "}
        <a rel="nofollow noreferrer" href="/repository/issues">
          a public issue
        </a>
        , which needs a GitHub account and shows your username. Omit personal
        information, patient data and private screenshots.
      </p>
    </>
  );
}

export default function Contact({ loaderData }: Route.ComponentProps) {
  const { operator, email, report } = loaderData;
  return (
    <Notice title="Contact" updated="26 December 2026">
      <p>
        Immune Routes is an independent educational project based in Bulgaria.
      </p>
      <Card className="mt-6 p-5">
        <strong className="text-primary">Operator and data controller</strong>
        <p className="whitespace-pre-line">
          {operator ||
            "Legal name, business address, phone and registration details pending."}
        </p>
        <strong>Support and privacy</strong>
        {email ? (
          <p>
            <a href={"mailto:" + email}>{email}</a>
          </p>
        ) : (
          <p>Private email address pending.</p>
        )}
      </Card>
      <h2 id="privacy">Privacy and account deletion</h2>
      {email ? (
        <p>
          Email us to request a copy of your data, correct it or delete your
          account. We verify ownership before acting on an account.
        </p>
      ) : (
        <p>
          Until a private address is published, you can{" "}
          <a rel="nofollow noreferrer" href="/repository/contact">
            request a private contact channel
          </a>{" "}
          on GitHub. This request is public and shows your GitHub username.
          Leave the description empty and wait for a private channel.
        </p>
      )}
      <p>
        Never post account or health information publicly. We will never ask for
        your password or a sign-in code. Read about{" "}
        <a href="/privacy#rights">your privacy rights</a>.
      </p>
      <h2 id="corrections">Scientific corrections and feedback</h2>
      {report ? (
        <ClaimReport key={report.id} report={report} email={email} />
      ) : (
        <>
          <p>
            <a rel="nofollow noreferrer" href="/repository/issues">
              Open a public issue
            </a>{" "}
            with the topic, the diagram or wording in question and a source if
            available. Omit personal information, patient data and private
            screenshots.
          </p>
          <p>
            For one claim, find it in the <a href="/evidence">evidence index</a>{" "}
            and choose <strong>Report a problem</strong>. We fill in the claim
            and its source for you.
          </p>
        </>
      )}
      <h2>Security reports</h2>
      <p>
        Use the{" "}
        <a rel="nofollow noreferrer" href="/repository/security">
          private vulnerability form
        </a>{" "}
        for security flaws. If unavailable, follow the{" "}
        <a rel="nofollow noreferrer" href="/repository/policy">
          security reporting instructions
        </a>
        .
      </p>
    </Notice>
  );
}
