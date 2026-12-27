import { rewriteIncomingSharePath } from "../src/lib/pending-share";

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return rewriteIncomingSharePath(path);
}
