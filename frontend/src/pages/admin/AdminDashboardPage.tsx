import { useQuery } from "@tanstack/react-query";
import { adminApi, ApiError } from "../../services/api";
import { Card } from "../../components/ui/Card";
import { StatusBadge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { AnimatedCounter } from "../../components/animations/AnimatedCounter";

export function AdminDashboardPage() {
  const query = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => adminApi.getOverview(),
    retry: false,
  });

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;

  if (query.isError || !query.data) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-3xl font-semibold text-dark-olive">
          Administrator Overview
        </h1>
        <EmptyState
          description={
            query.error instanceof ApiError && query.error.isEndpointUnavailable
              ? "The administrator overview endpoint (/api/v1/admin/overview) is not yet available on the backend."
              : "Unable to load operational statistics."
          }
          title="Admin Statistics Unavailable"
        />
      </div>
    );
  }

  const s = query.data;
  const metrics = [
    { label: "Registered Voters", value: s.registeredVoters },
    { label: "Eligible Voters", value: s.eligibleVoters },
    { label: "Active Elections", value: s.activeElections },
    { label: "Upcoming Elections", value: s.upcomingElections },
    { label: "Completed Elections", value: s.completedElections },
    { label: "Biometric Enrolled", value: s.biometricEnrolledCount },
    { label: "Verification Failures (24h)", value: s.verificationFailures24h },
    { label: "Security Alerts Open", value: s.securityAlertsOpen },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-olive-deep">
            Administration
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-dark-olive">
            Operational Overview
          </h1>
        </div>
        <StatusBadge
          variant={
            s.systemHealth === "healthy"
              ? "success"
              : s.systemHealth === "degraded"
                ? "warning"
                : "error"
          }
        >
          System: {s.systemHealth}
        </StatusBadge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m) => (
          <Card key={m.label} variant="default">
            <p className="text-xs font-semibold uppercase tracking-wider text-dark-olive/60">
              {m.label}
            </p>
            <p className="mt-2 font-heading text-3xl font-extrabold text-dark-olive">
              <AnimatedCounter value={m.value} />
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
