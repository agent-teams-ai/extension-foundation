import { isAbsolute } from "node:path";

type Environment = Readonly<Record<string, string | undefined>>;

function requiredPath(environment: Environment, name: string, error: string): string {
  const values = Object.entries(environment).filter(([key]) => key.toUpperCase() === name);
  const value = values[0]?.[1];
  if (values.length !== 1 || value === undefined || value.includes("\0") || !isAbsolute(value)) throw new Error(error);
  return value;
}

/** Named inputs do not depend on switches inserted by the Electron launcher. */
export function desktopLaunchInputs(environment: Environment): { readonly node: string; readonly data: string } {
  return { node: requiredPath(environment, "EF_NOTES_NODE_PATH", "notes-node-path-invalid"),
    data: requiredPath(environment, "EF_NOTES_DATA_PATH", "notes-data-path-invalid") };
}
