import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "../../services/api";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { StatusBadge } from "../../components/ui/Badge";
import { useUiStore } from "../../stores/uiStore";

export function AdminRoleRequestsPage() {
  const queryClient = useQueryClient();
  const addToast = useUiStore((state) => state.addToast);
  const requests = useQuery({
    queryKey: ["admin-role-requests"],
    queryFn: adminApi.listRoleAccessRequests,
    retry: false,
  });
  const review = useMutation({
    mutationFn: ({ userId, decision }: { userId: string; decision: "approved" | "rejected" }) =>
      adminApi.reviewRoleAccessRequest(userId, decision),
    onSuccess: (_result, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin-role-requests"] });
      addToast({
        title: variables.decision === "approved" ? "Role request approved" : "Role request rejected",
        variant: "success",
      });
    },
    onError: (error) => {
      addToast({
        title: "Could not review role request",
        description: error instanceof Error ? error.message : "Try again.",
        variant: "error",
      });
    },
  });

  if (requests.isLoading) return <Skeleton className="h-64 w-full" />;
  if (requests.isError) {
    return (
      <EmptyState
        description="Role access requests could not be loaded. Try again later."
        title="Requests unavailable"
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-olive-deep">Administration</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-dark-olive">
          Role access requests
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dark-olive/70">
          Approving a request activates the account with its requested role. Review each applicant before granting access.
        </p>
      </div>

      {requests.data?.length ? (
        <div className="space-y-4">
          {requests.data.map((request) => (
            <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between" key={request.id}>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-lg font-bold text-dark-olive">{request.fullName}</h2>
                  <StatusBadge variant="warning">Pending review</StatusBadge>
                </div>
                <p className="text-sm text-dark-olive/75">{request.email}</p>
                <p className="text-sm font-semibold capitalize text-dark-olive">
                  Requested role: {request.requestedRole.replaceAll("_", " ")}
                </p>
                <p className="text-xs text-dark-olive/60">
                  Submitted {new Date(request.requestedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex gap-3">
                <Button
                  disabled={review.isPending}
                  isLoading={review.isPending && review.variables?.userId === request.userId && review.variables.decision === "approved"}
                  onClick={() => review.mutate({ userId: request.userId, decision: "approved" })}
                  type="button"
                  variant="primary"
                >
                  Approve
                </Button>
                <Button
                  disabled={review.isPending}
                  isLoading={review.isPending && review.variables?.userId === request.userId && review.variables.decision === "rejected"}
                  onClick={() => review.mutate({ userId: request.userId, decision: "rejected" })}
                  type="button"
                  variant="outline"
                >
                  Reject
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          description="New role access requests will appear here for trusted review."
          title="No pending requests"
        />
      )}
    </div>
  );
}
