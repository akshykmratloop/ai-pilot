import type { ApiStrings } from "./api";
import type { ClassroomStrings } from "./classroom";
import type { LauncherStrings } from "./launcher";
import type { ShellStrings } from "./shell";
import type { VoiceStrings } from "./voice";

/**
 * The five domains, in the order the student meets them.
 *
 * One file per domain, beside each pair of dictionaries, for the reason that split the
 * dictionaries: the 200-line rule has no data-file exemption, and a single interface file was
 * already at 180 of its 200 lines before task 1.6 commit 4a added nine more keys.
 */
export interface Catalog {
  launcher: LauncherStrings;
  classroom: ClassroomStrings;
  shell: ShellStrings;
  voice: VoiceStrings;
  api: ApiStrings;
}
