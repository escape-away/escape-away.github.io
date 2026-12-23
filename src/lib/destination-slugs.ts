/** The areas the site has a page and a written guide for (data/destinations.json), apart from the guides, for the browser. */
export const destinationSlugs = ['cairo', 'sheikh-zayed', 'north-coast', 'el-alamein', 'gouna', 'taba'] as const;
export type DestinationSlug = (typeof destinationSlugs)[number];
