export {};

declare global {
  interface Window {
    fannyExample?: {
      pause: () => void;
      runAll: () => Promise<{
        results: Array<{
          status: string;
          vars: Record<string, unknown>;
          steps: Array<{
            stepId: string;
            outcome: string;
            result: Record<string, unknown>;
            resolvedParams: Record<string, unknown>;
          }>;
        }>;
      }>;
    };
  }
}
