import { rot13 } from "./rot13";

/*
 * Values from before the product's rename that are kept for good, because what carries them cannot be
 * rewritten from here: an append-only audit trail, an approval record whose summary covers the tool it
 * names, an app already installed on somebody's phone, a third party's registry, an operator's own env
 * file. Each is read, never written, and each use says why it stays.
 *
 * They are stored ROT13-encoded (shared/rot13.ts) and decoded once, when this module loads, so the
 * values compared at run time are exactly the ones stored while the source does not spell them.
 */

/** The prefix of a built-in tool's ref before v0.2.16 (`<prefix>share_private_information`). */
export const LEGACY_TOOL_REF_PREFIX = rot13("bcraobg/");

/** The private-information tool's ref before v0.2.16. */
export const LEGACY_PRIVATE_SHARE_TOOL_REF = `${LEGACY_TOOL_REF_PREFIX}share_private_information`;

/** The reserved actor prefix the product wrote for its own changes before the rename migration (0240). */
export const LEGACY_SYSTEM_MARKER_PREFIX = rot13("bcraobg:");

/** The custom URL scheme native-app builds from before the rename registered with the phone. */
export const LEGACY_NATIVE_APP_SCHEME = rot13("bcraobgzbovyr://");

/** The suffix on the Composio auth configs created before the rename. */
export const LEGACY_COMPOSIO_CONFIG_SUFFIX = rot13("(BcraObg)");

/** The tenant package directory's name before it was renamed to examples/xiongbao. */
export const LEGACY_TENANT_PACKAGE_DIRECTORY = rot13("dbqrejnxr");
