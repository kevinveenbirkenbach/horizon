export const PRIMARY = "skyline.test";
export const HOST = `horizon.${PRIMARY}`;
export const ONION = `${"a".repeat(55)}d.onion`;
export const PAGE = `https://www.${PRIMARY}`;
export const USER_AGENT = `horizon-proof (${PRIMARY})`;
export const ELEVATION = "elevation.upstream.test";
export const MAP = "map.upstream.test";
export const TILE_ZOOM = 11;
export const MAX_COLUMN = 2 ** TILE_ZOOM - 1;
export const DAY_LIMIT = 100;
export const VIEW = 32;
export const NAMES_PORT = 5399;
export const UPSTREAM_PORT = 8443;
export const FRONT_PORTS = {80: 18080, 443: 18443};
export const AUTHORITY = "/etc/ssl/certs/horizon-authority.crt";
export const IMAGE =
  "openresty/openresty:1.31.9.1-alpine@sha256:604c8c67ac5531f564c4ad282a8c3bb137c5a5ecb6caefb6e4354fae9d96b637";

export const required = (name, meaning) => {
  if (!process.env[name]) {
    throw new Error(`${name} is not set: ${meaning}`);
  }
  return process.env[name];
};

export const renderFolder = () => required("RENDER_DIR", "name the folder render.mjs writes the server files to");
