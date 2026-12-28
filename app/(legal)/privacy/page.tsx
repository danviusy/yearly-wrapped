import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LEGAL_UPDATED } from "@/components/legal";

export const metadata: Metadata = {
  title: "Privacy Policy · Yearly Wrapped",
  description: "What Yearly Wrapped collects, where it is kept and who can see it.",
};

export default function PrivacyPage() {
  return (
    <>
      <h1 className="text-5xl">Privacy Policy</h1>
      <p>Last updated {LEGAL_UPDATED}</p>

      <p>
        Yearly Wrapped lets a host make a photo album and share a link, so
        other people can add their photos to it. This page explains what the
        service collects, where it is kept and who can see it. A{" "}
        <strong>host</strong> is someone who signs in and makes albums. A{" "}
        <strong>guest</strong> is someone who opens a host&rsquo;s link and
        adds photos.
      </p>

      <h2>What we collect</h2>

      <h3>If you are a host</h3>
      <ul>
        <li>
          <strong>Your Google account details.</strong> When you sign in with
          Google we receive your name, email address and profile picture.
        </li>
        <li>
          <strong>Your albums.</strong> The album names and settings you
          choose. If you join someone&rsquo;s album as a co-host, its owner
          sees your name and email address.
        </li>
        <li>
          <strong>Your Google Drive connection, if you turn it on.</strong> We
          store a credential that lets the service add files to your Drive, the
          email address of that Drive account, and the name and ID of the
          folder you choose.
        </li>
      </ul>

      <h3>If you are a guest</h3>
      <ul>
        <li>
          <strong>The name you type.</strong>
        </li>
        <li>
          <strong>The photos you attach.</strong>
        </li>
        <li>
          <strong>The date each photo was taken.</strong> Your browser reads
          this from the photo file if it is there, and you can change it or
          type it yourself.
        </li>
        <li>
          <strong>Any captions you write.</strong>
        </li>
      </ul>
      <p>Guests do not need an account and are not asked for an email address.</p>

      <h3>Details inside photo files</h3>
      <p>
        Photo files can carry hidden details such as the camera model and the
        place the photo was taken. Every photo is saved as a smaller copy
        before it is kept, and that copy does not include these details. The
        date a photo was taken is read in your browser first, so you can see
        and change it.
      </p>

      <h3>Cookies</h3>
      <p>
        We use cookies only to keep hosts signed in and to complete the Google
        Drive connection. We do not use advertising or analytics cookies, and
        guests get no cookies from us.
      </p>

      <h2>How we use it</h2>
      <ul>
        <li>To show a host the photos, names, dates and captions sent to their albums.</li>
        <li>
          To copy those photos, and a table listing each photo&rsquo;s file
          name, caption and sender, into the host&rsquo;s Google Drive, if they
          have connected it.
        </li>
        <li>To keep the service working and to stop misuse.</li>
      </ul>
      <p>We do not sell personal information and we do not use it for advertising.</p>

      <h2>Who can see it</h2>
      <ul>
        <li>
          <strong>The hosts of the album.</strong> Only the host who made the
          album, and any co-hosts they invite, see what guests send. A share
          link lets people add photos. It does not let them see anyone
          else&rsquo;s.
        </li>
        <li>
          <strong>The host&rsquo;s Google Drive.</strong> Once a photo has been
          copied there it is the host&rsquo;s file, kept under Google&rsquo;s
          terms and shared however the host chooses.
        </li>
        <li>
          <strong>Companies that run the service for us.</strong> Supabase
          stores the database and the photo files and handles sign-in. Google
          provides sign-in and Google Drive. Our hosting provider serves the
          website. They process information only to provide those services.
        </li>
        <li>
          <strong>Authorities,</strong> when the law requires it.
        </li>
      </ul>

      <h2>Google Drive access</h2>
      <p>
        If a host connects Google Drive, the service asks for one permission:
        access to the files and folders it creates and the folder the host
        chooses. It uses that only to create folders for albums and to add
        guests&rsquo; photos to them. It cannot see the rest of the
        host&rsquo;s Drive.
      </p>
      <p>
        Yearly Wrapped&rsquo;s use and transfer of information received from
        Google APIs to any other app will adhere to the{" "}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          target="_blank"
          rel="noreferrer"
        >
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements.
      </p>
      <p>
        A host can disconnect Drive at any time in Settings. That removes the
        stored credential and withdraws the permission with Google. Photos
        already in Drive stay there.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>
          Photos, names, dates and captions are kept until the host removes the
          submission or deletes the album.
        </li>
        <li>
          Deleting an album removes its photos from the service. It does not
          remove copies already in the host&rsquo;s Google Drive.
        </li>
        <li>Host account details are kept until the account is deleted.</li>
      </ul>

      <h2>Your choices</h2>
      <ul>
        <li>
          <strong>Guests:</strong> to have a photo removed, ask the host who
          sent you the link. If you cannot reach them, contact us and we will
          help.
        </li>
        <li>
          <strong>Hosts:</strong> you can delete submissions and albums
          yourself. To delete your account and everything in it, contact us.
        </li>
        <li>
          Anyone can ask us for a copy of the information we hold about them,
          or ask us to correct or delete it.
        </li>
      </ul>

      <h2>Children</h2>
      <p>
        The service is not meant for children under 13, and we do not knowingly
        collect information from them. Hosts and guests should take care with
        photos that show children.
      </p>

      <h2>Changes to this policy</h2>
      <p>
        If this policy changes, the new version will be posted here with a new
        date.
      </p>

      <h2>Contact</h2>
      <p>
        For any question about privacy, <ContactLine />. See also the{" "}
        <Link href="/terms">Terms of Service</Link>.
      </p>
    </>
  );
}
