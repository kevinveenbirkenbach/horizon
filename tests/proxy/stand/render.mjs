import {spawnSync} from "node:child_process";
import {existsSync, readFileSync, readdirSync, readlinkSync, symlinkSync, writeFileSync} from "node:fs";
import {delimiter, join, resolve} from "node:path";
import {AUTHORITY, DAY_LIMIT, ELEVATION, FRONT_PORTS, IMAGE, MAP, NAMES_PORT, ONION, PRIMARY, UPSTREAM_PORT, USER_AGENT, renderFolder, required} from "./settings.mjs";

const HERE = import.meta.dirname;
const ROLE = resolve(HERE, "../../../ansible/roles/web-app-cst-horizon");

const variables = (out) => ({
  out,
  ansible_python_interpreter: "{{ ansible_playbook_python }}",
  DOMAIN_PRIMARY: PRIMARY,
  NETWORK_PUBLIC_DNS_RESOLVERS: [`127.0.0.1:${NAMES_PORT}`],
  HORIZON_ELEVATION_UPSTREAM: `https://${ELEVATION}:${UPSTREAM_PORT}/tiles/terrarium`,
  HORIZON_MAP_UPSTREAM: `https://${MAP}:${UPSTREAM_PORT}`,
  HORIZON_UPSTREAM_CA: AUTHORITY,
  HORIZON_USER_AGENT: USER_AGENT,
  HORIZON_GLOBAL_RATE: 10,
  HORIZON_GLOBAL_BURST: 50,
  HORIZON_DAY_LIMIT: DAY_LIMIT,
  applications: {"svc-net-tor": {services: {tor: {node: ONION}}}},
});

const link = (target, path) => {
  if (!existsSync(path)) {
    symlinkSync(target, path);
  }
  if (readlinkSync(path) !== target) {
    throw new Error(`${path} already exists and is no link to ${target}`);
  }
};

// Exception: another program held 443 on one of GitHub's machines, and core names both ports in its templates.
const moveFromTakenPorts = (folder) => {
  for (const entry of readdirSync(folder, {recursive: true, withFileTypes: true}).filter((found) => found.isFile())) {
    const path = join(entry.parentPath, entry.name);
    writeFileSync(path, readFileSync(path, "utf8").replace(/^(\s*listen (?:\[::\]:)?)(80|443)\b/gm, (_, start, port) => start + FRONT_PORTS[port]));
  }
};

const render = (core, out) => {
  link(ROLE, join(core, "roles/web-app-cst-horizon"));
  link(join(HERE, "render.yml"), join(core, "horizon-render.yml"));
  const filters = ["plugins/filter", "roles/sys-front-inj-all/filter_plugins"].map((path) => join(core, path));
  const {status, error} = spawnSync("ansible-playbook", ["-i", join(HERE, "inventory.yml"), "-e", JSON.stringify(variables(out)), "horizon-render.yml"], {
    cwd: core,
    env: {...process.env, PYTHONPATH: core, ANSIBLE_CONFIG: join(core, "ansible.cfg"), ANSIBLE_FILTER_PLUGINS: filters.join(delimiter)},
    stdio: "inherit",
  });
  if (error) {
    throw error;
  }
  if (status !== 0) {
    throw new Error(`ansible-playbook ended with ${status}`);
  }
  moveFromTakenPorts(join(out, "etc/nginx"));
  const image = readFileSync(join(out, "image"), "utf8");
  if (!IMAGE.startsWith(`${image}@`)) {
    throw new Error(`core runs ${image}, the tests pin ${IMAGE}`);
  }
};

render(
  resolve(required("CORE_DIR", "name a checkout of infinito-nexus/core that these tests may link into")),
  resolve(renderFolder()),
);
