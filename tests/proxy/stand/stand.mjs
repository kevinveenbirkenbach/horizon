import {execFileSync, spawnSync} from "node:child_process";
import {cpSync, mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {createCertificates} from "./certificates.mjs";
import {startNames} from "./names.mjs";
import {rewrite} from "./rewrite.mjs";
import {AUTHORITY, ELEVATION, FRONT_PORTS, HOST, IMAGE, MAP, PAGE, renderFolder} from "./settings.mjs";
import {startUpstream} from "./upstream.mjs";
import {reader, visit} from "./visitor.mjs";

const CONTAINER = "horizon-tile-proxy";
const DEADLINE = 20000;
const PAUSE = 50;

const AUTHORITIES = ["authority", "stranger"];
const LEAVES = [
  {name: "front", signer: "authority", hosts: [HOST]},
  {name: "service", signer: "authority", hosts: [ELEVATION, MAP]},
  {name: "misnamed", signer: "authority", hosts: ["other.upstream.test"]},
  {name: "selfmade", signer: "stranger", hosts: [ELEVATION, MAP]},
];

export const docker = (...args) => execFileSync("docker", args, {encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]});

const logs = () => {
  const {stdout, stderr} = spawnSync("docker", ["logs", CONTAINER], {encoding: "utf8"});
  return stdout + stderr;
};

export const until = async (check, awaited) => {
  const end = Date.now() + DEADLINE;
  while (Date.now() < end) {
    const found = await check();
    if (found) {
      return found;
    }
    await new Promise((done) => setTimeout(done, PAUSE));
  }
  throw new Error(`${awaited} did not happen within ${DEADLINE} ms`);
};

const mounts = (rendered, certificates) =>
  [
    [join(rendered, "etc/nginx"), "/etc/nginx"],
    [join(rendered, "etc/nginx/nginx.conf"), "/usr/local/openresty/nginx/conf/nginx.conf"],
    [join(certificates, "front.crt"), `/etc/letsencrypt/live/${HOST}/fullchain.pem`],
    [join(certificates, "front.key"), `/etc/letsencrypt/live/${HOST}/privkey.pem`],
    [join(certificates, "authority.crt"), AUTHORITY],
  ].flatMap(([source, target]) => ["-v", `${source}:${target}:ro`]);

const startContainer = (folder, rendered) => {
  docker("rm", "-f", CONTAINER);
  const files = mounts(rendered, folder);
  docker("run", "-d", "--name", CONTAINER, "--network", "host", ...files, IMAGE, "openresty", "-g", "daemon off;");
};

const serving = async (get) => {
  const answers = () => get("/", reader()).then(({status}) => status === 404, () => false);
  await until(answers, "the start of the proxy").catch((error) => {
    throw new Error(`${error.message}\n${logs()}`);
  });
};

const withDualStack = (folder) => {
  const copy = join(folder, "rendered");
  const plain = new RegExp(`^\\s*listen ${FRONT_PORTS[443]}\\b.*\\n`, "gm");
  const standard = new RegExp(`listen \\[::\\]:${FRONT_PORTS[443]}\\b.* default_server`);
  cpSync(renderFolder(), copy, {recursive: true});
  rewrite(copy, (text) => text.replace(plain, "").replace(standard, "$& ipv6only=off"));
  return copy;
};

export const startStand = async ({dualStack = false} = {}) => {
  const folder = mkdtempSync(join(tmpdir(), "horizon-proxy-"));
  const stops = [() => rmSync(folder, {recursive: true})];
  const stop = () => stops.reverse().forEach((end) => end());
  try {
    const certificates = createCertificates({image: IMAGE, folder, authorities: AUTHORITIES, leaves: LEAVES});
    const names = await startNames();
    stops.push(names.stop);
    const upstream = await startUpstream(certificates.service);
    stops.push(upstream.stop, () => docker("rm", "-f", CONTAINER));
    startContainer(folder, dualStack ? withDualStack(folder) : resolve(renderFolder()));
    const front = {host: HOST, ca: certificates.authority.cert};
    const get = (path, {from, method, body, ...headers}) => visit(front, from, {path, method, body, headers});
    await serving(get);
    const tile = (path, options) => get(path, {Origin: PAGE, ...options});
    return {get, tile, serving: () => serving(get), upstream, certificates, logs, container: CONTAINER, stop};
  } catch (error) {
    stop();
    throw error;
  }
};
