import { areaInfo } from './destinations';
import { whereOptions } from './search-options';
import { homes } from './units';

/** The search's suggestions as this build has them. One object, so a page that hands it to two searches carries it once. */
export const whereSource = { options: whereOptions(areaInfo, homes), areas: areaInfo, asOf: homes.generatedAt };
