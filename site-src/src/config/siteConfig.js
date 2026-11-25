import rawConfig from '../../../site.config.json';

export const SITE_CONFIG = rawConfig;
export const SITE_NAME = rawConfig.siteName;
export const SITE_DOMAIN = rawConfig.domain;
export const MUNICIPALITY = rawConfig.municipality;
export const REGION = rawConfig.region;
export const CONTACT_EMAIL = rawConfig.contactEmail;
export const GA4_ID = rawConfig.ga4Id;
export const GEO = rawConfig.geo;
export const COMMUNITIES = rawConfig.communities || [];
export const OUT_OF_AREA_TOWNS = rawConfig.outOfAreaTowns || [];
export const SWEEP_PLAZAS = rawConfig.sweepPlazas || [];
export const BRAND = rawConfig.brand || {};

export default SITE_CONFIG;
