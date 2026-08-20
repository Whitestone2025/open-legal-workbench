import * as path from "node:path";

export function pathWithin(base, target, pathApi = path) {
  const relativePath = pathApi.relative(pathApi.resolve(base), pathApi.resolve(target));
  return relativePath === "" || (
    relativePath !== ".." &&
    !relativePath.startsWith(`..${pathApi.sep}`) &&
    !pathApi.isAbsolute(relativePath)
  );
}
