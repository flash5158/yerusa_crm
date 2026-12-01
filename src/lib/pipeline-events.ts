import { EventEmitter } from "node:events";

export interface PipelineStreamEvent {
  type:
    | "stage_changed"
    | "client_created"
    | "client_updated"
    | "client_deleted"
    | "clients_reassigned";
  clientId?: string;
  assignedToId?: string;
  previousAssignedToId?: string;
  fromStage?: string | null;
  toStage?: string;
  actorId: string;
  actorName: string;
  timestamp: string;
}

const EVENT_NAME = "pipeline:change";

const globalForPipeline = globalThis as unknown as {
  pipelineBus?: EventEmitter;
};

function getPipelineBus(): EventEmitter {
  if (!globalForPipeline.pipelineBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForPipeline.pipelineBus = emitter;
  }
  return globalForPipeline.pipelineBus;
}

export function emitPipelineEvent(event: Omit<PipelineStreamEvent, "timestamp">) {
  const payload: PipelineStreamEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  getPipelineBus().emit(EVENT_NAME, payload);
}

export function subscribePipelineEvents(
  listener: (event: PipelineStreamEvent) => void
): () => void {
  const bus = getPipelineBus();
  bus.on(EVENT_NAME, listener);
  return () => {
    bus.off(EVENT_NAME, listener);
  };
}
