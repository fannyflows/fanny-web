export {};

type ExampleStep = {
  stepId: string;
  stepName: string;
  outcome: string;
  result: Record<string, unknown>;
  resolvedParams: Record<string, unknown>;
};

type ExampleReport = {
  results: Array<{
    status: string;
    flow: { name: string };
    vars: Record<string, unknown>;
    steps: ExampleStep[];
  }>;
};

declare global {
  interface Window {
    fannyExample?: {
      pause: () => void;
      setPace: (pace: 'follow' | 'fast' | 'demo') => void;
      runAll: () => Promise<ExampleReport>;
      runFlow: (flowId: string) => Promise<ExampleReport>;
    };
    fannyMcpBridge?: {
      close: () => void;
    };
  }
}
