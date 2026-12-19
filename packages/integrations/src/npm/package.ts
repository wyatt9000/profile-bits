/** Browser-safe npm identity rules shared by the editor and provider. */
const NPM_PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;

export function normalizeNpmPackageName(value: string): string | undefined {
  const name = value.trim();
  if (name.length < 1 || name.length > 214) {
    return undefined;
  }
  if (!NPM_PACKAGE_NAME.test(name)) {
    return undefined;
  }
  return name;
}
