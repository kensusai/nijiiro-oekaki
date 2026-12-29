/** Version of plaza.json and settings.json. Bump when their stored shape changes. */
export const SAVE_FORMAT_VERSION = 1;

/**
 * Version written to a work's meta.json and to draft.json. Version 1 had drawings only;
 * version 2 added the kind of work (docs/adr/0010). Version 1 files are still read.
 */
export const ARTWORK_FORMAT_VERSION = 2;
