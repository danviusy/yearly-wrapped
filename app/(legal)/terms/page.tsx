import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LEGAL_UPDATED } from "@/components/legal";

export const metadata: Metadata = {
  title: "Terms of Service · Yearly Wrapped",
  description: "The rules for using Yearly Wrapped as a host or a guest.",
};

export default function TermsPage() {
  return (
    <>
      <h1 className="text-5xl">Terms of Service</h1>
      <p>Last updated {LEGAL_UPDATED}</p>

      <p>
        These terms cover your use of Yearly Wrapped, a service for collecting
        photos from other people into an album. By signing in as a host, or by
        sending photos as a guest, you agree to them. If you do not agree,
        please do not use the service.
      </p>

      <h2>The service</h2>
      <p>
        A host signs in with Google, makes an album and shares its link. Guests
        open the link, type their name and add photos. The host sees what was
        sent and can have it copied to their own Google Drive.
      </p>

      <h2>If you are a host</h2>
      <ul>
        <li>
          You are responsible for your account and for who you give your album
          links to. Anyone with a link can add photos until you close the
          album.
        </li>
        <li>
          You decide what happens to the photos you receive. Use them only in
          ways the people who sent them, and the people shown in them, would
          reasonably expect.
        </li>
        <li>
          If you connect Google Drive, your use of Drive stays under
          Google&rsquo;s own terms.
        </li>
        <li>
          Remove a submission when the person who sent it asks you to.
        </li>
      </ul>

      <h2>If you are a guest</h2>
      <ul>
        <li>
          Add only photos you took or have permission to share, and think about
          the people shown in them.
        </li>
        <li>
          You keep the rights to your photos. By sending them you allow us to
          store them and show them to the host of the album, and you allow the
          host to keep a copy.
        </li>
        <li>
          Once a photo is in the host&rsquo;s Google Drive, we can no longer
          remove it. Ask the host.
        </li>
      </ul>

      <h2>What is not allowed</h2>
      <ul>
        <li>Photos or text that are illegal, or that harass, threaten or exploit anyone.</li>
        <li>Sexual content involving anyone under 18.</li>
        <li>Photos that break someone else&rsquo;s copyright or privacy.</li>
        <li>
          Attempts to break the service, get into other people&rsquo;s albums,
          or flood an album with uploads.
        </li>
      </ul>
      <p>
        We may remove content, close albums or close accounts that break these
        rules.
      </p>

      <h2>Keep your own copies</h2>
      <p>
        The service is provided as it is, without guarantees. It may be
        unavailable at times, and photos could be lost. Do not use it as the
        only place a photo is kept.
      </p>

      <h2>Liability</h2>
      <p>
        As far as the law allows, we are not liable for indirect losses or for
        the loss of photos or other content, and we are not responsible for
        what hosts or guests upload or do with it. Nothing in these terms
        limits rights you have under the law that cannot be limited.
      </p>

      <h2>Ending use</h2>
      <p>
        You can stop using the service at any time. Hosts can delete their
        albums, and can ask us to delete their account. We may suspend or end
        the service, or your access to it.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        If these terms change, the new version will be posted here with a new
        date. Continuing to use the service after a change means you accept
        it.
      </p>

      <h2>Contact</h2>
      <p>
        For any question about these terms, <ContactLine />. See also the{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </>
  );
}
