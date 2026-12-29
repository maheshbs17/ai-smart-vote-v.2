import { PublicElectionListings } from "./PublicElectionListings";

export function UpcomingElectionsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-14 sm:px-8">
      <div>
        <h1 className="font-display text-4xl font-semibold text-dark-olive">
          Upcoming &amp; Active Public Elections
        </h1>
        <p className="mt-2 text-sm text-dark-olive/75">
          Filter by election scope. Voting times are shown in your local time zone.
        </p>
      </div>
      <PublicElectionListings view="elections" />
    </div>
  );
}
