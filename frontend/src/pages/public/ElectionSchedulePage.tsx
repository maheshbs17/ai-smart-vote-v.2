import { PublicElectionListings } from "./PublicElectionListings";

export function ElectionSchedulePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-14 sm:px-8">
      <h1 className="font-display text-4xl font-semibold text-dark-olive">
        Public Election Schedule
      </h1>
      <PublicElectionListings view="schedule" />
    </div>
  );
}
