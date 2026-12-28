import type { ActionHandler, RegisterActionOptions } from './types.js';

export type RegisteredAction = {
  handler: ActionHandler;
  mutates: boolean;
};

/** Maps action names to handlers for one runner instance. */
export class ActionRegistry {
  private readonly handlers = new Map<string, RegisteredAction>();

  register(
    name: string,
    handler: ActionHandler,
    options: RegisterActionOptions = {},
  ): void {
    if (!name || typeof name !== 'string') {
      throw new Error('Action name must be a non-empty string');
    }
    this.handlers.set(name, {
      handler,
      mutates: Boolean(options.mutates),
    });
  }

  unregister(name: string): boolean {
    return this.handlers.delete(name);
  }

  clear(): void {
    this.handlers.clear();
  }

  has(name: string): boolean {
    return this.handlers.has(name);
  }

  get(name: string): RegisteredAction | undefined {
    return this.handlers.get(name);
  }

  get registeredActions(): string[] {
    return [...this.handlers.keys()].sort();
  }
}

/** Clear message when no handler is registered. */
export function unknownActionMessage(action: string): string {
  return `No handler registered for action "${action}"`;
}

/** Clear message when a portable `ui.*` action has no DOM driver yet. */
export function uiActionUnavailableMessage(action: string): string {
  return (
    `Action "${action}" is not available: the web DOM driver is not ` +
    'implemented yet'
  );
}
