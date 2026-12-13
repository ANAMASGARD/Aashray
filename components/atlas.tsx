"use client";
import dynamic from "next/dynamic";
import type { Incident, Resource, Point } from "@/lib/domain";
import { needFor } from "@/lib/facilities";
import { AssistancePanel, useAssistance } from "./assistance";

// Leave text, voice and the service list usable during WebGL startup.
const MapCanvas = dynamic(() => import("./map-canvas"), {
  ssr: false,
  loading: () => (
    <div className="map-loading" role="status">
      Loading rescue map…
    </div>
  ),
});

export type AtlasProps = {
  user?: string;
  command?: "public" | "reporter" | "admin";
  focus?: Point;
  onPick?: (p: Point) => void;
  resources?: Resource[];
  incident?: Incident;
  simulation?: boolean;
};

export default function Atlas(props: AtlasProps) {
  const { command, focus, incident } = props;
  const reporting = command === "public" || command === "reporter";
  const help = useAssistance(
    command === "reporter" || !!props.user,
    reporting ? focus : undefined,
    reporting && incident ? needFor(incident.category) : undefined,
  );
  return (
    <div className={command ? "command-layout" : "stack"}>
      {reporting && <AssistancePanel help={help} user={props.user} />}
      <MapCanvas {...props} help={help} />
    </div>
  );
}
