import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

type Position = [number, number, ...number[]];
type PolygonGeometry = {
  type: "Polygon";
  coordinates: Position[][];
};
type MultiPolygonGeometry = {
  type: "MultiPolygon";
  coordinates: Position[][][];
};
type StateFeature = {
  type: "Feature";
  properties: { ST_CODE: string; ST_NAME: string };
  geometry: PolygonGeometry | MultiPolygonGeometry;
};
type StateFeatureCollection = {
  type: "FeatureCollection";
  features: StateFeature[];
};
type ProjectedState = { code: string; name: string; path: string };

const MAP_WIDTH = 520;
const MAP_HEIGHT = 580;
const MAP_PADDING = 16;

const STATE_ALIASES: Record<string, string> = {
  chattisgarh: "chhattisgarh",
  delhi: "nct of delhi",
  orissa: "odisha",
  uttaranchal: "uttarakhand",
};

export function normalizeStateName(name: string): string {
  const normalized = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return STATE_ALIASES[normalized] ?? normalized;
}

function getRings(geometry: StateFeature["geometry"]): Position[][] {
  return geometry.type === "Polygon"
    ? geometry.coordinates
    : geometry.coordinates.flat();
}

function projectStates(features: StateFeature[]): ProjectedState[] {
  const allPositions = features.flatMap((feature) =>
    getRings(feature.geometry).flat(),
  );
  const bounds = allPositions.reduce(
    (current, [longitude, latitude]) => ({
      minLongitude: Math.min(current.minLongitude, longitude),
      maxLongitude: Math.max(current.maxLongitude, longitude),
      minLatitude: Math.min(current.minLatitude, latitude),
      maxLatitude: Math.max(current.maxLatitude, latitude),
    }),
    {
      minLongitude: Infinity,
      maxLongitude: -Infinity,
      minLatitude: Infinity,
      maxLatitude: -Infinity,
    },
  );
  const { minLongitude, maxLongitude, minLatitude, maxLatitude } = bounds;
  const scale = Math.min(
    (MAP_WIDTH - MAP_PADDING * 2) / (maxLongitude - minLongitude),
    (MAP_HEIGHT - MAP_PADDING * 2) / (maxLatitude - minLatitude),
  );
  const contentWidth = (maxLongitude - minLongitude) * scale;
  const contentHeight = (maxLatitude - minLatitude) * scale;
  const offsetX = (MAP_WIDTH - contentWidth) / 2;
  const offsetY = (MAP_HEIGHT - contentHeight) / 2;
  const project = (position: Position) => {
    const x = offsetX + (position[0] - minLongitude) * scale;
    const y = MAP_HEIGHT - offsetY - (position[1] - minLatitude) * scale;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  };

  return features.map((feature) => ({
    code: feature.properties.ST_CODE,
    name: feature.properties.ST_NAME,
    path: getRings(feature.geometry)
      .map((ring) =>
        `${ring
          .map((position, index) => `${index === 0 ? "M" : "L"}${project(position)}`)
          .join(" ")} Z`,
      )
      .join(" "),
  }));
}

async function loadStateOutlines(signal?: AbortSignal): Promise<StateFeatureCollection> {
  const response = await fetch("/data/india-state-outlines.geojson", { signal });
  if (!response.ok) {
    throw new Error(`State boundary data request failed (${response.status}).`);
  }
  return response.json() as Promise<StateFeatureCollection>;
}

export function StateOutlineMap({
  selectedState,
  onSelectState,
}: {
  selectedState?: string;
  onSelectState: (state: string) => void;
}) {
  const mapQuery = useQuery({
    queryKey: ["india-state-outlines"],
    queryFn: ({ signal }) => loadStateOutlines(signal),
    retry: false,
    staleTime: Infinity,
  });
  const states = useMemo(
    () => projectStates(mapQuery.data?.features ?? []),
    [mapQuery.data],
  );
  const selectedKey = selectedState ? normalizeStateName(selectedState) : "";
  const isSelected = (name: string) =>
    Boolean(selectedKey) && normalizeStateName(name) === selectedKey;

  if (mapQuery.isLoading) {
    return (
      <p className="text-sm text-dark-olive/70" role="status">
        Loading state outline map…
      </p>
    );
  }
  if (mapQuery.isError) {
    return (
      <p className="text-sm text-terracotta-deep" role="alert">
        State outline map is unavailable.
      </p>
    );
  }

  return (
    <svg
      aria-label="India state and union territory outlines"
      className="mx-auto h-auto max-h-[34rem] w-full"
      role="group"
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
    >
      {states.map((state) => (
        <path
          key={state.code}
          aria-label={`Select ${state.name}`}
          aria-pressed={isSelected(state.name)}
          className={`cursor-pointer stroke-white stroke-[1.2] transition-colors focus:outline-none focus:stroke-dark-olive ${
            isSelected(state.name)
              ? "fill-terracotta"
              : "fill-olive/70 hover:fill-terracotta/70"
          }`}
          d={state.path}
          onClick={() => onSelectState(state.name)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelectState(state.name);
            }
          }}
          role="button"
          tabIndex={0}
        />
      ))}
    </svg>
  );
}
