import type { CatalogIssue } from './types.js';
import schemaDoc from '../schema/1.0.json';

type SchemaNode = {
  type?: string | string[];
  properties?: Record<string, SchemaNode>;
  required?: string[];
  additionalProperties?: boolean | SchemaNode;
  items?: SchemaNode;
  enum?: unknown[];
  oneOf?: SchemaNode[];
  $ref?: string;
  pattern?: string;
  minLength?: number;
  minimum?: number;
  exclusiveMinimum?: number;
  minItems?: number;
  description?: string;
  default?: unknown;
  title?: string;
};

type SchemaRoot = SchemaNode & {
  $id?: string;
  $schema?: string;
  $defs?: Record<string, SchemaNode>;
};

const schema = schemaDoc as SchemaRoot;

function typeName(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function matchesType(value: unknown, expected: string): boolean {
  switch (expected) {
    case 'object':
      return (
        value !== null && typeof value === 'object' && !Array.isArray(value)
      );
    case 'array':
      return Array.isArray(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'string':
      return typeof value === 'string';
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
    default:
      return false;
  }
}

function resolveRef(ref: string): SchemaNode {
  const prefix = '#/$defs/';
  if (!ref.startsWith(prefix)) {
    throw new Error(`Unsupported schema $ref: ${ref}`);
  }
  const name = ref.slice(prefix.length);
  const def = schema.$defs?.[name];
  if (!def) {
    throw new Error(`Unknown schema $defs entry: ${name}`);
  }
  return def;
}

function effective(node: SchemaNode): SchemaNode {
  if (!node.$ref) return node;
  const resolved = resolveRef(node.$ref);
  // Keep sibling keywords (e.g. description) from the ref site.
  const rest = { ...node };
  delete rest.$ref;
  return { ...resolved, ...rest };
}

/**
 * Validate `value` against the Fanny Flow Format 1.0 JSON Schema.
 * Returns path-annotated issues; does not throw.
 */
export function validateAgainstSchema(value: unknown): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  checkNode(schema, value, '', issues);
  return issues;
}

function checkNode(
  rawNode: SchemaNode,
  value: unknown,
  path: string,
  issues: CatalogIssue[],
): void {
  const node = effective(rawNode);
  const label = path || '(root)';

  if (node.oneOf) {
    const branchErrors: CatalogIssue[][] = [];
    for (const branch of node.oneOf) {
      const local: CatalogIssue[] = [];
      checkNode(branch, value, path, local);
      if (local.length === 0) return;
      branchErrors.push(local);
    }
    // Pick the shortest failure set for a clearer message.
    branchErrors.sort((a, b) => a.length - b.length);
    issues.push(
      ...(branchErrors[0] ?? [
        { path: label, message: 'value did not match any oneOf branch' },
      ]),
    );
    return;
  }

  if (node.type) {
    const types = Array.isArray(node.type) ? node.type : [node.type];
    if (!types.some((t) => matchesType(value, t))) {
      issues.push({
        path: label,
        message: `expected ${types.join(' | ')}, got ${typeName(value)}`,
      });
      return;
    }
  }

  if (node.enum && !node.enum.some((entry) => Object.is(entry, value))) {
    issues.push({
      path: label,
      message: `expected one of ${JSON.stringify(node.enum)}, got ${JSON.stringify(value)}`,
    });
  }

  if (typeof value === 'string') {
    if (node.minLength !== undefined && value.length < node.minLength) {
      issues.push({
        path: label,
        message: `string shorter than minLength ${node.minLength}`,
      });
    }
    if (node.pattern) {
      const re = new RegExp(node.pattern);
      if (!re.test(value)) {
        issues.push({
          path: label,
          message: `string does not match pattern ${node.pattern}`,
        });
      }
    }
  }

  if (typeof value === 'number') {
    if (node.minimum !== undefined && value < node.minimum) {
      issues.push({
        path: label,
        message: `number ${value} is below minimum ${node.minimum}`,
      });
    }
    if (node.exclusiveMinimum !== undefined && value <= node.exclusiveMinimum) {
      issues.push({
        path: label,
        message: `number ${value} is not greater than exclusiveMinimum ${node.exclusiveMinimum}`,
      });
    }
  }

  if (Array.isArray(value)) {
    if (node.minItems !== undefined && value.length < node.minItems) {
      issues.push({
        path: label,
        message: `array shorter than minItems ${node.minItems}`,
      });
    }
    if (node.items) {
      value.forEach((item, index) => {
        checkNode(node.items!, item, `${path}[${index}]`, issues);
      });
    }
    return;
  }

  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const props = node.properties ?? {};

    for (const key of node.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(obj, key)) {
        issues.push({
          path: label,
          message: `missing required "${key}"`,
        });
      }
    }

    if (node.additionalProperties === false) {
      for (const key of Object.keys(obj)) {
        if (!Object.prototype.hasOwnProperty.call(props, key)) {
          issues.push({
            path: label,
            message: `unknown key "${key}"`,
          });
        }
      }
    }

    for (const [key, child] of Object.entries(obj)) {
      const childPath = path ? `${path}.${key}` : key;
      if (Object.prototype.hasOwnProperty.call(props, key)) {
        checkNode(props[key]!, child, childPath, issues);
      } else if (
        node.additionalProperties &&
        typeof node.additionalProperties === 'object'
      ) {
        checkNode(node.additionalProperties, child, childPath, issues);
      }
    }
  }
}

/** The vendored schema document (for tests / tooling). */
export function getVendoredSchema(): SchemaRoot {
  return schema;
}
